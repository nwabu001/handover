import { describe, expect, test } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import {
  cleanDate,
  cleanUrl,
  normalizeContent,
  normalizeMeta,
  validateNotes,
  LIMITS,
} from "../shared/schema.ts";
import { scrubSecrets } from "../shared/scrub.ts";
import { DEMO_CONTENT } from "../shared/demo.ts";
import { buildDemoSeedSql } from "../shared/demo-seed.ts";
import { extractJsonObject, generate, setFetchForTests } from "../server/ai.ts";
import { hashKey, keyMatches, newSlug } from "../server/auth.ts";
import { resolveReferral } from "../server/services.ts";

describe("normalizeContent", () => {
  test("drops junk, clamps sizes and fixes enums", () => {
    const c = normalizeContent({
      summary: "x".repeat(5000),
      workstreams: [{ name: "A", status: "BLOCKED" }, { name: "", summary: "" }, "nope"],
      openItems: Array.from({ length: 40 }, (_, i) => ({ title: `T${i}`, priority: "p0" })),
      contacts: [{ role: "no name" }],
      resources: [{ label: "x", url: "ftp://example.com" }, { url: "www.example.com/a" }],
      faq: [{ q: "q", a: "" }],
      extra: "ignored",
    });
    expect(c.summary.length).toBe(LIMITS.longText);
    expect(c.workstreams).toHaveLength(1);
    expect(c.workstreams[0].status).toBe("blocked");
    expect(c.openItems).toHaveLength(LIMITS.listMax);
    expect(c.openItems[0].priority).toBe("normal");
    expect(c.contacts).toHaveLength(0);
    expect(c.resources).toEqual([expect.objectContaining({ url: "https://www.example.com/a", label: "example.com" })]);
    expect(c.faq).toHaveLength(0);
    expect(c).not.toHaveProperty("extra");
  });

  test("gives every item a unique id", () => {
    const c = normalizeContent({ workstreams: [{ id: "dup", name: "a" }, { id: "dup", name: "b" }] });
    expect(new Set(c.workstreams.map((w) => w.id)).size).toBe(2);
  });

  test("the demo content is already normalized", () => {
    expect(normalizeContent(DEMO_CONTENT)).toEqual(DEMO_CONTENT);
  });
});

describe("meta and validation", () => {
  test("dates must be real calendar dates and return can't precede leave", () => {
    expect(cleanDate("2026-02-30")).toBeNull();
    expect(cleanDate("2026-12-19")).toBe("2026-12-19");
    const m = normalizeMeta({ ownerName: "Ada", awayFrom: "2027-01-10", returnOn: "2027-01-02" });
    expect(m.returnOn).toBeNull();
    expect(m.title).toBe("Ada's handover");
  });

  test("urls: only http(s), no credentials", () => {
    expect(cleanUrl("javascript:alert(1)")).toBe("");
    expect(cleanUrl("https://user:pw@example.com")).toBe("");
    expect(cleanUrl("https://example.com/x")).toBe("https://example.com/x");
  });

  test("notes length limits", () => {
    expect(validateNotes("short").ok).toBe(false);
    expect(validateNotes("a".repeat(100)).ok).toBe(true);
    expect(validateNotes("a".repeat(LIMITS.notesMax + 1)).ok).toBe(false);
  });
});

describe("scrubSecrets", () => {
  test("removes passwords, keys and tokens but keeps normal text", () => {
    const input = [
      "Staging password: s3cr3t!",
      "stripe sk_live_abcdefghijklmnop",
      "AWS AKIAABCDEFGHIJKLMNOP",
      "repo token ghp_abcdefghijklmnopqrstuvwxyz0123456789",
      "db https://admin:pw@db.example.com/x",
      "The PIN pad on floor 3 is broken",
    ].join("\n");
    const { text, removed } = scrubSecrets(input);
    expect(text).not.toContain("s3cr3t");
    expect(text).not.toContain("sk_live_");
    expect(text).not.toContain("AKIA");
    expect(text).not.toContain("ghp_");
    expect(text).not.toContain("admin:pw");
    expect(text).toContain("https://db.example.com/x");
    expect(text).toContain("PIN pad");
    expect(removed).toBe(5);
  });
});

describe("auth helpers", () => {
  test("keys are checked against a hash in constant time", () => {
    const h = hashKey("abc");
    expect(keyMatches("abc", h)).toBe(true);
    expect(keyMatches("abd", h)).toBe(false);
    expect(keyMatches("abc", "locked-demo")).toBe(false);
    expect(keyMatches(null, h)).toBe(false);
  });

  test("slugs avoid ambiguous characters", () => {
    for (let i = 0; i < 50; i++) expect(newSlug()).toMatch(/^[a-hjkmnp-z2-9]{10}$/);
  });
});

describe("AI client", () => {
  test("extracts JSON from text", () => {
    expect(extractJsonObject('sure {"a":1} done')).toEqual({ a: 1 });
    expect(extractJsonObject("no json")).toBeUndefined();
  });

  test("times out instead of hanging the function", async () => {
    process.env.ANTHROPIC_BASE_URL = "https://gateway.test";
    process.env.ANTHROPIC_API_KEY = "k";
    setFetchForTests(((_u: string, init: RequestInit) =>
      new Promise((_r, reject) =>
        init.signal?.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" }))),
      )) as unknown as typeof fetch);
    const started = Date.now();
    await expect(
      generate({ system: "s", user: "u", tool: { name: "t", description: "d", input_schema: {} }, maxTokens: 10, timeoutMs: 2000 }),
    ).rejects.toMatchObject({ kind: "timeout" });
    expect(Date.now() - started).toBeLessThan(3000);
    setFetchForTests(undefined);
  });
});

describe("referrals", () => {
  test("only people named in the handover, never the owner", () => {
    const meta = normalizeMeta({ ownerName: "Maya Okafor" });
    expect(resolveReferral("daniel", meta, DEMO_CONTENT)).toBe("Daniel Reyes");
    expect(resolveReferral("Maya Okafor", meta, DEMO_CONTENT)).toBe("");
    expect(resolveReferral("Someone Else", meta, DEMO_CONTENT)).toBe("");
  });
});

describe("migrations", () => {
  test("file names follow Netlify's <number>_<slug> rule", () => {
    for (const f of readdirSync("netlify/database/migrations")) {
      expect(f).toMatch(/^\d+_[a-z0-9_-]+\.sql$/);
    }
  });

  test("the demo seed migration matches shared/demo.ts", () => {
    const sql = readFileSync("netlify/database/migrations/20261211000200_seed_demo.sql", "utf8");
    expect(sql).toBe(buildDemoSeedSql());
  });
});
