import {
  LIMITS,
  cleanLine,
  cleanText,
  emptyContent,
  makeId,
  normalizeContent,
  normalizeMeta,
  validateMetaForCreate,
  validateNotes,
  type AskResult,
  type CatchupDigest,
  type Coverage,
  type HandoverContent,
  type HandoverMeta,
  type QuestionRecord,
} from "../shared/schema.ts";
import { scrubSecrets } from "../shared/scrub.ts";
import { DEMO_CATCHUP, DEMO_SLUG } from "../shared/demo.ts";
import { AiError, generate, toApiError } from "./ai.ts";
import { assertOwner, editKeyFrom, hashKey, keyMatches, newEditKey, newSlug, subjectFor, validSlug } from "./auth.ts";
import { ApiError } from "./http.ts";
import {
  ANSWER_SYSTEM,
  ANSWER_TOOL,
  CATCHUP_SYSTEM,
  CATCHUP_TOOL,
  STRUCTURE_SYSTEM,
  STRUCTURE_TOOL,
  answerUserPrompt,
  catchupUserPrompt,
  structureUserPrompt,
} from "./prompts.ts";
import { RULES, consume } from "./ratelimit.ts";
import * as repo from "./repo.ts";

const today = () => new Date().toISOString().slice(0, 10);

/* ------------------------------------------------------------------ */
/* Structure notes into a handover (AI Gateway)                         */
/* ------------------------------------------------------------------ */

export async function structureNotes(body: Record<string, unknown>, ip: string | undefined) {
  const meta = normalizeMeta(body.meta);
  const check = validateNotes(body.notes);
  if (!check.ok) throw new ApiError(400, "invalid_notes", check.error, { notes: check.error });
  const existing = body.existing ? normalizeContent(body.existing) : undefined;

  const { text: notes, removed } = scrubSecrets(check.notes);
  await consume(RULES.structurePerIp, subjectFor(ip, "structure"));

  let content: HandoverContent;
  try {
    const result = await generate<unknown>({
      system: STRUCTURE_SYSTEM,
      user: structureUserPrompt(meta, notes, today(), existing),
      tool: STRUCTURE_TOOL,
      maxTokens: 4096,
      timeoutMs: 25_000,
    });
    content = normalizeContent(result.data);
  } catch (err) {
    throw toApiError(err, "build your handover");
  }
  content = keepIds(content, existing);
  if (!content.summary && content.workstreams.length === 0 && content.openItems.length === 0) {
    throw new ApiError(422, "nothing_found", "We couldn't find any work in those notes. Add a few lines about what you're working on.");
  }
  return { content, secretsRemoved: removed };
}

/** When merging, carry over ids for items whose names didn't change so editor state stays stable. */
function keepIds(next: HandoverContent, prev?: HandoverContent): HandoverContent {
  if (!prev) return next;
  const byName = new Map(prev.workstreams.map((w) => [w.name.toLowerCase(), w.id]));
  const used = new Set<string>();
  for (const w of next.workstreams) {
    const id = byName.get(w.name.toLowerCase());
    if (id && !used.has(id)) {
      w.id = id;
      used.add(id);
    }
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* Create / read / update / delete (Netlify Database)                   */
/* ------------------------------------------------------------------ */

export async function createHandover(body: Record<string, unknown>, ip: string | undefined) {
  // Honeypot: real people never fill the hidden "website" field.
  if (typeof body.website === "string" && body.website.trim()) {
    throw new ApiError(400, "rejected", "We couldn't create that handover.");
  }
  const meta = normalizeMeta(body.meta);
  const v = validateMetaForCreate(meta);
  if (!v.ok) throw new ApiError(400, "invalid_meta", Object.values(v.errors)[0], v.errors);
  const content = body.content ? normalizeContent(body.content) : emptyContent();

  await consume(RULES.createPerIp, subjectFor(ip, "create"));

  const key = newEditKey();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const created = await repo.createHandover({ slug: newSlug(), editKeyHash: hashKey(key), meta, content });
      return { slug: created.view.slug, key, handover: created.view };
    } catch (err) {
      if (!/unique|duplicate/i.test(String((err as Error)?.message)) || attempt === 2) throw err;
    }
  }
  throw new ApiError(500, "server_error", "Please try again.");
}

async function load(slugParam: string | undefined) {
  const slug = validSlug(slugParam);
  const h = await repo.findBySlug(slug);
  if (!h) throw new ApiError(404, "not_found", "We couldn't find that handover. It may have been deleted or expired.");
  return h;
}

