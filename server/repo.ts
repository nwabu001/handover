import { db } from "./db.ts";
import {
  normalizeContent,
  normalizeMeta,
  type CatchupDigest,
  type Coverage,
  type HandoverContent,
  type HandoverMeta,
  type HandoverStatus,
  type OwnerHandover,
  type PublicHandover,
  type QuestionRecord,
} from "../shared/schema.ts";

interface HandoverRow {
  id: string;
  slug: string;
  edit_key_hash: string;
  title: string;
  owner_name: string;
  owner_role: string;
  team: string;
  away_from: string | Date | null;
  return_on: string | Date | null;
  reachability: string;
  content: unknown;
  status: HandoverStatus;
  is_demo: boolean;
  last_catchup: unknown;
  created_at: string | Date;
  updated_at: string | Date;
  published_at: string | Date | null;
  expires_at: string | Date | null;
  unseen?: number;
}

export interface StoredHandover {
  id: string;
  editKeyHash: string;
  lastCatchup: CatchupDigest | null;
  view: OwnerHandover;
}

const iso = (v: string | Date | null | undefined): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : new Date(v).toISOString();

/** DATE columns can come back as Date objects at local midnight or as strings. */
function dateOnly(v: string | Date | null): string | null {
  if (v == null) return null;
  if (typeof v === "string") return v.slice(0, 10);
  const y = v.getFullYear();
  const m = String(v.getMonth() + 1).padStart(2, "0");
  const d = String(v.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseJson(v: unknown): unknown {
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return null;
    }
  }
  return v;
}

function toStored(row: HandoverRow): StoredHandover {
  const meta: HandoverMeta = {
    title: row.title,
    ownerName: row.owner_name,
    ownerRole: row.owner_role,
    team: row.team,
    awayFrom: dateOnly(row.away_from),
    returnOn: dateOnly(row.return_on),
    reachability: row.reachability,
  };
  const catchup = parseJson(row.last_catchup) as CatchupDigest | null;
  return {
    id: row.id,
    editKeyHash: row.edit_key_hash,
    lastCatchup: catchup && typeof catchup === "object" ? catchup : null,
    view: {
      slug: row.slug,
      meta,
      content: normalizeContent(parseJson(row.content)),
      status: row.status,
      isDemo: row.is_demo,
      updatedAt: iso(row.updated_at)!,
      publishedAt: iso(row.published_at),
      createdAt: iso(row.created_at)!,
      expiresAt: iso(row.expires_at),
      unseenQuestions: Number(row.unseen ?? 0),
    },
  };
}

export function publicView(h: StoredHandover): PublicHandover {
  const { slug, meta, content, status, isDemo, updatedAt, publishedAt } = h.view;
  return { slug, meta, content, status, isDemo, updatedAt, publishedAt };
}

export async function findBySlug(slug: string): Promise<StoredHandover | null> {
  const rows = await db().sql<HandoverRow>`
    SELECT h.*,
      (SELECT count(*)::int FROM questions q WHERE q.handover_id = h.id AND NOT q.seen AND (NOT h.is_demo OR q.is_seed)) AS unseen
    FROM handovers h WHERE h.slug = ${slug} LIMIT 1`;
  return rows[0] ? toStored(rows[0]) : null;
}

export async function createHandover(input: {
  slug: string;
  editKeyHash: string;
  meta: HandoverMeta;
  content: HandoverContent;
}): Promise<StoredHandover> {
  const m = input.meta;
  const rows = await db().sql<HandoverRow>`
    INSERT INTO handovers (slug, edit_key_hash, title, owner_name, owner_role, team, away_from, return_on, reachability, content, expires_at)
    VALUES (
      ${input.slug}, ${input.editKeyHash}, ${m.title}, ${m.ownerName}, ${m.ownerRole}, ${m.team},
      ${m.awayFrom}::date, ${m.returnOn}::date, ${m.reachability}, ${JSON.stringify(input.content)}::jsonb,
      COALESCE(${m.returnOn}::date, current_date + 60) + 30
    )
    RETURNING *, 0 AS unseen`;
  return toStored(rows[0]);
}

