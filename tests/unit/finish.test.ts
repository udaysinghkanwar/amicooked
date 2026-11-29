import { describe, expect, it } from "vitest";
import { finishMessage, setupPromptNotes } from "../../src/cli/setup.js";

describe("finishMessage", () => {
  it("lists every app's next step and says done when one is ready", () => {
    const m = finishMessage([
      { app: "Claude Desktop", next: "set up, and opening now.", ready: true },
      { app: "ChatGPT app", next: "install the ChatGPT app from https://chatgpt.com/download, then run `amicooked setup` again.", ready: false },
    ]);
    expect(m.steps).toBe(
      "Claude Desktop: set up, and opening now.\nChatGPT app: install the ChatGPT app from https://chatgpt.com/download, then run `amicooked setup` again."
    );
    expect(m.outro).toBe("You're in! Go ask your AI \"am I cooked?\" and brace yourself.");
  });

  it("says what's left when nothing is ready yet", () => {
    expect(finishMessage([{ app: "Claude Desktop", next: "quit it, then run setup again.", ready: false }]).outro).toMatch(/Almost there/);
  });

  it("finishes a configured installation normally while preserving reopen instructions", () => {
    const result = finishMessage([{ app: "Gemini", connected: true, ready: false, next: "set up. Reopen Gemini." }], "darwin");
    expect(result.outro).toBe('You\'re in! Ask "am I cooked?" in Gemini (Task or Antigravity), and brace yourself.');
    expect(result.steps).toContain("Reopen Gemini");
    expect(result.outro).not.toContain("Almost there");
  });

  it("names where to ask in every connected app, and nowhere it isn't connected", () => {
    const result = finishMessage([
      { app: "Claude Desktop", ready: true, connected: true, next: "set up, and opening now." },
      { app: "ChatGPT desktop (Codex)", ready: false, connected: true, next: "set up. Open ChatGPT." },
      { app: "Gemini", ready: false, connected: true, next: "set up." },
      { app: "Claude Code", ready: false, connected: false, next: "install Claude Code." },
    ], "darwin");
    expect(result.outro).toBe('You\'re in! Ask "am I cooked?" in Claude Desktop, ChatGPT (Codex or Work) or Gemini (Task or Antigravity), and brace yourself.');
    expect(finishMessage([{ app: "Gemini", ready: false, connected: true, next: "set up." }], "win32").outro).toContain("in Antigravity CLI,");
  });

  it("does not hide an actual failed client behind another configured client", () => {
    const result = finishMessage([
      { app: "Claude", ready: true, connected: true, next: "set up" },
      { app: "Gemini", ready: false, connected: false, failed: true, next: "connection failed" },
    ]);
    expect(result.outro).toContain("Setup needs another try");
    expect(result.steps).toContain("Restart your computer and AI app, then rerun the install command.");
    expect(result.steps).toContain("https://github.com/udaysinghkanwar/amicooked/issues");
    expect(result.steps).toContain("connection failed");
  });

  it("points to the downloads when no app was set up", () => {
    const m = finishMessage([]);
    expect(m.steps).toBeNull();
    expect(m.outro).toContain("https://claude.ai/download");
    expect(m.outro).toContain("https://chatgpt.com/download");
  });
});

describe("setupPromptNotes", () => {
  it.each([false, true])("hides all suggestions without a connected app (video ready: %s)", (ready) => {
    expect(setupPromptNotes(false, true, ready)).toEqual([]);
    expect(setupPromptNotes(false, false, ready)).toEqual([]);
  });

  it("keeps starter prompts when login was skipped, without advertising video access", () => {
    const notes = setupPromptNotes(true, false, true);
    expect(notes.map((n) => n.title)).toEqual(["Try asking your AI"]);
    expect(notes[0].text).toContain("Am I cooked?");
  });

  it("keeps course suggestions if video preparation was skipped or failed", () => {
    expect(setupPromptNotes(true, true, false).map((n) => n.title)).toEqual(["Try asking your AI"]);
  });

  it("offers video prompts only with an app, verified login and ready tools", () => {
    const notes = setupPromptNotes(true, true, true);
    expect(notes.map((n) => n.title)).toEqual(["Try asking your AI", "Try asking for a lecture video"]);
    expect(notes[1].text).toContain("in one of my courses");
    expect(notes[1].text).not.toContain("[course]");
  });
});

describe("finishAfterQuit", () => {
  it("waits for Claude to quit, then writes the config and reopens it", async () => {
    const { finishAfterQuit } = await import("../../src/cli/afterQuit.js");
    const log: string[] = [];
    let polls = 0;
    let clock = 0;
    const code = await finishAfterQuit({
      running: () => (log.push("check"), ++polls < 3),
      write: () => log.push("write"),
      reopen: () => log.push("reopen"),
      wait: async (ms) => void (clock += ms),
      now: () => clock,
    });
    expect(code).toBe(0);
    expect(log).toEqual(["check", "check", "check", "write", "reopen"]);
  });

  it("gives up without writing if Claude is never quit", async () => {
    const { finishAfterQuit } = await import("../../src/cli/afterQuit.js");
    let clock = 0;
    const log: string[] = [];
    const code = await finishAfterQuit({
      running: () => true,
      write: () => log.push("write"),
      reopen: () => log.push("reopen"),
      wait: async (ms) => void (clock += ms * 1000),
      now: () => clock,
    });
    expect(code).toBe(1);
    expect(log).toEqual([]);
  });
});
