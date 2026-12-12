/**
 * Shared types, limits and normalisers for Handover.
 * Used by both the browser app and the Netlify Functions, so everything here
 * must stay free of Node- or DOM-only APIs.
 */

export const LIMITS = {
  notesMax: 15_000,
  notesMin: 40,
  questionMax: 500,
  askerMax: 60,
  shortText: 160,
  mediumText: 600,
  longText: 1_500,
  listMax: 25,
  stepsMax: 10,
  linksPerItemMax: 6,
  urlMax: 500,
  faqAnswerMax: 1_200,
} as const;

export const WORK_STATUSES = ["on_track", "at_risk", "blocked", "waiting", "done"] as const;
export type WorkStatus = (typeof WORK_STATUSES)[number];

export const PRIORITIES = ["high", "normal", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];

export const RISK_LEVELS = ["high", "medium", "low"] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

export const COVERAGE = ["covered", "partial", "not_covered"] as const;
export type Coverage = (typeof COVERAGE)[number];

export interface Link {
  label: string;
  url: string;
}

export interface Workstream {
  id: string;
  name: string;
  status: WorkStatus;
  summary: string;
  cover: string;
  nextSteps: string[];
  links: Link[];
}

export interface OpenItem {
  id: string;
  title: string;
  detail: string;
  owner: string;
  due: string;
  priority: Priority;
}

export interface Decision {
  id: string;
  topic: string;
  context: string;
  decider: string;
  deadline: string;
  recommendation: string;
}

export interface Contact {
  id: string;
  name: string;
  role: string;
  askAbout: string;
  reach: string;
}

export interface Risk {
  id: string;
  risk: string;
  mitigation: string;
  level: RiskLevel;
}

export interface Resource {
  id: string;
  label: string;
  url: string;
  note: string;
}

export interface FaqItem {
  id: string;
  q: string;
  a: string;
}

export interface HandoverContent {
  summary: string;
  workstreams: Workstream[];
  openItems: OpenItem[];
  decisions: Decision[];
  contacts: Contact[];
  risks: Risk[];
  resources: Resource[];
  faq: FaqItem[];
}

export interface HandoverMeta {
  title: string;
  ownerName: string;
  ownerRole: string;
  team: string;
  awayFrom: string | null; // YYYY-MM-DD
  returnOn: string | null; // YYYY-MM-DD
  reachability: string;
}

export type HandoverStatus = "draft" | "published";

export interface PublicHandover {
  slug: string;
  meta: HandoverMeta;
  content: HandoverContent;
  status: HandoverStatus;
  isDemo: boolean;
  updatedAt: string;
  publishedAt: string | null;
}

export interface OwnerHandover extends PublicHandover {
  createdAt: string;
  expiresAt: string | null;
  unseenQuestions: number;
}

export interface QuestionRecord {
  id: string;
  asker: string;
  question: string;
  answer: string;
  coverage: Coverage;
  referTo: string;
  seen: boolean;
  createdAt: string;
}

export interface AskResult {
  id: string;
  answer: string;
  coverage: Coverage;
  referTo: string;
}

export interface CatchupDigest {
  headline: string;
  bullets: string[];
  followUps: string[];
  generatedAt: string;
  questionCount: number;
}

/* ------------------------------------------------------------------ */
/* Primitive cleaners                                                   */
/* ------------------------------------------------------------------ */

const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

export function cleanText(value: unknown, max: number): string {
  if (typeof value !== "string") {
    if (typeof value === "number" && Number.isFinite(value)) value = String(value);
    else return "";
  }
  const text = (value as string).replace(CONTROL_CHARS, "").replace(/\r\n?/g, "\n").trim();
  if (text.length <= max) return text;
  return text.slice(0, max - 1).trimEnd() + "…";
}

export function cleanLine(value: unknown, max: number): string {
  return cleanText(value, max).replace(/\s*\n\s*/g, " ");
}

export function cleanUrl(value: unknown): string {
  if (typeof value !== "string") return "";
  let raw = value.trim();
  if (!raw || raw.length > LIMITS.urlMax) return "";
  if (/^www\./i.test(raw)) raw = `https://${raw}`;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return "";
    if (url.username || url.password) return "";
    return url.toString();
  } catch {
    return "";
  }
}