export async function getHandover(req: Request, slug: string | undefined) {
  const h = await load(slug);
  const isOwner = keyMatches(editKeyFrom(req), h.editKeyHash);
  if (isOwner) return { role: "owner" as const, handover: h.view };
  if (req.headers.get("x-edit-key")) {
    throw new ApiError(403, "not_owner", "This private link isn't valid for this handover.");
  }
  if (h.view.status !== "published") {
    throw new ApiError(404, "not_published", "This handover isn't shared yet. Ask its owner to publish it.");
  }
  return { role: "viewer" as const, handover: repo.publicView(h) };
}

function assertEditable(h: repo.StoredHandover) {
  if (h.view.isDemo) throw new ApiError(403, "demo_locked", "The sample handover is read-only. Create your own to try editing.");
}

export async function patchHandover(req: Request, slug: string | undefined, body: Record<string, unknown>) {
  const h = await load(slug);
  assertEditable(h);
  assertOwner(req, h.editKeyHash);

  const patch: Parameters<typeof repo.updateHandover>[1] = {};
  if (body.meta !== undefined) patch.meta = normalizeMeta(body.meta, h.view.meta);
  if (body.content !== undefined) patch.content = normalizeContent(body.content);
  if (body.status !== undefined) {
    if (body.status !== "draft" && body.status !== "published") {
      throw new ApiError(400, "invalid_status", "Status must be draft or published.");
    }
    if (body.status === "published") {
      const meta = patch.meta ?? h.view.meta;
      const content = patch.content ?? h.view.content;
      if (!meta.ownerName) throw new ApiError(400, "invalid_meta", "Add your name before publishing.");
      if (!content.summary && content.workstreams.length === 0) {
        throw new ApiError(400, "empty", "Add a summary or at least one workstream before publishing.");
      }
    }
    patch.status = body.status;
  }
  await repo.updateHandover(h.id, patch);
  const fresh = await repo.findBySlug(h.view.slug);
  return { handover: fresh!.view };
}

export async function deleteHandover(req: Request, slug: string | undefined) {
  const h = await load(slug);
  assertEditable(h);
  assertOwner(req, h.editKeyHash);
  await repo.deleteHandover(h.id);
  return { deleted: true };
}

/* ------------------------------------------------------------------ */
/* Ask the handover (AI Gateway + Database log)                         */
/* ------------------------------------------------------------------ */

function cleanHistory(value: unknown): Array<{ q: string; a: string }> {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-3)
    .map((h) => ({
      q: cleanLine((h as Record<string, unknown>)?.q, LIMITS.questionMax),
      a: cleanText((h as Record<string, unknown>)?.a, 800),
    }))
    .filter((h) => h.q && h.a);
}

/** Only allow referrals to people the handover actually names. */
export function resolveReferral(name: string, meta: HandoverMeta, content: HandoverContent): string {
  const wanted = name.trim().toLowerCase();
  if (!wanted) return "";
  const people = new Set<string>();
  content.contacts.forEach((c) => people.add(c.name));
  content.workstreams.forEach((w) => w.cover && people.add(w.cover));
  content.decisions.forEach((d) => d.decider && people.add(d.decider));
  content.openItems.forEach((o) => o.owner && people.add(o.owner));
  people.delete(meta.ownerName);
  for (const p of people) if (p.toLowerCase() === wanted) return p;
  for (const p of people) {
    const lp = p.toLowerCase();
    if (lp.startsWith(wanted) || wanted.startsWith(lp)) return p;
  }
  return "";
}

export async function ask(req: Request, slug: string | undefined, body: Record<string, unknown>, ip: string | undefined): Promise<AskResult> {
  const h = await load(slug);
  const isOwner = keyMatches(editKeyFrom(req), h.editKeyHash);
  if (h.view.status !== "published" && !isOwner) {
    throw new ApiError(404, "not_published", "This handover isn't shared yet.");
  }
  const question = cleanLine(body.question, LIMITS.questionMax + 1);
  if (question.length < 3) throw new ApiError(400, "invalid_question", "Type a question first.");
  if (question.length > LIMITS.questionMax) {
    throw new ApiError(400, "invalid_question", `Keep questions under ${LIMITS.questionMax} characters.`);
  }
  const asker = cleanLine(body.asker, LIMITS.askerMax);

  await consume(RULES.askPerIp, subjectFor(ip, "ask"));
  await consume(RULES.askPerHandover, h.id);

  let data: { answer?: unknown; coverage?: unknown; referTo?: unknown };
  try {
    const result = await generate<typeof data>({
      system: ANSWER_SYSTEM,
      user: answerUserPrompt(h.view.meta, h.view.content, question, today(), cleanHistory(body.history)),
      tool: ANSWER_TOOL,
      maxTokens: 700,
      timeoutMs: 20_000,
      temperature: 0,
    });
    data = result.data;
  } catch (err) {
    throw toApiError(err, "answer that");
  }

  const answer = cleanText(data.answer, 1_500);
  if (!answer) throw toApiError(new AiError("bad_output", "empty"), "answer that");
  const coverage: Coverage = data.coverage === "covered" || data.coverage === "partial" ? data.coverage : "not_covered";
  const referTo = resolveReferral(cleanLine(data.referTo, 120), h.view.meta, h.view.content);

  // The owner trying out their own page isn't logged as a colleague's question.
  if (isOwner) return { id: makeId("preview"), answer, coverage, referTo };
  const saved = await repo.addQuestion(h.id, { asker, question, answer, coverage, referTo });
  return { id: saved.id, answer, coverage, referTo };
}

