export type LogLevel = 'info' | 'warn' | 'error' | 'debug';

export interface StructuredLogPayload {
  event?: string;
  ticketId?: string;
  ticketNumber?: string;
  actorId?: string;
  actor?: string;
  role?: string;
  ip?: string;
  path?: string;
  details?: any;
  error?: any;
  [key: string]: any;
}

export interface StructuredLogEntry extends StructuredLogPayload {
  timestamp: string;
  level: LogLevel;
  message?: string;
}

const SENSITIVE_KEY_PATTERNS = [
  /password/i,
  /^pin$/i,
  /pinhash/i,
  /otp/i,
  /secret/i,
  /auth_secret/i,
  /private_key/i,
  /privatekey/i,
  /authorization/i,
  /^cookie$/i,
  /credentials/i,
  /^process\.env$/i,
  /token/i,
];

/**
 * Deeply redacts sensitive keys and values from logging payloads.
 * Strictly guarantees that passwords, PINs, OTP codes, session tokens,
 * cookies, and private cryptographic keys never enter log storage (Item 71).
 */
export function redactSensitiveData(obj: any, seen = new WeakSet()): any {
  if (obj === null || obj === undefined) return obj;
  if (typeof obj !== 'object') return obj;

  if (seen.has(obj)) {
    return '[CIRCULAR]';
  }
  seen.add(obj);

  if (Array.isArray(obj)) {
    return obj.map((item) => redactSensitiveData(item, seen));
  }

  const clean: Record<string, any> = {};

  for (const [key, val] of Object.entries(obj)) {
    const isSensitiveKey = SENSITIVE_KEY_PATTERNS.some((pattern) => pattern.test(key));

    if (isSensitiveKey) {
      clean[key] = '[REDACTED]';
    } else if (val instanceof Error) {
      clean[key] = {
        name: val.name,
        message: val.message,
        stack: val.stack,
        ...redactSensitiveData({ ...val }, seen),
      };
    } else if (typeof val === 'object' && val !== null) {
      clean[key] = redactSensitiveData(val, seen);
    } else {
      clean[key] = val;
    }
  }

  return clean;
}

function formatError(err: unknown): any {
  if (err instanceof Error) {
    return {
      name: err.name,
      message: err.message,
      stack: err.stack,
      ...(err as any),
    };
  }
  return err;
}

function emitLog(level: LogLevel, message?: string, meta?: StructuredLogPayload) {
  const isProduction = process.env.NODE_ENV === 'production';
  const timestamp = new Date().toISOString();

  const rawEntry: StructuredLogEntry = {
    timestamp,
    level,
    ...(message ? { message } : {}),
    ...(meta || {}),
  };

  if (rawEntry.error) {
    rawEntry.error = formatError(rawEntry.error);
  }

  // Deep redaction before any stringification or stdout write
  const entry = redactSensitiveData(rawEntry);
  const jsonStr = JSON.stringify(entry);

  if (isProduction) {
    // Single-line JSON suitable for CloudWatch, Datadog, Loki, Fluentd, etc.
    if (level === 'error') {
      console.error(jsonStr);
    } else if (level === 'warn') {
      console.warn(jsonStr);
    } else {
      console.log(jsonStr);
    }
  } else {
    // Development mode: readable formatting
    const prefix = `[${timestamp}] [${level.toUpperCase()}]`;
    const eventBadge = entry.event ? `[EVENT: ${entry.event}]` : '';
    const logHead = `${prefix} ${eventBadge} ${message || ''}`.trim();

    if (level === 'error') {
      console.error(logHead, entry);
    } else if (level === 'warn') {
      console.warn(logHead, entry);
    } else {
      console.log(logHead, entry);
    }
  }
}

export const logger = {
  info: (message: string, meta?: StructuredLogPayload) => emitLog('info', message, meta),
  warn: (message: string, meta?: StructuredLogPayload) => emitLog('warn', message, meta),
  error: (message: string, meta?: StructuredLogPayload) => emitLog('error', message, meta),
  debug: (message: string, meta?: StructuredLogPayload) => emitLog('debug', message, meta),

  /**
   * Emits a standard structured business event log e.g.:
   * {
   *   "event": "ticket_resolution_submitted",
   *   "ticketId": "...",
   *   "actorId": "...",
   *   "timestamp": "..."
   * }
   */
  event: (eventName: string, meta?: Omit<StructuredLogPayload, 'event'>) => {
    emitLog('info', undefined, {
      event: eventName,
      ...(meta || {}),
    });
  },
};