export function cleanDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (
    date.getUTCFullYear() !== Number(y) ||
    date.getUTCMonth() !== Number(m) - 1 ||
    date.getUTCDate() !== Number(d)
  ) {
    return null;
  }
  if (Number(y) < 2000 || Number(y) > 2100) return null;
  return `${y}-${m}-${d}`;
}

function pickEnum<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  if (typeof value !== "string") return fallback;
  const v = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

function asArray(value: unknown, max: number): unknown[] {
  return Array.isArray(value) ? value.slice(0, max) : [];
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

let idCounter = 0;
export function makeId(prefix: string): string {
  idCounter = (idCounter + 1) % 1_000_000;
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${rand}${idCounter.toString(36)}`;
}

function cleanId(value: unknown, prefix: string, seen: Set<string>): string {
  let id = typeof value === "string" && /^[a-z0-9_-]{1,40}$/i.test(value) ? value : "";
  if (!id || seen.has(id)) id = makeId(prefix);
  while (seen.has(id)) id = makeId(prefix);
  seen.add(id);
  return id;
}

function cleanLinks(value: unknown): Link[] {
  const out: Link[] = [];
  for (const raw of asArray(value, LIMITS.linksPerItemMax)) {
    const r = asRecord(raw);
    const url = cleanUrl(r.url);
    if (!url) continue;
    out.push({ label: cleanLine(r.label, LIMITS.shortText) || hostLabel(url), url });
  }
  return out;
}

export function hostLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/* ------------------------------------------------------------------ */
/* Content normaliser                                                   */
/* ------------------------------------------------------------------ */

export function emptyContent(): HandoverContent {
  return {
    summary: "",
    workstreams: [],
    openItems: [],
    decisions: [],
    contacts: [],
    risks: [],
    resources: [],
    faq: [],
  };
}

/**
 * Turns anything (model output, a client PATCH body, a DB row) into a valid
 * HandoverContent. Unknown keys are dropped, strings are trimmed and capped,
 * enums fall back to safe defaults and only http(s) links survive.
 */
export function normalizeContent(input: unknown): HandoverContent {
  const src = asRecord(input);
  const seen = new Set<string>();

  const workstreams: Workstream[] = asArray(src.workstreams, LIMITS.listMax)
    .map((raw) => {
      const r = asRecord(raw);
      return {
        id: cleanId(r.id, "ws", seen),
        name: cleanLine(r.name, LIMITS.shortText),
        status: pickEnum(r.status, WORK_STATUSES, "on_track"),
        summary: cleanText(r.summary, LIMITS.longText),
        cover: cleanLine(r.cover, LIMITS.shortText),
        nextSteps: asArray(r.nextSteps, LIMITS.stepsMax)
          .map((s) => cleanLine(s, LIMITS.mediumText))
          .filter(Boolean),
        links: cleanLinks(r.links),
      };
    })
    .filter((w) => w.name || w.summary);

  const openItems: OpenItem[] = asArray(src.openItems, LIMITS.listMax)
    .map((raw) => {
      const r = asRecord(raw);
      return {
        id: cleanId(r.id, "oi", seen),
        title: cleanLine(r.title, LIMITS.shortText),
        detail: cleanText(r.detail, LIMITS.mediumText),
        owner: cleanLine(r.owner, LIMITS.shortText),
        due: cleanLine(r.due, 60),
        priority: pickEnum(r.priority, PRIORITIES, "normal"),
      };
    })
    .filter((o) => o.title || o.detail);

  const decisions: Decision[] = asArray(src.decisions, LIMITS.listMax)
    .map((raw) => {
      const r = asRecord(raw);
      return {
        id: cleanId(r.id, "dc", seen),
        topic: cleanLine(r.topic, LIMITS.shortText),
        context: cleanText(r.context, LIMITS.mediumText),
        decider: cleanLine(r.decider, LIMITS.shortText),
        deadline: cleanLine(r.deadline, 60),
        recommendation: cleanText(r.recommendation, LIMITS.mediumText),
      };
    })
    .filter((d) => d.topic || d.context);

  const contacts: Contact[] = asArray(src.contacts, LIMITS.listMax)
    .map((raw) => {
      const r = asRecord(raw);
      return {
        id: cleanId(r.id, "ct", seen),
        name: cleanLine(r.name, LIMITS.shortText),
        role: cleanLine(r.role, LIMITS.shortText),
        askAbout: cleanText(r.askAbout, LIMITS.mediumText),
        reach: cleanLine(r.reach, LIMITS.shortText),
      };
    })
    .filter((c) => c.name);

  const risks: Risk[] = asArray(src.risks, LIMITS.listMax)
    .map((raw) => {
      const r = asRecord(raw);
      return {
        id: cleanId(r.id, "rk", seen),
        risk: cleanText(r.risk, LIMITS.mediumText),
        mitigation: cleanText(r.mitigation, LIMITS.mediumText),
        level: pickEnum(r.level, RISK_LEVELS, "medium"),
      };
    })
    .filter((r) => r.risk);

  const resources: Resource[] = asArray(src.resources, LIMITS.listMax)
    .map((raw) => {
      const r = asRecord(raw);
      const url = cleanUrl(r.url);
      return {
        id: cleanId(r.id, "rs", seen),
        label: cleanLine(r.label, LIMITS.shortText) || (url ? hostLabel(url) : ""),
        url,
        note: cleanLine(r.note, LIMITS.mediumText),
      };
    })
    .filter((r) => r.url);

  const faq: FaqItem[] = asArray(src.faq, LIMITS.listMax)
    .map((raw) => {
      const r = asRecord(raw);
      return {
        id: cleanId(r.id, "fq", seen),
        q: cleanLine(r.q, LIMITS.questionMax),
        a: cleanText(r.a, LIMITS.faqAnswerMax),
      };
    })
    .filter((f) => f.q && f.a);

  return {
    summary: cleanText(src.summary, LIMITS.longText),
    workstreams,
    openItems,
    decisions,
    contacts,
    risks,
    resources,
    faq,
  };
}

export function normalizeMeta(input: unknown, fallback?: Partial<HandoverMeta>): HandoverMeta {
  const r = asRecord(input);
  const pick = (key: keyof HandoverMeta) => (key in r ? r[key] : fallback?.[key]);
  const ownerName = cleanLine(pick("ownerName"), 80);
  const awayFrom = cleanDate(pick("awayFrom"));
  let returnOn = cleanDate(pick("returnOn"));
  if (awayFrom && returnOn && returnOn < awayFrom) returnOn = null;
  return {
    title: cleanLine(pick("title"), 120) || (ownerName ? `${ownerName}'s handover` : "Handover"),
    ownerName,
    ownerRole: cleanLine(pick("ownerRole"), 100),
    team: cleanLine(pick("team"), 100),
    awayFrom,
    returnOn,
    reachability: cleanText(pick("reachability"), 300),
  };
}

