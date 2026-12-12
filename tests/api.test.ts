import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { ctx, mockGateway, req, setGateway, startTestDatabase } from "./helpers.ts";
import structure from "../netlify/functions/structure.mts";
import createFn from "../netlify/functions/handovers.mts";
import handoverFn from "../netlify/functions/handover.mts";
import askFn from "../netlify/functions/ask.mts";
import questionsFn from "../netlify/functions/questions.mts";
import catchupFn from "../netlify/functions/catchup.mts";
import healthFn from "../netlify/functions/health.mts";
import { purgeExpired } from "../server/repo.ts";
import { db } from "../server/db.ts";
import { DEMO_CONTENT, DEMO_QUESTIONS, SAMPLE_NOTES } from "../shared/demo.ts";

let stop: () => Promise<void>;
beforeAll(async () => {
  const t = await startTestDatabase();
  stop = t.stop;
});
afterAll(async () => stop?.());
beforeEach(() => setGateway());

const META = {
  title: "",
  ownerName: "Ada Obi",
  ownerRole: "Product lead",
  team: "Growth",
  awayFrom: "2026-12-20",
  returnOn: "2027-01-04",
  reachability: "Not reachable.",
};

const STRUCTURED = {
  summary: "Launch prep is on track. Ken covers engineering.",
  workstreams: [
    {
      name: "Spring launch",
      status: "at risk",
      summary: "Landing page 80% done.",
      cover: "Ken Ito",
      nextSteps: ["Review copy"],
      links: [{ label: "Plan", url: "https://example.com/plan" }, { label: "Bad", url: "javascript:alert(1)" }],
    },
  ],
  openItems: [{ title: "Send invoices", detail: "", owner: "Ken Ito", due: "Dec 22", priority: "urgent" }],
  decisions: [],
  contacts: [{ name: "Ken Ito", role: "Eng", askAbout: "Anything technical", reach: "Slack" }],
  risks: [],
  resources: [],
  faq: [{ q: "Who covers launch?", a: "Ken Ito." }],
};

async function body(res: Response) {
  return { status: res.status, data: (await res.json()) as any };
}

let ipCounter = 0;
async function createDraft(content: unknown = STRUCTURED) {
  const { status, data } = await body(await createFn(req("POST", "/api/handovers", { body: { meta: META, content } }), ctx({}, `198.18.0.${++ipCounter}`)));
  expect(status).toBe(201);
  return data as { slug: string; key: string; handover: any };
}

describe("health", () => {
  test("reports database and gateway status", async () => {
    const { status, data } = await body(await healthFn(req("GET", "/api/health"), ctx()));
    expect(status).toBe(200);
    expect(data).toMatchObject({ ok: true, database: "ok", aiGateway: "configured" });
  });

  test("503 when the gateway variables are missing", async () => {
    delete process.env.ANTHROPIC_BASE_URL;
    const { status, data } = await body(await healthFn(req("GET", "/api/health"), ctx()));
    expect(status).toBe(503);
    expect(data.aiGateway).toBe("missing");
  });
});

