/**
 * Pure parsing for Supabase Auth confirmation/recovery redirect links.
 * Deliberately dependency-free (no supabase-js, no platform APIs) so it's
 * usable from both the mobile deep-link handler and from tests here.
 *
 * Supabase's redirect URLs carry their parameters in one of two places
 * depending on the project's configured auth flow — the query string
 * (PKCE: `?code=...&type=...`) or the URL fragment (implicit grant:
 * `#access_token=...&type=...`). Some error states (expired/used links)
 * are also delivered as query/fragment params rather than an HTTP error.
 * This parser checks both locations so the caller doesn't need to know
 * which flow type is active.
 */
export type AuthLinkParams = {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  tokenHash: string | null;
  type: string | null;
  errorCode: string | null;
  errorDescription: string | null;
};

function paramsFromRawSegment(segment: string): URLSearchParams {
  return new URLSearchParams(segment);
}

export function parseAuthLinkParams(url: string): AuthLinkParams {
  const hashIndex = url.indexOf("#");
  const queryIndex = url.indexOf("?");

  let query = "";
  if (queryIndex !== -1) {
    const queryEnd = hashIndex !== -1 && hashIndex > queryIndex ? hashIndex : url.length;
    query = url.slice(queryIndex + 1, queryEnd);
  }

  const fragment = hashIndex !== -1 ? url.slice(hashIndex + 1) : "";

  const queryParams = paramsFromRawSegment(query);
  const fragmentParams = paramsFromRawSegment(fragment);

  function pick(key: string): string | null {
    return queryParams.get(key) ?? fragmentParams.get(key);
  }

  return {
    code: pick("code"),
    accessToken: pick("access_token"),
    refreshToken: pick("refresh_token"),
    tokenHash: pick("token_hash"),
    type: pick("type"),
    errorCode: pick("error_code") ?? (pick("error") ? (pick("error") as string) : null),
    errorDescription: pick("error_description"),
  };
}

/** True if the URL carries any Supabase Auth redirect params at all — used
 * to distinguish "this is an auth link" from any other deep link the app
 * might receive in the future. */
export function isAuthLink(params: AuthLinkParams): boolean {
  return Boolean(params.code || params.accessToken || params.tokenHash || params.errorCode);
}
