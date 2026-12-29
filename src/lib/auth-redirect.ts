export const DEFAULT_AUTH_REDIRECT = "/dashboard";

/**
 * Restricts post-authentication navigation to an internal application path.
 * This prevents a `next` query parameter from becoming an open redirect.
 */
export function getSafeAuthRedirect(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\") ||
      [...next].some(character => character.charCodeAt(0) < 33 || character.charCodeAt(0) === 127)) {
    return DEFAULT_AUTH_REDIRECT;
  }

  try {
    const base = "https://digitpro.invalid";
    const destination = new URL(next, base);
    if (destination.origin !== base || /^\/(?:login|logout|signup)(?:\/|$)/i.test(destination.pathname)) {
      return DEFAULT_AUTH_REDIRECT;
    }
  } catch {
    return DEFAULT_AUTH_REDIRECT;
  }

  return next;
}
