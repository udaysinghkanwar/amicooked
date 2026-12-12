// Emails the public setup link to someone on a phone, so they can open it on their laptop.
// The address goes to Resend to deliver the message and is not stored here. Updates are a separate opt-in through /api/signup.
// Limits use salted SHA-256 keys that expire after a day: per IP, per address, plus a daily total under Resend's free cap.
// Needs RESEND_API_KEY, SIGNUP_SALT and the Upstash env vars.
import { normalizeEmail } from "./signup.js";

export const MAX_PER_IP_PER_DAY = 5;
export const MAX_PER_ADDRESS_PER_DAY = 2;
export const MAX_PER_DAY = 90;
export const FROM = "Am I Cooked <hi@mail.getamicooked.com>";
export const REPLY_TO = "amicooked.mcp@gmail.com";
export const SETUP_URL = "https://getamicooked.com/#install";

export const MAC_COMMAND = "curl -fsSL https://getamicooked.com/install.sh | sh";
export const WINDOWS_COMMAND = "irm https://getamicooked.com/install.ps1 | iex";

export const TEXT = `Set up Am I Cooked on your laptop. It takes about 2 minutes.

1. Open Terminal (Mac: press Cmd + Space, type Terminal, press Return) or PowerShell (Windows: press the Windows key, type PowerShell, press Enter).

2. Paste this and press Return:
   Mac or Linux:  ${MAC_COMMAND}
   Windows:       ${WINDOWS_COMMAND}

3. Choose your school and AI app, then sign in on your school's page. Then ask your AI's desktop app: "am I cooked?"

Setup page: ${SETUP_URL}

You got this because you asked for it on getamicooked.com. Nothing else will be sent unless you signed up for updates.`;

const step = (n, title, body) => `<tr><td style="width:28px;vertical-align:top;padding:0 0 20px"><div style="width:22px;height:22px;border:1px solid #d6cfc8;border-radius:11px;text-align:center;font-size:12px;line-height:22px;color:#5c5550">${n}</div></td><td style="vertical-align:top;padding:0 0 20px 8px"><p style="margin:1px 0 4px;font-size:16px;font-weight:700">${title}</p>${body}</td></tr>`;
const code = (label, command) => `<p style="margin:10px 0 4px;font-size:13px;color:#5c5550">${label}</p><p style="margin:0;padding:12px 14px;border-radius:8px;background:#1a1614;color:#f4efe9;font:14px/1.5 ui-monospace,Menlo,Consolas,monospace;word-break:break-all">${command}</p>`;
const muted = (text) => `<p style="margin:0;font-size:14px;line-height:1.5;color:#5c5550">${text}</p>`;

export const HTML = `<!doctype html><html><head><meta charset="utf-8"></head><body style="margin:0;padding:24px;background:#ffffff;font-family:-apple-system,Segoe UI,Arial,sans-serif;color:#1a1614">
<div style="max-width:520px;margin:0 auto">
<p style="font-size:20px;font-weight:700;margin:0 0 6px">Set up Am I Cooked</p>
<p style="font-size:15px;line-height:1.5;margin:0 0 22px;color:#5c5550">On your laptop. It takes about 2 minutes.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">
${step(1, "Open Terminal", muted("Mac: press ⌘ + Space, type Terminal, press Return.<br>Windows: press the Windows key, type PowerShell, press Enter."))}
${step(2, "Paste this and press Return", code("Mac or Linux", MAC_COMMAND) + code("Windows", WINDOWS_COMMAND))}
${step(3, "Choose your school and AI app", muted("Sign in on your school’s page. Then ask your AI’s desktop app: “am I cooked?”"))}
</table>
<p style="font-size:14px;line-height:1.5;color:#5c5550;margin:4px 0 0">Or open the <a href="${SETUP_URL}" style="color:#b8642a">setup page</a>.</p>
<p style="font-size:12px;line-height:1.5;color:#8a837d;margin:24px 0 0">You got this because you asked for it on getamicooked.com. Nothing else will be sent unless you signed up for updates.</p>
</div></body></html>`;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Vercel calls this with the request only; the rest is for tests
export function POST(request) {
  return handle(request, process.env, fetch);
}

export async function handle(request, env, fetchImpl, now = new Date()) {
  const text = await request.text();
  if (text.length > 512) return new Response(null, { status: 413 });
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const email = normalizeEmail(body?.email);
  if (!email || Object.keys(body).length !== 1) return new Response(null, { status: 400 });

  const url = env.KV_REST_API_URL ?? env.UPSTASH_REDIS_REST_URL;
  const token = env.KV_REST_API_TOKEN ?? env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token || !env.SIGNUP_SALT || !env.RESEND_API_KEY) return new Response(null, { status: 503 });

  const redis = async (commands) => {
    const res = await fetchImpl(`${url}/pipeline`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify(commands),
      signal: AbortSignal.timeout(3000),
    });
    const results = res.ok ? await res.json() : null;
    if (!Array.isArray(results) || results.length !== commands.length || results.some((r) => !r || r.error)) {
      throw new Error("redis");
    }
    return results.map((r) => r.result);
  };

  let sent = false;
  try {
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const day = now.toISOString().slice(0, 10);
    const ipKey = `sendlink:rl:${await sha256Hex(`${env.SIGNUP_SALT}:ip:${day}:${ip}`)}`;
    const toKey = `sendlink:rl:${await sha256Hex(`${env.SIGNUP_SALT}:to:${day}:${email}`)}`;
    const [perIp, , perAddress] = await redis([
      ["INCR", ipKey], ["EXPIRE", ipKey, "86400"], ["INCR", toKey], ["EXPIRE", toKey, "86400"],
    ]);
    if (perIp > MAX_PER_IP_PER_DAY || perAddress > MAX_PER_ADDRESS_PER_DAY) return new Response(null, { status: 429 });
    // Daily total, also the "links emailed" stat. Counted before sending so a burst can't pass the cap.
    const [today] = await redis([["HINCRBY", "sendlink:days", day, "1"]]);
    if (today > MAX_PER_DAY) return new Response(null, { status: 429 });

    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: FROM, to: [email], reply_to: REPLY_TO,
        subject: "Your Am I Cooked setup link", html: HTML, text: TEXT,
      }),
      signal: AbortSignal.timeout(8000),
    });
    sent = res.ok;
  } catch {
    sent = false;
  }
  return new Response(null, { status: sent ? 204 : 502 });
}
