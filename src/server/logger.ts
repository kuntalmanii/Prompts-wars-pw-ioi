/**
 * Structured server-side logger for diagnostics without ever logging
 * API keys, HMAC secrets, tokens, or raw learner submissions.
 */
export function logServerEvent(
  level: 'warn' | 'error',
  event: string,
  meta: Record<string, string | number | boolean | undefined> = {},
): void {
  if (process.env.VITEST) {
    return;
  }

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...meta,
  };

  console.error(JSON.stringify(entry));
}
