export const fantasyInvitePath = "fantasy-invite";
const tokenPattern = /^[a-zA-Z0-9_-]{16,200}$/;

export function isFantasyId(value: unknown): value is string {
  return typeof value === "string" && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value);
}

export function readFantasyInvite(input: string): string | undefined {
  const value = input.trim();
  if (tokenPattern.test(value)) return value;
  try {
    const url = new URL(value);
    const scheme = url.protocol;
    if (!["dreamteam:", "https:", "http:", "exp:", "exps:"].includes(scheme)) return;
    const path = scheme === "dreamteam:" && url.hostname ? url.hostname + url.pathname : url.pathname;
    if (path.replace(/\/$/, "").split("/").at(-1) !== fantasyInvitePath) return;
    const [token, ...duplicates] = url.searchParams.getAll("token");
    if (token && !duplicates.length && tokenPattern.test(token)) return token;
  } catch {
    // Plain text and malformed URLs are rejected by the form.
  }
}
