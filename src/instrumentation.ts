export function register() {
  if (process.env.NODE_ENV === 'production' && process.env.TRUST_PROXY !== 'true') {
    console.warn('TRUST_PROXY is disabled. IP rate limits share a single bucket. Enable only behind a trusted proxy that sanitizes client IP headers.');
  }
}
