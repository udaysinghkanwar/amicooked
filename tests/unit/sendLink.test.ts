import { describe, expect, it, vi } from "vitest";
// @ts-expect-error plain JS Vercel function
import { FROM, handle, MAC_COMMAND, WINDOWS_COMMAND, MAX_PER_ADDRESS_PER_DAY, MAX_PER_DAY, MAX_PER_IP_PER_DAY, REPLY_TO, SETUP_URL } from "../../site/api/send-link.js";

const env = { KV_REST_API_URL: "https://redis.example", KV_REST_API_TOKEN: "t", SIGNUP_SALT: "salt", RESEND_API_KEY: "re_test" };

/** Fake Upstash /pipeline plus Resend, keeping state across calls. */
function fakes({ resendOk = true } = {}) {
  const counters = new Map<string, number>();
  const days = new Map<string, number>();
  const emails: Record<string, unknown>[] = [];
  const redisCommands: string[][] = [];
  const fetchImpl = vi.fn(async (url: string, init: RequestInit) => {
    if (url === "https://api.resend.com/emails") {
      emails.push(JSON.parse(String(init.body)));
      return new Response("{}", { status: resendOk ? 200 : 500 });
    }
    const commands = JSON.parse(String(init.body)) as string[][];
    redisCommands.push(...commands);
    return Response.json(commands.map(([cmd, key, field, by]) => {
      if (cmd === "INCR") { counters.set(key, (counters.get(key) ?? 0) + 1); return { result: counters.get(key) }; }
      if (cmd === "EXPIRE") return { result: 1 };
      if (cmd === "HINCRBY") { const k = `${key}/${field}`; days.set(k, (days.get(k) ?? 0) + Number(by)); return { result: days.get(k) }; }
      return { error: "unknown" };
    }));
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, emails, days, redisCommands };
}

const post = (body: unknown, ip = "1.2.3.4", origin: string | null = "https://getamicooked.com") =>
  new Request("https://x/api/send-link", { method: "POST", headers: { "x-forwarded-for": ip, ...(origin && { origin }) }, body: typeof body === "string" ? body : JSON.stringify(body) });
const now = new Date("2026-12-12T12:00:00Z");

describe("site/api/send-link.js", () => {
  it("emails the setup link to the normalized address and stores no address", async () => {
    const f = fakes();
    const res = await handle(post({ email: "  Student@School.CA " }), env, f.fetchImpl, now);
    expect(res.status).toBe(204);
    expect(f.emails).toHaveLength(1);
    expect(f.emails[0]).toMatchObject({ from: FROM, to: ["student@school.ca"], reply_to: REPLY_TO, subject: "Your Am I Cooked setup link" });
    expect(f.emails[0].text).toContain(SETUP_URL);
    expect(f.emails[0].html).toContain(SETUP_URL);
    for (const command of [MAC_COMMAND, WINDOWS_COMMAND]) { expect(f.emails[0].text).toContain(command); expect(String(f.emails[0].html).replace(/<[^>]+>/g, "")).toContain(command); }
    expect(JSON.stringify(f.redisCommands)).not.toContain("school.ca");
    expect(f.days.get("sendlink:days/2026-12-12")).toBe(1);
    expect(f.days.get("sendlink:sent/2026-12-12")).toBe(1);
  });

  it.each([
    ["not json", "{"], ["no email", {}], ["bad email", { email: "nope" }],
    ["extra fields", { email: "a@b.ca", consent: "x" }], ["array", [1]],
  ])("rejects %s without sending", async (_name, body) => {
    const f = fakes();
    expect((await handle(post(body), env, f.fetchImpl, now)).status).toBe(400);
    expect(f.emails).toHaveLength(0);
  });

  it("rejects oversized bodies", async () => {
    const f = fakes();
    expect((await handle(post({ email: `${"a".repeat(600)}@b.ca` }), env, f.fetchImpl, now)).status).toBe(413);
  });

  it("refuses to run without its configuration", async () => {
    const f = fakes();
    const { RESEND_API_KEY: _, ...noKey } = env;
    expect((await handle(post({ email: "a@b.ca" }), noKey, f.fetchImpl, now)).status).toBe(503);
    expect(f.fetchImpl).not.toHaveBeenCalled();
  });

  it("limits sends per address", async () => {
    const f = fakes();
    for (let i = 0; i < MAX_PER_ADDRESS_PER_DAY; i++) {
      expect((await handle(post({ email: "a@b.ca" }, `10.0.0.${i}`), env, f.fetchImpl, now)).status).toBe(204);
    }
    expect((await handle(post({ email: "a@b.ca" }, "10.0.1.1"), env, f.fetchImpl, now)).status).toBe(429);
    expect(f.emails).toHaveLength(MAX_PER_ADDRESS_PER_DAY);
  });

  it("limits sends per IP", async () => {
    const f = fakes();
    for (let i = 0; i < MAX_PER_IP_PER_DAY; i++) {
      expect((await handle(post({ email: `s${i}@b.ca` }), env, f.fetchImpl, now)).status).toBe(204);
    }
    expect((await handle(post({ email: "late@b.ca" }), env, f.fetchImpl, now)).status).toBe(429);
  });

  it("stops at the daily total so the free plan's cap is never hit", async () => {
    const f = fakes();
    f.days.set("sendlink:days/2026-12-12", MAX_PER_DAY);
    expect((await handle(post({ email: "a@b.ca" }), env, f.fetchImpl, now)).status).toBe(429);
    expect(f.emails).toHaveLength(0);
  });

  it("reports a failed delivery", async () => {
    const f = fakes({ resendOk: false });
    expect((await handle(post({ email: "a@b.ca" }), env, f.fetchImpl, now)).status).toBe(502);
    // The failed send gives back its place under the daily total and isn't counted as sent
    expect(f.days.get("sendlink:days/2026-12-12")).toBe(0);
    expect(f.days.get("sendlink:sent/2026-12-12")).toBeUndefined();
  });

  it("doesn't count requests turned away by the daily total", async () => {
    const f = fakes();
    f.days.set("sendlink:days/2026-12-12", MAX_PER_DAY);
    await handle(post({ email: "a@b.ca" }), env, f.fetchImpl, now);
    expect(f.days.get("sendlink:days/2026-12-12")).toBe(MAX_PER_DAY);
  });

  it.each([
    ["no origin", null], ["another site", "https://evil.example"], ["a lookalike", "https://getamicooked.com.evil.example"],
  ])("refuses requests from %s", async (_name, origin) => {
    const f = fakes();
    expect((await handle(post({ email: "a@b.ca" }, "1.2.3.4", origin), env, f.fetchImpl, now)).status).toBe(403);
    expect(f.fetchImpl).not.toHaveBeenCalled();
  });

  it.each(["https://amicooked-mcp.vercel.app", "https://www.getamicooked.com", "https://amicooked-6725txwwk-udaysinghkanwars-projects.vercel.app"])(
    "accepts the site's own origin %s", async (origin) => {
      const f = fakes();
      expect((await handle(post({ email: "a@b.ca" }, "1.2.3.4", origin), env, f.fetchImpl, now)).status).toBe(204);
    });
});
