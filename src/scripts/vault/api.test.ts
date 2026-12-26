// The requests of the Vault client: the link code is sent only in the expected shape, and the "different network" flag only
// when the visitor pressed the second button. Rate limits (429) keep their Retry-After.
import { afterEach, describe, expect, it, vi } from "vitest";
import { confirmLink, signOutEverywhere } from "./api";

afterEach(() => vi.unstubAllGlobals());

/** Stubs fetch with one answer and returns the spy, so a test reads the request it sent. */
function answer(status: number, body: unknown, headers: Record<string, string> = {}) {
  const spy = vi.fn(
    async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify(body), { status, headers }),
  );
  vi.stubGlobal("fetch", spy);
  return spy;
}

describe("confirmLink", () => {
  it("sends only the code on the first request", async () => {
    const spy = answer(200, { ok: true });
    await confirmLink("ABCD-2345");
    const init = spy.mock.calls[0][1] ?? {};
    expect(JSON.parse(init.body as string)).toEqual({ code: "ABCD-2345" });
  });

  it("sends the different network flag only when asked for it", async () => {
    const spy = answer(200, { ok: true });
    await confirmLink("ABCD-2345", true);
    const init = spy.mock.calls[0][1] ?? {};
    expect(JSON.parse(init.body as string)).toEqual({
      code: "ABCD-2345",
      different_network_ok: true,
    });
  });

  it("does not send a code of another shape", async () => {
    const spy = answer(200, { ok: true });
    const res = await confirmLink("<img src=x onerror=1>");
    expect(spy).not.toHaveBeenCalled();
    expect(res).toEqual({ ok: false, offline: false, status: 400, error: "invalid_code" });
  });

  it("reports reauth_required and different_network with their status", async () => {
    answer(403, { error: "reauth_required" });
    expect(await confirmLink("ABCD-2345")).toMatchObject({ status: 403, error: "reauth_required" });
    answer(409, { error: "different_network" });
    expect(await confirmLink("ABCD-2345")).toMatchObject({ status: 409, error: "different_network" });
  });
});

describe("requests", () => {
  it("keeps Retry-After on a 429", async () => {
    answer(429, { error: "rate_limited" }, { "Retry-After": "90" });
    expect(await signOutEverywhere()).toEqual({
      ok: false,
      offline: false,
      status: 429,
      error: "rate_limited",
      access: undefined,
      retryAfter: 90,
    });
  });

  it("posts sign out everywhere to its own route", async () => {
    const spy = answer(200, { ok: true });
    expect(await signOutEverywhere()).toEqual({ ok: true, data: { ok: true } });
    const [url, init] = spy.mock.calls[0] ?? [];
    expect(url).toBe("https://vault.agioah.com/v1/account/signout-all");
    expect(init?.method).toBe("POST");
  });
});