/* ------------------------------------------------------------------ */
/* Owner's "while you were away" log                                    */
/* ------------------------------------------------------------------ */

async function loadAsOwner(req: Request, slug: string | undefined) {
  const h = await load(slug);
  if (h.view.isDemo) return h; // demo dashboard is public and read-only
  assertOwner(req, h.editKeyHash);
  return h;
}

export async function listQuestions(req: Request, slug: string | undefined) {
  const h = await loadAsOwner(req, slug);
  const questions = await repo.listQuestions(h.id, h.view.isDemo);
  return { questions, catchup: h.lastCatchup };
}

export async function updateQuestion(req: Request, slug: string | undefined, questionId: string | undefined, body: Record<string, unknown>) {
  const h = await load(slug);
  assertEditable(h);
  assertOwner(req, h.editKeyHash);

  if (questionId === "all") {
    if (body.seen === true) await repo.markAllSeen(h.id);
    return { ok: true };
  }
  if (!questionId || !/^[0-9a-f-]{36}$/i.test(questionId)) throw new ApiError(404, "not_found", "Question not found.");
  const q = await repo.getQuestion(h.id, questionId);
  if (!q) throw new ApiError(404, "not_found", "Question not found.");

  // "Teach the handover": the owner's answer becomes an FAQ entry so the next person gets it right.
  if (body.addToFaq !== undefined) {
    const answer = cleanText(body.addToFaq, LIMITS.faqAnswerMax);
    if (answer.length < 2) throw new ApiError(400, "invalid_answer", "Write an answer first.");
    const content = h.view.content;
    if (content.faq.length >= LIMITS.listMax) content.faq.shift();
    content.faq.push({ id: makeId("fq"), q: cleanLine(q.question, LIMITS.questionMax), a: answer });
    await repo.updateHandover(h.id, { content: normalizeContent(content) });
    await repo.setQuestionSeen(h.id, q.id, true);
    return { ok: true, content: (await repo.findBySlug(h.view.slug))!.view.content };
  }
  if (typeof body.seen === "boolean") await repo.setQuestionSeen(h.id, q.id, body.seen);
  return { ok: true };
}

export async function catchup(req: Request, slug: string | undefined): Promise<CatchupDigest> {
  const h = await loadAsOwner(req, slug);
  if (h.view.isDemo || h.view.slug === DEMO_SLUG) {
    return h.lastCatchup ?? { ...DEMO_CATCHUP, generatedAt: new Date().toISOString() };
  }
  const questions = (await repo.listQuestions(h.id, false, 120)).reverse();
  if (questions.length === 0) {
    const digest: CatchupDigest = {
      headline: "Nobody has asked anything yet. Your handover is doing its job quietly.",
      bullets: [],
      followUps: [],
      generatedAt: new Date().toISOString(),
      questionCount: 0,
    };
    return digest;
  }
  await consume(RULES.catchupPerHandover, h.id);
  let data: { headline?: unknown; bullets?: unknown; followUps?: unknown };
  try {
    const result = await generate<typeof data>({
      system: CATCHUP_SYSTEM,
      user: catchupUserPrompt(h.view.meta, questions as QuestionRecord[]),
      tool: CATCHUP_TOOL,
      maxTokens: 900,
      timeoutMs: 22_000,
    });
    data = result.data;
  } catch (err) {
    throw toApiError(err, "write your catch-up");
  }
  const list = (v: unknown, max: number) =>
    (Array.isArray(v) ? v : []).map((s) => cleanLine(s, 300)).filter(Boolean).slice(0, max);
  const digest: CatchupDigest = {
    headline: cleanLine(data.headline, 300) || `${questions.length} questions while you were away.`,
    bullets: list(data.bullets, 6),
    followUps: list(data.followUps, 5),
    generatedAt: new Date().toISOString(),
    questionCount: questions.length,
  };
  await repo.saveCatchup(h.id, digest);
  return digest;
}
