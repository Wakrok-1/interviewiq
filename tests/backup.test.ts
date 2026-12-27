import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const later: (() => Promise<void>)[] = [];
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (work: () => Promise<void>) => later.push(work),
}));

const net = vi.fn();
const reply = (value: unknown) => Response.json({ choices: [{ message: { content: typeof value === "string" ? value : JSON.stringify(value) } }] });
const read = (raw: unknown) => ((raw as { ok?: boolean } | null)?.ok ? "good" : null);
const models = () => net.mock.calls.filter(([url]) => String(url).includes("completions")).map(([, o]) => JSON.parse(o.body).model);
const alerts = () => net.mock.calls.filter(([url]) => url === "https://alert.test/x").map(([, o]) => o.body);
const runLater = async () => { while (later.length) await later.shift()!(); };

async function load() {
  vi.resetModules(); // a fresh server, with nothing counted yet
  return import("@/lib/ai");
}

beforeEach(() => {
  net.mockReset();
  later.length = 0;
  vi.stubGlobal("fetch", net);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubEnv("GROQ_API_KEY", "g");
  vi.stubEnv("ALERT_URL", "https://alert.test/x");
  vi.stubEnv("BACKUP_AI_URL", "https://other.test/completions");
  vi.stubEnv("BACKUP_AI_KEY", "other-key");
  vi.stubEnv("BACKUP_AI_MODEL", "other-model");
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("when the main AI fails", () => {
  it("uses the smaller model at once, and tells the owner once an hour", async () => {
    const { askJson } = await load();
    net.mockImplementation(async (url, o) =>
      url === "https://alert.test/x" ? new Response() : JSON.parse(o.body).model.includes("120b") ? new Response("gone", { status: 404 }) : reply({ ok: true }));
    expect(await askJson("s", {}, read)).toBe("good");
    expect(await askJson("s", {}, read)).toBe("good");
    expect(models()).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
    await runLater();
    expect(alerts()).toEqual(["InterviewIQ: the main AI failed. The backup is doing the work. (openai/gpt-oss-120b: 404)"]);
  });
  it("goes to the other company with its own key when Groq is down", async () => {
    const { askJson } = await load();
    net.mockImplementation(async (url) => {
      if (String(url).includes("groq")) throw new Error("down");
      return reply('```json\n{"ok":true}\n```');
    });
    expect(await askJson("s", {}, read)).toBe("good");
    const [url, options] = net.mock.calls[2];
    expect(url).toBe("https://other.test/completions");
    expect(options.headers.Authorization).toBe("Bearer other-key");
  });
  it("asks the same model again only for an unreadable answer", async () => {
    const { askJson } = await load();
    net.mockResolvedValueOnce(reply("oops")).mockResolvedValueOnce(reply({ ok: true }));
    expect(await askJson("s", {}, read)).toBe("good");
    expect(models()).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-120b"]);
    await runLater();
    expect(alerts()).toEqual([]);
  });
  it("says so when nothing works, without details from the AI company", async () => {
    const { askJson } = await load();
    net.mockImplementation(async () => new Response("organization org_1", { status: 429 }));
    const res = (await askJson("s", { secret: "my answer" }, read)) as Response;
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain("org_1");
    await runLater();
    expect(alerts()[0]).toContain("no AI answered");
    expect(alerts()[0]).not.toContain("my answer");
  });
  it("works without a second company and without alerts", async () => {
    vi.stubEnv("BACKUP_AI_KEY", "");
    vi.stubEnv("ALERT_URL", "");
    const { askJson } = await load();
    net.mockImplementation(async () => new Response("", { status: 500 }));
    expect(((await askJson("s", {}, read)) as Response).status).toBe(502);
    expect(models()).toEqual(["openai/gpt-oss-120b", "openai/gpt-oss-20b"]);
    expect(later).toEqual([]);
  });
});

describe("when the main transcription fails", () => {
  it("uses the faster Whisper", async () => {
    const { transcribe } = await load();
    net.mockImplementation(async (_url, o) =>
      o.body?.get?.("model") === "whisper-large-v3" ? new Response("", { status: 500 }) : Response.json({ text: "Hello." }));
    expect(await transcribe(new Blob(["x"]), "a.webm", {}, {})).toEqual({ clean: { text: "Hello." }, verbatim: null });
  });
});

describe("the shared counter", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://db.test");
    vi.stubEnv("SUPABASE_SECRET_KEY", "sb_secret_x");
  });
  it("is asked with a scrambled visitor, never the IP address", async () => {
    vi.resetModules();
    const { takeTurn } = await import("@/lib/limits");
    net.mockResolvedValue(Response.json(120));
    expect(await takeTurn("analyze:203.0.113.9", 40, 600)).toBe(120);
    const [url, options] = net.mock.calls[0];
    expect(String(url)).toContain("/rpc/take_turn");
    expect(options.body).not.toContain("203.0.113.9");
    expect(JSON.parse(options.body)).toMatchObject({ p_limit: 40, p_seconds: 600 });
  });
  it("falls back to memory when the database is down", async () => {
    vi.resetModules();
    const { takeTurn } = await import("@/lib/limits");
    net.mockRejectedValue(new Error("down"));
    expect(await takeTurn("k", 1, 600)).toBe(0);
    expect(await takeTurn("k", 1, 600)).toBeGreaterThan(0);
  });
});
