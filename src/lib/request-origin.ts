export function isSameOriginSubmission(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;

  const origin = request.headers.get("origin");
  // Non-browser clients, including the smoke-test script, may omit Origin.
  if (origin === null) return true;

  try {
    const url = new URL(request.url);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    // Next can construct request.url from its listening address. Host is the
    // browser's actual destination; do not replace it with forwarding headers.
    const host = request.headers.get("host") ?? url.host;
    if (!host || /[\s/\\@?#,]/.test(host)) return false;
    return origin === new URL(`${url.protocol}//${host}`).origin;
  } catch {
    return false;
  }
}
