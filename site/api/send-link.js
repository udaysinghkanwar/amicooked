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
// Only the site's own pages may ask for a send: the live domains and this project's preview deployments.
const ALLOWED_ORIGIN = /^https:\/\/((www\.)?getamicooked\.com|amicooked-mcp\.vercel\.app|amicooked-[a-z0-9]+-udaysinghkanwars-projects\.vercel\.app)$/;

export const MAC_COMMAND = "curl -fsSL https://getamicooked.com/install.sh | sh";
export const WINDOWS_COMMAND = "irm https://getamicooked.com/install.ps1 | iex";

export const TEXT = `Set up Am I Cooked on your laptop. It takes about 2 minutes.

1. Open Terminal (Mac: press Cmd + Space, type Terminal, press Return) or PowerShell (Windows: press the Windows key, type PowerShell, press Enter).

2. Paste this and press Return (Mac) or Enter (Windows):
   Mac or Linux:  ${MAC_COMMAND}
   Windows:       ${WINDOWS_COMMAND}

3. Choose your school and AI app, then sign in on your school's page. Then ask your AI's desktop app: "am I cooked?"

Setup page: ${SETUP_URL}

You got this because you asked for it on getamicooked.com. Nothing else will be sent unless you signed up for updates.`;

// Site colours. Orange is used only as text and outlines on dark, the one combination the blend layers keep intact.
// Every background is also a background-image: the Gmail app inverts dark emails in dark mode
// but leaves background images alone. Text sits in the two blend layers below, which undo that inversion in Gmail
// and change nothing anywhere else (screen and difference with black are both no-ops).
const C = { bg: "#0E0C0B", glow: "#3B2213", card: "#171412", rule: "#3A332F", ink: "#F4F1EC", soft: "#D9D4CC", muted: "#A39E97", accent: "#F3A36A" };
const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif";
const fill = (color) => `bgcolor="${color}" style="background-color:${color};background-image:linear-gradient(${color},${color})`;
const text = (html) => `<div class="gb-s"><div class="gb-d">${html}</div></div>`;
const step = (n, title, body) => `<tr><td width="34" style="vertical-align:top;padding:0 0 22px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td width="24" height="24" align="center" ${fill(C.card)};border:1.5px solid ${C.accent};border-radius:13px">${text(`<span style="font:700 13px/24px ${FONT};color:${C.accent}">${n}</span>`)}</td></tr></table></td><td style="vertical-align:top;padding:2px 0 22px 10px">${text(`<p style="margin:0 0 6px;font:700 16px/1.3 ${FONT};color:${C.ink}">${title}</p>`)}${body}</td></tr>`;
// The URL inside a command is our own quiet link, so mail apps don't restyle it as a blue autolink. Copying still gives the plain command.
const code = (label, command) => {
  const [before, url, after] = command.split(/(https:\/\/\S+)/);
  return `${text(`<p style="margin:10px 0 6px;font:600 12px/1.3 ${FONT};color:${C.muted};text-transform:uppercase;letter-spacing:0.04em">${label}</p>`)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate"><tr><td ${fill(C.bg)};border:1px solid ${C.rule};border-radius:10px;padding:12px 14px">${text(`<span style="font:14px/1.5 ui-monospace,Menlo,Consolas,monospace;color:${C.ink};word-break:break-all">${before}<a href="${SETUP_URL}" style="color:${C.ink};text-decoration:none">${url}</a>${after}</span>`)}</td></tr></table>`;
};
const muted = (html) => text(`<p style="margin:0;font:15px/1.55 ${FONT};color:${C.muted}">${html}</p>`);

export const HTML = `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark">
<style>u + .body .gb-s { background: #000; mix-blend-mode: screen; } u + .body .gb-d { background: #000; mix-blend-mode: difference; }</style></head>
<body class="body" style="margin:0;padding:0;background-color:${C.bg}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${C.bg}" style="background-color:${C.bg};background-image:radial-gradient(ellipse 70% 320px at 50% 0, ${C.glow}, ${C.bg});background-repeat:no-repeat"><tr><td align="center" style="padding:36px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:540px"><tr><td ${fill(C.card)};border:1px solid ${C.rule};border-radius:20px;padding:30px 26px">
${text(`<p style="margin:0 0 4px;font:800 26px/1.2 ${FONT};color:${C.ink}">Am I <span style="color:${C.accent}">cooked?</span></p>`)}
${text(`<p style="margin:0 0 26px;font:16px/1.5 ${FONT};color:${C.muted}">Set it up on your laptop. It takes about 2 minutes.</p>`)}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
${step(1, "Open Terminal", muted("Mac: press ⌘ + Space, type Terminal, press Return.<br>Windows: press the Windows key, type PowerShell, press Enter."))}
${step(2, "Paste this and press Return (Mac) or Enter (Windows)", code("Mac or Linux", MAC_COMMAND) + code("Windows", WINDOWS_COMMAND))}
${step(3, "Choose your school and AI app", muted(`Sign in on your school’s page. Then ask your AI’s desktop app: <span style="color:${C.soft}">“am I cooked?”</span>`))}
</table>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:4px"><tr><td ${fill(C.card)};border:1.5px solid ${C.accent};border-radius:12px"><a href="${SETUP_URL}" style="display:block;padding:13px 22px;text-decoration:none">${text(`<span style="font:700 16px/1.2 ${FONT};color:${C.accent}">Open the setup page →</span>`)}</a></td></tr></table>
</td></tr>
<tr><td style="padding:18px 8px 0;text-align:center">${text(`<p style="margin:0;font:12px/1.5 ${FONT};color:${C.muted}">You got this because you asked for it on <a href="https://getamicooked.com" style="color:${C.muted}">getamicooked.com</a>. Nothing else will be sent unless you signed up for updates.</p>`)}</td></tr>
</table>
</td></tr></table>
</body></html>`;

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Vercel calls this with the request only; the rest is for tests
export function POST(request) {
  return handle(request, process.env, fetch);
}

export async function handle(request, env, fetchImpl, now = new Date()) {
  if (!ALLOWED_ORIGIN.test(request.headers.get("origin") ?? "")) return new Response(null, { status: 403 });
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
    // Reserve a place under the daily total before sending, so a burst can't pass the cap. Failed sends give it back.
    const [today] = await redis([["HINCRBY", "sendlink:days", day, "1"]]);
    if (today > MAX_PER_DAY) {
      await redis([["HINCRBY", "sendlink:days", day, "-1"]]);
      return new Response(null, { status: 429 });
    }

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
    // `sendlink:sent` counts only emails Resend accepted; it is the "links emailed" stat.
    await redis([sent ? ["HINCRBY", "sendlink:sent", day, "1"] : ["HINCRBY", "sendlink:days", day, "-1"]]).catch(() => {});
  } catch {
    sent = false;
  }
  return new Response(null, { status: sent ? 204 : 502 });
}