describe("structure notes with AI Gateway", () => {
  test("sends a forced tool call to the gateway and returns normalized content", async () => {
    const calls = mockGateway([{ tool: STRUCTURED }]);
    const notes = `${SAMPLE_NOTES}\npassword: hunter2`;
    const { status, data } = await body(
      await structure(req("POST", "/api/structure", { body: { meta: META, notes } }), ctx()),
    );
    expect(status).toBe(200);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://gateway.test/anthropic/v1/messages");
    expect(calls[0].headers["x-api-key"]).toBe("test-key");
    expect(calls[0].body.tool_choice).toEqual({ type: "tool", name: "save_handover" });
    expect(calls[0].body.messages[0].content).not.toContain("hunter2");
    expect(data.secretsRemoved).toBe(1);
    expect(data.content.workstreams[0].status).toBe("at_risk");
    expect(data.content.workstreams[0].links).toHaveLength(1);
    expect(data.content.openItems[0].priority).toBe("normal");
    expect(data.content.workstreams[0].id).toMatch(/^ws_/);
  });

  test("falls back to the second model when the first isn't on the gateway", async () => {
    const calls = mockGateway([
      { status: 404, body: JSON.stringify({ error: { message: "model not found" } }) },
      { tool: STRUCTURED },
    ]);
    const res = await structure(req("POST", "/api/structure", { body: { meta: META, notes: SAMPLE_NOTES } }), ctx());
    expect(res.status).toBe(200);
    expect(calls.map((c) => c.body.model)).toEqual(["claude-haiku-5-5", "claude-haiku-4-5"]);
  });

  test("friendly errors for credits, busy and missing gateway", async () => {
    mockGateway([{ status: 402 }]);
    let r = await body(await structure(req("POST", "/api/structure", { body: { meta: META, notes: SAMPLE_NOTES } }), ctx()));
    expect(r.status).toBe(503);
    expect(r.data.error.code).toBe("ai_paused");

    mockGateway([{ status: 429 }]);
    r = await body(await structure(req("POST", "/api/structure", { body: { meta: META, notes: SAMPLE_NOTES } }), ctx()));
    expect(r.status).toBe(429);

    delete process.env.ANTHROPIC_API_KEY;
    r = await body(await structure(req("POST", "/api/structure", { body: { meta: META, notes: SAMPLE_NOTES } }), ctx()));
    expect(r.data.error.code).toBe("ai_not_configured");
  });

  test("recovers JSON when the model answers in text", async () => {
    mockGateway([{ text: `Here you go: ${JSON.stringify(STRUCTURED)}` }]);
    const res = await structure(req("POST", "/api/structure", { body: { meta: META, notes: SAMPLE_NOTES } }), ctx({}, "198.51.100.2"));
    expect(res.status).toBe(200);
  });

  test("rejects notes that are too short or too long", async () => {
    let r = await body(await structure(req("POST", "/api/structure", { body: { meta: META, notes: "hi" } }), ctx()));
    expect(r.status).toBe(400);
    r = await body(await structure(req("POST", "/api/structure", { body: { meta: META, notes: "x".repeat(15_001) } }), ctx()));
    expect(r.status).toBe(400);
  });

  test("blocks cross-site requests", async () => {
    const res = await structure(
      req("POST", "/api/structure", { body: { meta: META, notes: SAMPLE_NOTES }, origin: "https://evil.example" }),
      ctx(),
    );
    expect(res.status).toBe(403);
  });
});