export interface ValidationResult {
  ok: boolean;
  errors: Record<string, string>;
}

export function validateMetaForCreate(meta: HandoverMeta): ValidationResult {
  const errors: Record<string, string> = {};
  if (!meta.ownerName) errors.ownerName = "Add your name so colleagues know whose work this is.";
  if (!meta.returnOn) errors.returnOn = "Add the day you're back.";
  return { ok: Object.keys(errors).length === 0, errors };
}

export function validateNotes(notes: unknown): { ok: true; notes: string } | { ok: false; error: string } {
  if (typeof notes !== "string") return { ok: false, error: "Paste your notes first." };
  const text = notes.replace(CONTROL_CHARS, "").trim();
  if (text.length < LIMITS.notesMin) {
    return { ok: false, error: `Add a little more detail (at least ${LIMITS.notesMin} characters).` };
  }
  if (text.length > LIMITS.notesMax) {
    return {
      ok: false,
      error: `That's ${text.length.toLocaleString("en-US")} characters. The limit is ${LIMITS.notesMax.toLocaleString("en-US")}, so trim older or finished work.`,
    };
  }
  return { ok: true, notes: text };
}

/** Counts the items a handover holds, for the editor's progress bar and stats. */
export function contentStats(c: HandoverContent) {
  return {
    workstreams: c.workstreams.length,
    openItems: c.openItems.length,
    highPriority: c.openItems.filter((o) => o.priority === "high").length,
    decisions: c.decisions.length,
    contacts: c.contacts.length,
    risks: c.risks.length,
    blocked: c.workstreams.filter((w) => w.status === "blocked" || w.status === "at_risk").length,
  };
}

export const STATUS_LABEL: Record<WorkStatus, string> = {
  on_track: "On track",
  at_risk: "At risk",
  blocked: "Blocked",
  waiting: "Waiting",
  done: "Done",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  high: "High",
  normal: "Normal",
  low: "Low",
};

export const RISK_LABEL: Record<RiskLevel, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};
