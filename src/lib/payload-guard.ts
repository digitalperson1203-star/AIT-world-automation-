import { HttpError } from './api-error';

// Default maximum JSON request body limit: 100 KB
export const DEFAULT_MAX_JSON_PAYLOAD_BYTES = 100 * 1024;

// Default maximum file upload limit: 5 MB
export const DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

/**
 * Safely parses JSON from incoming HTTP request with strict body payload size limits.
 * Rejects requests with Content-Length exceeding maxBytes early before buffering.
 */
export async function parseJsonWithLimit<T = any>(
  request: Request,
  maxBytes: number = DEFAULT_MAX_JSON_PAYLOAD_BYTES
): Promise<T> {
  const contentLength = request.headers.get('content-length');
  if (contentLength) {
    const size = parseInt(contentLength, 10);
    if (!isNaN(size) && size > maxBytes) {
      throw new HttpError(
        413,
        `Request payload exceeds limit of ${Math.round(maxBytes / 1024)}KB (${Math.round(size / 1024)}KB sent).`
      );
    }
  }

  let rawText: string;
  if (request.body) {
    const reader = request.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        totalBytes += value.byteLength;
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new HttpError(
            413,
            `Request payload exceeds limit of ${Math.round(maxBytes / 1024)}KB.`
          );
        }
        chunks.push(value);
      }
    }

    rawText = Buffer.concat(chunks.map((c) => Buffer.from(c))).toString('utf8');
  } else {
    rawText = await request.text();
    const byteLength = Buffer.byteLength(rawText, 'utf8');
    if (byteLength > maxBytes) {
      throw new HttpError(
        413,
        `Request payload exceeds limit of ${Math.round(maxBytes / 1024)}KB.`
      );
    }
  }

  if (!rawText.trim()) {
    return {} as T;
  }

  try {
    const value = JSON.parse(rawText);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new TypeError('Expected an object');
    }
    return value as T;
  } catch (err) {
    throw new HttpError(400, 'Malformed JSON payload in request body.');
  }
}