describe("handover lifecycle in Netlify Database", () => {
  test("create returns a key once and stores only its hash", async () => {
    const { slug, key, handover } = await createDraft();
    expect(slug).toMatch(/^[a-z0-9]{10}$/);
    expect(key.length).toBeGreaterThan(20);
    expect(handover.status).toBe("draft");
    expect(handover.meta.title).toBe("Ada Obi's handover");
    const rows = await db().sql<{ edit_key_hash: string }>`SELECT edit_key_hash FROM handovers WHERE slug = ${slug}`;
    expect(rows[0].edit_key_hash).not.toContain(key);
    expect(rows[0].edit_key_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  test("validates required fields and the honeypot", async () => {
    let r = await body(await createFn(req("POST", "/api/handovers", { body: { meta: { ...META, returnOn: null } } }), ctx()));
    expect(r.status).toBe(400);
    expect(r.data.error.details.returnOn).toBeTruthy();
    r = await body(await createFn(req("POST", "/api/handovers", { body: { meta: META, website: "spam" } }), ctx()));
    expect(r.status).toBe(400);
  });

  test("drafts are private until published", async () => {
    const { slug, key } = await createDraft();
    let r = await body(await handoverFn(req("GET", `/api/handovers/${slug}`), ctx({ slug })));
    expect(r.status).toBe(404);

    r = await body(await handoverFn(req("GET", `/api/handovers/${slug}`, { key }), ctx({ slug })));
    expect(r.status).toBe(200);
    expect(r.data.role).toBe("owner");

    r = await body(await handoverFn(req("GET", `/api/handovers/${slug}`, { key: "wrong" }), ctx({ slug })));
    expect(r.status).toBe(403);

    r = await body(await handoverFn(req("PATCH", `/api/handovers/${slug}`, { key, body: { status: "published" } }), ctx({ slug })));
    expect(r.status).toBe(200);
    expect(r.data.handover.publishedAt).toBeTruthy();

    r = await body(await handoverFn(req("GET", `/api/handovers/${slug}`), ctx({ slug })));
    expect(r.status).toBe(200);
    expect(r.data.role).toBe("viewer");
    expect(r.data.handover).not.toHaveProperty("expiresAt");
  });

  test("owner edits are normalized; others can't edit", async () => {
    const { slug, key } = await createDraft();
    const content = { ...STRUCTURED, summary: "  Updated  ", workstreams: [] };
    let r = await body(
      await handoverFn(req("PATCH", `/api/handovers/${slug}`, { key, body: { content, meta: { returnOn: "2027-01-10" } } }), ctx({ slug })),
    );
    expect(r.status).toBe(200);
    expect(r.data.handover.content.summary).toBe("Updated");
    expect(r.data.handover.meta.returnOn).toBe("2027-01-10");
    expect(r.data.handover.meta.ownerName).toBe("Ada Obi");
    expect(r.data.handover.expiresAt.slice(0, 10)).toBe("2027-02-09");

    r = await body(await handoverFn(req("PATCH", `/api/handovers/${slug}`, { body: { content } }), ctx({ slug })));
    expect(r.status).toBe(403);
  });

  test("delete removes the handover and its questions", async () => {
    const { slug, key } = await createDraft();
    const r = await handoverFn(req("DELETE", `/api/handovers/${slug}`, { key }), ctx({ slug }));
    expect(r.status).toBe(200);
    const gone = await handoverFn(req("GET", `/api/handovers/${slug}`, { key }), ctx({ slug }));
    expect(gone.status).toBe(404);
  });

  test("the sample handover is public and read-only", async () => {
    let r = await body(await handoverFn(req("GET", "/api/handovers/demo"), ctx({ slug: "demo" })));
    expect(r.status).toBe(200);
    expect(r.data.handover.isDemo).toBe(true);
    expect(r.data.handover.content.workstreams).toHaveLength(DEMO_CONTENT.workstreams.length);
    expect(r.data.handover.meta.awayFrom).toBe("2026-12-19");

    r = await body(await handoverFn(req("PATCH", "/api/handovers/demo", { key: "x", body: { status: "draft" } }), ctx({ slug: "demo" })));
    expect(r.status).toBe(403);
    expect(r.data.error.code).toBe("demo_locked");

    r = await body(await questionsFn(req("GET", "/api/handovers/demo/questions"), ctx({ slug: "demo" })));
    expect(r.status).toBe(200);
    expect(r.data.questions).toHaveLength(DEMO_QUESTIONS.length);
    expect(r.data.catchup.headline).toBeTruthy();
  });
});

describe("asking the handover", () => {
  test("answers from the handover, logs the question and limits referrals to named people", async () => {
    const { slug, key } = await createDraft();
    await handoverFn(req("PATCH", `/api/handovers/${slug}`, { key, body: { status: "published" } }), ctx({ slug }));

    const calls = mockGateway([
      { tool: { answer: "Ken Ito covers the launch.", coverage: "covered", referTo: "ken ito" } },
      { tool: { answer: "Not covered.", coverage: "not_covered", referTo: "Ada Obi" } },
    ]);
    let r = await body(
      await askFn(req("POST", `/api/handovers/${slug}/ask`, { body: { question: "Who covers launch?", asker: "Sam" } }), ctx({ slug })),
    );
    expect(r.status).toBe(200);
    expect(r.data).toMatchObject({ coverage: "covered", referTo: "Ken Ito" });
    expect(calls[0].body.messages[0].content).toContain("Spring launch");
    expect(calls[0].body.temperature).toBe(0);

    r = await body(await askFn(req("POST", `/api/handovers/${slug}/ask`, { body: { question: "Budget?" } }), ctx({ slug })));
    expect(r.data.referTo).toBe(""); // the owner is away, so never a referral target

    const list = await body(await questionsFn(req("GET", `/api/handovers/${slug}/questions`, { key }), ctx({ slug })));
    expect(list.data.questions).toHaveLength(2);
    expect(list.data.questions[1].asker).toBe("Sam");

    const owner = await body(await handoverFn(req("GET", `/api/handovers/${slug}`, { key }), ctx({ slug })));
    expect(owner.data.handover.unseenQuestions).toBe(2);
  });

  test("owner's preview questions are not logged; drafts can't be asked by others", async () => {
    const { slug, key } = await createDraft();
    mockGateway([{ tool: { answer: "Yes.", coverage: "covered", referTo: "" } }]);
    let r = await body(await askFn(req("POST", `/api/handovers/${slug}/ask`, { key, body: { question: "Test?" } }), ctx({ slug })));
    expect(r.status).toBe(200);
    expect(r.data.id).toMatch(/^preview_/);
    r = await body(await askFn(req("POST", `/api/handovers/${slug}/ask`, { body: { question: "Test?" } }), ctx({ slug })));
    expect(r.status).toBe(404);
    const list = await body(await questionsFn(req("GET", `/api/handovers/${slug}/questions`, { key }), ctx({ slug })));
    expect(list.data.questions).toHaveLength(0);
  });

  test("questions list needs the owner's key", async () => {
    const { slug } = await createDraft();
    const r = await questionsFn(req("GET", `/api/handovers/${slug}/questions`), ctx({ slug }));
    expect(r.status).toBe(403);
  });

  test("rate limits handover creation per visitor", async () => {
    let last = 0;
    for (let i = 0; i < 11; i++) {
      last = (await createFn(req("POST", "/api/handovers", { body: { meta: META } }), ctx({}, "192.0.2.200"))).status;
    }
    expect(last).toBe(429);
  });

  test("rate limits questions per visitor", async () => {
    const { slug, key } = await createDraft();
    await handoverFn(req("PATCH", `/api/handovers/${slug}`, { key, body: { status: "published" } }), ctx({ slug }));
    mockGateway(() => ({ tool: { answer: "Ok.", coverage: "covered", referTo: "" } }));
    let last = 0;
    for (let i = 0; i < 26; i++) {
      const res = await askFn(req("POST", `/api/handovers/${slug}/ask`, { body: { question: `Q${i}?` } }), ctx({ slug }, "192.0.2.99"));
      last = res.status;
    }
    expect(last).toBe(429);
  });

  test("owner can teach the handover by turning an answer into an FAQ entry", async () => {
    const { slug, key } = await createDraft();
    await handoverFn(req("PATCH", `/api/handovers/${slug}`, { key, body: { status: "published" } }), ctx({ slug }));
    mockGateway([{ tool: { answer: "Not covered.", coverage: "not_covered", referTo: "" } }]);
    const asked = await body(await askFn(req("POST", `/api/handovers/${slug}/ask`, { body: { question: "What's the budget?" } }), ctx({ slug }, "192.0.2.50")));
    const id = asked.data.id;
    const r = await body(
      await questionsFn(req("PATCH", `/api/handovers/${slug}/questions/${id}`, { key, body: { addToFaq: "It's $5,000." } }), ctx({ slug, id })),
    );
    expect(r.status).toBe(200);
    expect(r.data.content.faq.at(-1)).toMatchObject({ q: "What's the budget?", a: "It's $5,000." });
    const list = await body(await questionsFn(req("GET", `/api/handovers/${slug}/questions`, { key }), ctx({ slug })));
    expect(list.data.questions[0].seen).toBe(true);
  });
});

describe("catch-up summary", () => {
  test("no questions means no AI call", async () => {
    const { slug, key } = await createDraft();
    const calls = mockGateway([{ tool: {} }]);
    const r = await body(await catchupFn(req("POST", `/api/handovers/${slug}/catchup`, { key }), ctx({ slug })));
    expect(r.status).toBe(200);
    expect(r.data.questionCount).toBe(0);
    expect(calls).toHaveLength(0);
  });

  test("summarizes questions and caches the digest", async () => {
    const { slug, key } = await createDraft();
    await handoverFn(req("PATCH", `/api/handovers/${slug}`, { key, body: { status: "published" } }), ctx({ slug }));
    mockGateway([
      { tool: { answer: "A", coverage: "covered", referTo: "" } },
      { tool: { headline: "1 question.", bullets: ["Sam asked about launch"], followUps: ["Thank Ken"] } },
    ]);
    await askFn(req("POST", `/api/handovers/${slug}/ask`, { body: { question: "Launch?" } }), ctx({ slug }, "192.0.2.51"));
    const r = await body(await catchupFn(req("POST", `/api/handovers/${slug}/catchup`, { key }), ctx({ slug })));
    expect(r.data).toMatchObject({ headline: "1 question.", questionCount: 1, followUps: ["Thank Ken"] });
    const list = await body(await questionsFn(req("GET", `/api/handovers/${slug}/questions`, { key }), ctx({ slug })));
    expect(list.data.catchup.headline).toBe("1 question.");
  });
});

describe("cleanup", () => {
  test("deletes expired handovers but never the demo", async () => {
    const { slug } = await createDraft();
    await db().sql`UPDATE handovers SET expires_at = now() - interval '1 day' WHERE slug = ${slug}`;
    await db().sql`UPDATE handovers SET expires_at = now() - interval '1 day' WHERE slug = 'demo'`;
    const result = await purgeExpired();
    expect(result.handovers).toBeGreaterThanOrEqual(1);
    const left = await db().sql<{ slug: string }>`SELECT slug FROM handovers WHERE slug IN (${slug}, 'demo')`;
    expect(left.map((r) => r.slug)).toEqual(["demo"]);
  });
});