export async function updateHandover(
  id: string,
  patch: { meta?: HandoverMeta; content?: HandoverContent; status?: HandoverStatus },
): Promise<void> {
  const sql = db().sql;
  if (patch.meta) {
    const m = patch.meta;
    await sql`
      UPDATE handovers SET title = ${m.title}, owner_name = ${m.ownerName}, owner_role = ${m.ownerRole}, team = ${m.team},
        away_from = ${m.awayFrom}::date, return_on = ${m.returnOn}::date, reachability = ${m.reachability},
        expires_at = COALESCE(${m.returnOn}::date, created_at::date + 60) + 30, updated_at = now()
      WHERE id = ${id}`;
  }
  if (patch.content) {
    await sql`UPDATE handovers SET content = ${JSON.stringify(patch.content)}::jsonb, updated_at = now() WHERE id = ${id}`;
  }
  if (patch.status) {
    await sql`
      UPDATE handovers SET status = ${patch.status},
        published_at = CASE WHEN ${patch.status} = 'published' THEN COALESCE(published_at, now()) ELSE published_at END,
        updated_at = now()
      WHERE id = ${id}`;
  }
}

export async function deleteHandover(id: string): Promise<void> {
  await db().sql`DELETE FROM handovers WHERE id = ${id} AND is_demo = false`;
}

interface QuestionRow {
  id: string;
  asker: string;
  question: string;
  answer: string;
  coverage: Coverage;
  refer_to: string;
  seen: boolean;
  created_at: string | Date;
}

const toQuestion = (r: QuestionRow): QuestionRecord => ({
  id: r.id,
  asker: r.asker,
  question: r.question,
  answer: r.answer,
  coverage: r.coverage,
  referTo: r.refer_to,
  seen: r.seen,
  createdAt: iso(r.created_at)!,
});

export async function addQuestion(
  handoverId: string,
  q: { asker: string; question: string; answer: string; coverage: Coverage; referTo: string },
): Promise<QuestionRecord> {
  const rows = await db().sql<QuestionRow>`
    INSERT INTO questions (handover_id, asker, question, answer, coverage, refer_to)
    VALUES (${handoverId}, ${q.asker}, ${q.question}, ${q.answer}, ${q.coverage}, ${q.referTo})
    RETURNING *`;
  return toQuestion(rows[0]);
}

/** For the demo, only the seeded questions are shown, so visitors' questions stay private. */
export async function listQuestions(handoverId: string, seedOnly: boolean, limit = 200): Promise<QuestionRecord[]> {
  const rows = await db().sql<QuestionRow>`
    SELECT * FROM questions
    WHERE handover_id = ${handoverId} AND (${seedOnly}::boolean = false OR is_seed)
    ORDER BY created_at DESC LIMIT ${limit}`;
  return rows.map(toQuestion);
}

export async function setQuestionSeen(handoverId: string, questionId: string, seen: boolean): Promise<boolean> {
  const rows = await db().sql<{ id: string }>`
    UPDATE questions SET seen = ${seen} WHERE id = ${questionId} AND handover_id = ${handoverId} RETURNING id`;
  return rows.length > 0;
}

export async function markAllSeen(handoverId: string): Promise<void> {
  await db().sql`UPDATE questions SET seen = true WHERE handover_id = ${handoverId} AND NOT seen`;
}

export async function getQuestion(handoverId: string, questionId: string): Promise<QuestionRecord | null> {
  const rows = await db().sql<QuestionRow>`
    SELECT * FROM questions WHERE id = ${questionId} AND handover_id = ${handoverId} LIMIT 1`;
  return rows[0] ? toQuestion(rows[0]) : null;
}

export async function saveCatchup(handoverId: string, digest: CatchupDigest): Promise<void> {
  await db().sql`UPDATE handovers SET last_catchup = ${JSON.stringify(digest)}::jsonb WHERE id = ${handoverId}`;
}

/** Daily housekeeping. Returns counts so the scheduled function can log them. */
export async function purgeExpired(): Promise<{ handovers: number; rateEvents: number; demoQuestions: number }> {
  const sql = db().sql;
  const h = await sql<{ id: string }>`DELETE FROM handovers WHERE is_demo = false AND expires_at IS NOT NULL AND expires_at < now() RETURNING id`;
  const r = await sql<{ id: string }>`DELETE FROM rate_events WHERE created_at < now() - interval '2 days' RETURNING id`;
  const d = await sql<{ id: string }>`
    DELETE FROM questions q USING handovers h
    WHERE q.handover_id = h.id AND h.is_demo AND NOT q.is_seed AND q.created_at < now() - interval '1 day'
    RETURNING q.id`;
  return { handovers: h.length, rateEvents: r.length, demoQuestions: d.length };
}

export { normalizeMeta };
