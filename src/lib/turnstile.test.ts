import { afterEach, describe, expect, it, vi } from "vitest";
import { verifyTurnstileToken } from "./turnstile";

const originalSecret = process.env.TURNSTILE_SECRET_KEY;

afterEach(() => {
  process.env.TURNSTILE_SECRET_KEY = originalSecret;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("verifyTurnstileToken", () => {
  it("skips verification (returns true) outside production when TURNSTILE_SECRET_KEY is not configured", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    expect(await verifyTurnstileToken("any-token", "1.2.3.4")).toBe(true);
  });

  it("fails closed (throws) in production when TURNSTILE_SECRET_KEY is not configured", async () => {
    delete process.env.TURNSTILE_SECRET_KEY;
    vi.stubEnv("NODE_ENV", "production");
    await expect(verifyTurnstileToken("any-token", "1.2.3.4")).rejects.toThrow();
  });

  it("rejects a missing token when the secret key is configured", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    expect(await verifyTurnstileToken(null, "1.2.3.4")).toBe(false);
  });

  it("returns true when Cloudflare confirms success", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ json: async () => ({ success: true }) })
    );
    expect(await verifyTurnstileToken("valid-token", "1.2.3.4")).toBe(true);
  });

  it("returns false when Cloudflare rejects the token", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ json: async () => ({ success: false }) })
    );
    expect(await verifyTurnstileToken("bad-token", "1.2.3.4")).toBe(false);
  });

  // Incident 18.12 / 29.12.2026: Cloudflare a trimis o pagina HTML; json() arunca SyntaxError
  // si login-ul dadea eroare de server in loc de „verificare esuata, reincearca”.
  it("returns false (does not throw) when Cloudflare answers with an HTML page", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 502,
        headers: new Headers({ "content-type": "text/html" }),
        json: async () => {
          throw new SyntaxError(`Unexpected token '<', "<!DOCTYPE "... is not valid JSON`);
        },
      })
    );
    expect(await verifyTurnstileToken("valid-token", "1.2.3.4")).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('"status":502'));
    errorSpy.mockRestore();
  });

  it("returns false when Cloudflare answers with a server error in JSON", async () => {
    process.env.TURNSTILE_SECRET_KEY = "secret";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        status: 500,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => ({ success: false, "error-codes": ["internal-error"] }),
      })
    );
    expect(await verifyTurnstileToken("valid-token", "1.2.3.4")).toBe(false);
  });
});
