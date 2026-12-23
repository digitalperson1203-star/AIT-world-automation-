import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { verifySession, SESSION_COOKIE_NAME } from './lib/auth-session';

/**
 * Resolves whether an incoming Origin is authorized by CORS policy (Item 73).
 * Strictly forbids Access-Control-Allow-Origin: * on authenticated APIs.
 */
function isOriginAllowed(origin: string | null, host: string | null): boolean {
  if (!origin) return false;

  try {
    const originUrl = new URL(origin);

    // 1. Same-origin host check
    if (host && originUrl.host === host) {
      return true;
    }

    // 2. Explicitly configured origins from CORS_ALLOWED_ORIGINS
    const configuredOrigins = process.env.CORS_ALLOWED_ORIGINS
      ? process.env.CORS_ALLOWED_ORIGINS.split(',')
          .map((o) => o.trim().toLowerCase())
          .filter(Boolean)
      : [];

    return configuredOrigins.includes(origin.toLowerCase());
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  if (process.env.NODE_ENV !== 'production' || request.nextUrl.pathname.startsWith('/api/')) {
    return route(request);
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const policy = "default-src 'self'; script-src 'self' 'nonce-" + nonce +
    "' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; " +
    "font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'";
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  headers.set('x-nonce', nonce);
  const response = await route(request, headers);
  response.headers.set('Content-Security-Policy', policy);
  return response;
}

async function route(request: NextRequest, headers?: Headers) {
  const { pathname } = request.nextUrl;
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');

  // --------------------------------------------------------------------------
  // 1. Production CORS Preflight & Header Policy (Item 73)
  // --------------------------------------------------------------------------
  if (pathname.startsWith('/api/')) {
    const originAllowed = isOriginAllowed(origin, host);

    // Handle OPTIONS preflight
    if (request.method === 'OPTIONS') {
      if (origin && !originAllowed) {
        return new NextResponse(null, { status: 403, statusText: 'CORS Forbidden' });
      }

      const preflightHeaders = new Headers();
      if (origin && originAllowed) {
        // Explicit origin, NEVER wildcard '*' with credentials
        preflightHeaders.set('Access-Control-Allow-Origin', origin);
        preflightHeaders.set('Access-Control-Allow-Credentials', 'true');
      }
      preflightHeaders.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
      preflightHeaders.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With, Cookie');
      preflightHeaders.set('Access-Control-Max-Age', '86400');

      return new NextResponse(null, { status: 204, headers: preflightHeaders });
    }

    // CSRF Protection on state-changing API requests (Item 78)
    const isMutating = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method);
    if (isMutating) {
      const referer = request.headers.get('referer');
      const sourceHeader = origin || referer;
      if (sourceHeader && host) {
        try {
          const sourceUrl = new URL(sourceHeader);
          if (sourceUrl.host !== host && !isOriginAllowed(sourceUrl.origin, host)) {
            return NextResponse.json(
              { success: false, error: 'CSRF violation: Cross-origin request blocked.', message: 'Forbidden' },
              { status: 403 }
            );
          }
        } catch {
          return NextResponse.json(
            { success: false, error: 'CSRF violation: Invalid Origin header.', message: 'Forbidden' },
            { status: 403 }
          );
        }
      }
    }
  }

  // Allow static assets, API endpoints, verify pages, closure reports, and public login routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/verify') ||
    pathname.startsWith('/service-closure-report') ||
    pathname === '/login' ||
    pathname === '/customer/login'
  ) {
    return NextResponse.next(headers ? { request: { headers } } : undefined);
  }

  // --------------------------------------------------------------------------
  // 2. Multi-Tier Route Protection & UX Redirection (Item 77)
  // Strictly enforces authenticated sessions with NO bypasses (Items 77, 79).
  // --------------------------------------------------------------------------
  const sessionCookie = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = sessionCookie ? await verifySession(sessionCookie) : null;

  // Root path routing
  if (pathname === '/') {
    if (session) {
      if (session.role === 'company') return NextResponse.redirect(new URL('/company', request.url));
      if (session.role === 'engineer') return NextResponse.redirect(new URL('/engineer', request.url));
      if (session.role === 'customer') return NextResponse.redirect(new URL('/customer', request.url));
    }
    return NextResponse.redirect(new URL('/login', request.url));
  }

  // Protect Customer Portal Routes
  if (pathname === '/customer/login') return NextResponse.next(headers ? { request: { headers } } : undefined);
  if (pathname.startsWith('/customer')) {
    if (!session) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
    if (session.role !== 'customer' && session.role !== 'company') {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    return NextResponse.next(headers ? { request: { headers } } : undefined);
  }

  // Protect Engineer Portal Routes
  if (pathname.startsWith('/engineer')) {
    if (!session) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
    if (session.role !== 'engineer' && session.role !== 'company') {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    return NextResponse.next(headers ? { request: { headers } } : undefined);
  }

  // Protect Company / Admin Portal Routes
  if (pathname.startsWith('/company')) {
    if (!session) {
      const loginUrl = new URL('/login', request.url);
      loginUrl.searchParams.set('redirect', pathname + request.nextUrl.search);
      return NextResponse.redirect(loginUrl);
    }
    if (session.role !== 'company') {
      return NextResponse.redirect(new URL('/login', request.url));
    }
    return NextResponse.next(headers ? { request: { headers } } : undefined);
  }

  return NextResponse.next(headers ? { request: { headers } } : undefined);
}

export const config = {
  matcher: ['/login', '/verify/:path*', '/service-closure-report/:path*', '/', '/company/:path*', '/engineer/:path*', '/customer/:path*', '/api/:path*'],
};

