import { describe, expect, it } from "vitest";

import { isAuthLink, parseAuthLinkParams } from "./auth-links";

describe("parseAuthLinkParams", () => {
  it("reads PKCE-style params from the query string", () => {
    const params = parseAuthLinkParams("zolop://reset-password?code=abc123&type=recovery");
    expect(params.code).toBe("abc123");
    expect(params.type).toBe("recovery");
    expect(params.accessToken).toBeNull();
  });

  it("reads implicit-grant params from the URL fragment", () => {
    const params = parseAuthLinkParams(
      "http://localhost:8082/#access_token=tok&refresh_token=ref&type=signup"
    );
    expect(params.accessToken).toBe("tok");
    expect(params.refreshToken).toBe("ref");
    expect(params.type).toBe("signup");
    expect(params.code).toBeNull();
  });

  it("reads token_hash + type for the verifyOtp path", () => {
    const params = parseAuthLinkParams("zolop://?token_hash=hash123&type=recovery");
    expect(params.tokenHash).toBe("hash123");
    expect(params.type).toBe("recovery");
  });

  it("does not let a fragment param leak into a same-named query read when only one is present", () => {
    const params = parseAuthLinkParams("zolop://reset-password?type=recovery#access_token=tok");
    expect(params.type).toBe("recovery");
    expect(params.accessToken).toBe("tok");
  });

  it("captures error_code and error_description for an expired or reused link, from the query string", () => {
    const params = parseAuthLinkParams(
      "http://localhost:8082/?error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"
    );
    expect(params.errorCode).toBe("otp_expired");
    expect(params.errorDescription).toBe("Email link is invalid or has expired");
  });

  it("captures error_code and error_description for an expired or reused link, from the URL fragment", () => {
    const params = parseAuthLinkParams(
      "http://localhost:8082/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"
    );
    expect(params.errorCode).toBe("otp_expired");
    expect(params.errorDescription).toBe("Email link is invalid or has expired");
  });

  it("falls back to the bare error param as errorCode when error_code is absent", () => {
    const params = parseAuthLinkParams("http://localhost:8082/?error=access_denied");
    expect(params.errorCode).toBe("access_denied");
  });

  it("returns all-null params for a URL with no auth params", () => {
    const params = parseAuthLinkParams("zolop://some-other-deep-link");
    expect(isAuthLink(params)).toBe(false);
  });

  it("recognises a URL as an auth link when any relevant param is present", () => {
    expect(isAuthLink(parseAuthLinkParams("zolop://?code=x"))).toBe(true);
    expect(isAuthLink(parseAuthLinkParams("zolop://?token_hash=x&type=recovery"))).toBe(true);
    expect(isAuthLink(parseAuthLinkParams("zolop://?error_code=otp_expired"))).toBe(true);
    expect(isAuthLink(parseAuthLinkParams("zolop://"))).toBe(false);
  });
});
