import { getSession, SessionData } from './auth-session';
import { HttpError } from './api-error';
import { canTransitionTicketStatus, TicketStatus, UserRoleType } from './ticket-state-machine';

export type AllowedRole = 'company' | 'engineer' | 'customer';

/**
 * Requires an active, authenticated session.
 * Throws HttpError(401) if no session or token is invalid.
 */
export async function requireSession(request?: Request): Promise<SessionData> {
  const session = await getSession(request);

  if (!session) {
    throw new HttpError(401, 'Authentication required.');
  }

  return session;
}

/**
 * Enforces role-based authorization.
 * Throws HttpError(403) if user role is not in the allowed list.
 */
export function requireRole(allowedRoles: AllowedRole | AllowedRole[], session: SessionData): void {
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (!roles.includes(session.role as AllowedRole)) {
    throw new HttpError(403, 'Forbidden: You do not have permission to perform this action.');
  }
}

/**
 * Validates cross-tenant resource access for a ticket.
 * - Company: Full access.
 * - Customer: Must be the customer who owns the ticket (ticket.customerId === session.id).
 * - Engineer: Must be the assigned engineer (ticket.engineerId === session.id).
 */
export function requireTicketAccess(
  ticket: { customerId: string; engineerId?: string | null },
  session: SessionData
): void {
  if (session.role === 'company') {
    return;
  }
  if (session.role === 'customer') {
    if (ticket.customerId !== session.id) {
      throw new HttpError(403, 'Forbidden: Access denied to tickets belonging to another account.');
    }
    return;
  }
  if (session.role === 'engineer') {
    if (ticket.engineerId !== session.id) {
      throw new HttpError(403, 'Forbidden: You are not assigned to this ticket.');
    }
    return;
  }
  throw new HttpError(403, 'Forbidden.');
}

/**
 * Requires that the session belongs to the customer who owns the ticket (or company admin).
 */
export function requireTicketOwner(
  ticket: { customerId: string },
  session: SessionData
): void {
  if (session.role === 'company') {
    return;
  }
  if (session.role === 'customer' && ticket.customerId === session.id) {
    return;
  }
  throw new HttpError(403, 'Forbidden: Only the ticket owner can perform this action.');
}

/**
 * Requires that the session is the engineer assigned to the ticket (or company admin).
 */
export function requireAssignedEngineer(
  ticket: { engineerId?: string | null },
  session: SessionData
): void {
  if (session.role === 'company') {
    return;
  }
  if (session.role === 'engineer' && ticket.engineerId === session.id) {
    return;
  }
  throw new HttpError(403, 'Forbidden: You are not assigned to this ticket.');
}

/**
 * Validates state transition through the central state machine.
 * Throws HttpError(409) if transition is not permitted.
 */
export function verifyAllowedTransition(
  currentStatus: string,
  targetStatus: string,
  role: string
): void {
  const check = canTransitionTicketStatus(
    currentStatus as TicketStatus,
    targetStatus as TicketStatus,
    role as UserRoleType
  );
  if (!check.allowed) {
    throw new HttpError(
      409,
      check.reason || `Invalid status transition from ${currentStatus} to ${targetStatus}.`
    );
  }
}

/**
 * Requires an active, authenticated session in Server Components.
 * Redirects to /login if unauthenticated or role is not permitted.
 */
export async function requirePageSession(
  allowedRoles: AllowedRole | AllowedRole[],
  redirectTo = '/login'
): Promise<SessionData> {
  const { redirect } = await import('next/navigation');
  const session = await getSession();
  if (!session) {
    return redirect(redirectTo);
  }
  const roles = Array.isArray(allowedRoles) ? allowedRoles : [allowedRoles];
  if (!roles.includes(session.role as AllowedRole)) {
    return redirect(redirectTo);
  }
  return session;
}

/**
 * Atomically transitions a ticket's status using compare-and-swap inside a Prisma transaction.
 * Prevents TOCTOU race conditions and duplicate submissions by matching both id and expectedStatus.
 */
export async function transitionTicketStatusCas(
  tx: {
    ticket: {
      updateMany: (args: { where: { id: string; status: string; updatedAt?: Date; engineerId?: string | null }; data: { status: string } }) => Promise<{ count: number }>;
      findUnique: (args: any) => Promise<any>;
    };
  },
  params: {
    ticketId: string;
    expectedStatus: string;
    expectedUpdatedAt?: Date;
    expectedEngineerId?: string | null;
    targetStatus: string;
    role: string;
    include?: Record<string, any>;
  }
): Promise<any> {
  verifyAllowedTransition(params.expectedStatus, params.targetStatus, params.role);

  const updated = await tx.ticket.updateMany({
    where: {
      id: params.ticketId,
      status: params.expectedStatus,
      engineerId: params.expectedEngineerId,
      updatedAt: params.expectedUpdatedAt,
    },
    data: {
      status: params.targetStatus,
    },
  });

  if (updated.count !== 1) {
    throw new HttpError(
      409,
      `Conflict: Ticket status changed concurrently and is no longer '${params.expectedStatus}'.`
    );
  }

  return await tx.ticket.findUnique({
    where: { id: params.ticketId },
    ...(params.include ? { include: params.include } : {}),
  });
}

/**
 * CSRF / Origin Guard (Item 78).
 * For state-mutating requests (POST, PUT, PATCH, DELETE), verifies that
 * the incoming Origin (or Referer) matches the expected Host or application domain.
 * Blocks cross-site request forgery attacks on sensitive operations:
 * close, reopen, resolution, start, assignment, and administrative tasks.
 */
export function verifyRequestOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return;
  }

  const origin = request.headers.get('origin');
  const referer = request.headers.get('referer');
  const host = request.headers.get('host') || (request.url ? new URL(request.url).host : null);

  if (!origin && !referer) {
    if (process.env.NODE_ENV === 'production') {
      throw new HttpError(403, 'Cross-Site Request Forgery violation: Missing Origin header.');
    }
    return;
  }

  if (origin && host) {
    let originUrl: URL;
    try {
      originUrl = new URL(origin);
    } catch {
      throw new HttpError(403, 'Cross-Site Request Forgery violation: Invalid Origin header.');
    }
    if (originUrl.host !== host) {
      throw new HttpError(403, 'Cross-Site Request Forgery violation: Cross-origin request blocked.');
    }
  } else if (referer && host) {
    let refererUrl: URL;
    try {
      refererUrl = new URL(referer);
    } catch {
      throw new HttpError(403, 'Cross-Site Request Forgery violation: Invalid Referer header.');
    }
    if (refererUrl.host !== host) {
      throw new HttpError(403, 'Cross-Site Request Forgery violation: Cross-origin request blocked.');
    }
  }
}
