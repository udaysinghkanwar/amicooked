import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The old vercel.app address sends page visits to getamicooked.com but keeps serving everything
// that installed apps, installers, skills and link previews fetch by URL.
const config = JSON.parse(readFileSync(new URL("../../site/vercel.json", import.meta.url), "utf8"));
const [old, www] = config.redirects;
const redirected = (path: string) => new RegExp(`^${old.source}$`).test(path);

describe("site redirects", () => {
  it("moves old-domain page visits to getamicooked.com, permanently", () => {
    expect(old.has).toEqual([{ type: "host", value: "amicooked-mcp.vercel.app" }]);
    expect(old.destination).toBe("https://getamicooked.com/$1");
    expect(old.permanent).toBe(true);
    for (const path of ["/", "/privacy", "/index.html", "/styles.css", "/install.sh.bak"]) expect(redirected(path), path).toBe(true);
  });

  it("keeps serving what installed copies and installers request", () => {
    for (const path of ["/api/e", "/api/signup", "/api/send-link", "/install.sh", "/install.ps1", "/SKILL.md",
      "/llms.txt", "/references/setup.md", "/og.png"]) expect(redirected(path), path).toBe(false);
  });

  it("sends www to the bare domain", () => {
    expect(www).toMatchObject({ has: [{ type: "host", value: "www.getamicooked.com" }], destination: "https://getamicooked.com/:path*", permanent: true });
  });
});
