import { NextResponse } from 'next/server';
import { logger } from './logger';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = 'HttpError';
  }
}

export interface ApiErrorOptions {
  status?: number;
  clientMessage?: string;
  context?: string;
  extraMeta?: Record<string, any>;
}

/**
 * Handles server-side API errors:
 * - Automatically respects typed HttpError instances (400, 401, 403, 404, 409, 413, etc.)
 * - Logs full technical details, stack traces, SQL/Prisma details to structured server logs.
 * - Guarantees NEVER to leak PrismaClientKnownRequestError, connection strings, SQL, or internal stack traces to the client.
 * - Always returns a safe, consistent JSON payload to the client.
 */
export function handleApiError(
  error: unknown,
  context: string,
  options?: ApiErrorOptions
): NextResponse {
  // If explicitly thrown HTTP error, return its status code and clean message
  if (error instanceof HttpError) {
    return NextResponse.json(
      {
        success: false,
        error: error.message,
        message: error.message,
      },
      { status: error.status }
    );
  }

  const status = options?.status || 500;

  // Server-side technical logging
  logger.error(`API Error in ${context}`, {
    context,
    error,
    ...(options?.extraMeta || {}),
  });

  // Client response sanitization: never expose internals (Item 72)
  const safeMessage = options?.clientMessage || (status >= 500 ? 'Internal server error' : 'Unable to process request');

  return NextResponse.json(
    {
      success: false,
      error: safeMessage,
      message: safeMessage,
    },
    { status }
  );
}
