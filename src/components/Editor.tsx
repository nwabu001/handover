import { useMemo, useState } from "react";
import {
  LIMITS,
  PRIORITY_LABEL,
  RISK_LABEL,
  STATUS_LABEL,
  makeId,
  type Contact,
  type Decision,
  type FaqItem,
  type HandoverContent,
  type HandoverMeta,
  type OpenItem,
  type Resource,
  type Risk,
  type Workstream,
} from "../../shared/schema.ts";
import { Field, Notice } from "./Bits.tsx";
import { ListEditor, type FieldDef } from "./ListEditor.tsx";
import { Modal } from "./Modal.tsx";
import { IconSparkle } from "./Icons.tsx";
import { api, ApiRequestError } from "../lib/api.ts";

const opts = <K extends string>(labels: Record<K, string>) =>
  (Object.keys(labels) as K[]).map((value) => ({ value, label: labels[value] }));

const WS_FIELDS: FieldDef<Workstream>[] = [
  { key: "name", label: "Name", kind: "text", max: 160 },
  { key: "status", label: "Status", kind: "select", options: opts(STATUS_LABEL) },
  { key: "cover", label: "Covered by", kind: "text", max: 160, list: "people", placeholder: "Who to ask while you're away" },
  { key: "summary", label: "Where it stands", kind: "textarea", wide: true, max: 1500 },
  { key: "nextSteps", label: "Next steps", kind: "lines", wide: true },
  { key: "links", label: "Links", kind: "links", wide: true },
];

const ITEM_FIELDS: FieldDef<OpenItem>[] = [
  { key: "title", label: "Task", kind: "text", max: 160, wide: true },
  { key: "owner", label: "Owner", kind: "text", max: 160, list: "people" },
  { key: "due", label: "Due", kind: "text", max: 60, placeholder: "Dec 23, Fridays…" },
  { key: "priority", label: "Priority", kind: "select", options: opts(PRIORITY_LABEL) },
  { key: "detail", label: "Details", kind: "textarea", wide: true, max: 600 },
];

const DECISION_FIELDS: FieldDef<Decision>[] = [
  { key: "topic", label: "Decision", kind: "text", max: 160, wide: true, placeholder: "Ramp to 50% on Jan 6?" },
  { key: "decider", label: "Who decides", kind: "text", max: 160, list: "people" },
  { key: "deadline", label: "By when", kind: "text", max: 60 },
  { key: "context", label: "What it depends on", kind: "textarea", wide: true, max: 600 },
  { key: "recommendation", label: "Your recommendation", kind: "textarea", wide: true, max: 600 },
];

const CONTACT_FIELDS: FieldDef<Contact>[] = [
  { key: "name", label: "Name", kind: "text", max: 160 },
  { key: "role", label: "Role", kind: "text", max: 160 },
  { key: "askAbout", label: "Ask them about", kind: "textarea", wide: true, max: 600 },
  { key: "reach", label: "How to reach them", kind: "text", wide: true, max: 160, placeholder: "Slack @name, #channel, email", hint: "Work channels only. Please don't add personal phone numbers." },
];

const RISK_FIELDS: FieldDef<Risk>[] = [
  { key: "risk", label: "What could go wrong", kind: "textarea", max: 600 },
  { key: "mitigation", label: "What to do", kind: "textarea", max: 600 },
  { key: "level", label: "Level", kind: "select", options: opts(RISK_LABEL) },
];

const RESOURCE_FIELDS: FieldDef<Resource>[] = [
  { key: "label", label: "Name", kind: "text", max: 160 },
  { key: "url", label: "Link", kind: "text", max: 500, placeholder: "https://" },
  { key: "note", label: "What it's for", kind: "text", wide: true, max: 600 },
];

const FAQ_FIELDS: FieldDef<FaqItem>[] = [
  { key: "q", label: "Question", kind: "text", wide: true, max: 500 },
  { key: "a", label: "Answer", kind: "textarea", wide: true, max: 1200 },
];

export const SECTIONS = [
  ["overview", "Overview"],
  ["workstreams", "Workstreams"],
  ["open-items", "Open items"],
  ["decisions", "Decisions"],
  ["people", "Who to ask"],
  ["risks", "Risks"],
  ["resources", "Links"],
  ["faq", "FAQ"],
] as const;

export function Editor({
  meta,
  content,
  onMeta,
  onContent,
  readOnly,
  version,
  onReplaceContent,
}: {
  meta: HandoverMeta;
  content: HandoverContent;
  onMeta: (m: HandoverMeta) => void;
  onContent: (c: HandoverContent) => void;
  onReplaceContent: (c: HandoverContent) => void;
  readOnly?: boolean;
  version: number;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const setM = (k: keyof HandoverMeta) => (e: { target: { value: string } }) => onMeta({ ...meta, [k]: e.target.value || (k === "awayFrom" || k === "returnOn" ? null : "") });
  const setC = <K extends keyof HandoverContent>(k: K) => (v: HandoverContent[K]) => onContent({ ...content, [k]: v });

  const people = useMemo(() => {
    const s = new Set<string>();
    content.contacts.forEach((c) => c.name && s.add(c.name));
    content.workstreams.forEach((w) => w.cover && s.add(w.cover));
    return [...s];
  }, [content]);

  const counts: Record<string, number> = {
    workstreams: content.workstreams.length,
    "open-items": content.openItems.length,
    decisions: content.decisions.length,
    people: content.contacts.length,
    risks: content.risks.length,
    resources: content.resources.length,
    faq: content.faq.length,
  };

  const section = (id: string, title: string, desc: string, body: React.ReactNode, extra?: React.ReactNode) => (
    <section id={`e-${id}`} className="card card-pad esection" aria-labelledby={`e-${id}-h`}>
      <div className="card-head">
        <div>
          <h2 id={`e-${id}-h`}>{title}</h2>
          <p>{desc}</p>
        </div>
        {extra}
      </div>
      {body}
    </section>
  );

  return (
    <div className="editor-layout">
      <nav className="editor-nav" aria-label="Editor sections">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#e-${id}`}>
            <span>{label}</span>
            {counts[id] !== undefined && <span className="n">{counts[id]}</span>}
          </a>
        ))}
        {!readOnly && (
          <button type="button" className="btn btn-sm" style={{ marginTop: 14 }} onClick={() => setMoreOpen(true)}>
            <IconSparkle width={15} height={15} /> Add more notes
          </button>
        )}
      </nav>

      <fieldset disabled={readOnly} aria-label="Handover editor">
        <datalist id="people">{people.map((p) => <option key={p} value={p} />)}</datalist>

        {section(
          "overview",
          "Overview",
          "The first thing colleagues read.",
          <div className="stack" style={{ ["--gap" as string]: "14px" }}>
            <Field label="Page title">
              {(p) => <input {...p} className="input" maxLength={120} value={meta.title} onChange={setM("title")} />}
            </Field>
            <div className="grid-3">
              <Field label="Your name">{(p) => <input {...p} className="input" maxLength={80} value={meta.ownerName} onChange={setM("ownerName")} />}</Field>
              <Field label="Role">{(p) => <input {...p} className="input" maxLength={100} value={meta.ownerRole} onChange={setM("ownerRole")} />}</Field>
              <Field label="Team">{(p) => <input {...p} className="input" maxLength={100} value={meta.team} onChange={setM("team")} />}</Field>
            </div>
            <div className="grid-2">
              <Field label="Away from">{(p) => <input {...p} type="date" className="input" value={meta.awayFrom ?? ""} onChange={setM("awayFrom")} />}</Field>
              <Field label="Back on">{(p) => <input {...p} type="date" className="input" value={meta.returnOn ?? ""} min={meta.awayFrom ?? undefined} onChange={setM("returnOn")} />}</Field>
            </div>
            <Field label="Can people reach you?">
              {(p) => <textarea {...p} className="textarea" rows={2} maxLength={300} value={meta.reachability} onChange={setM("reachability")} />}
            </Field>
            <Field label="Summary" hint="Two to four sentences: the state of things and who covers what.">
              {(p) => <textarea {...p} className="textarea" rows={4} maxLength={LIMITS.longText} value={content.summary} onChange={(e) => onContent({ ...content, summary: e.target.value })} />}
            </Field>
          </div>,
        )}

        {section("workstreams", "Workstreams", "Each project or area, where it stands and who covers it.",
          <ListEditor version={version} items={content.workstreams} onChange={setC("workstreams")} fields={WS_FIELDS} addLabel="Add workstream"
            itemLabel={(w, i) => w.name || `Workstream ${i + 1}`} emptyText="No workstreams yet."
            make={() => ({ id: makeId("ws"), name: "", status: "on_track" as const, summary: "", cover: "", nextSteps: [], links: [] })} />)}

        {section("open-items", "Open items", "Concrete tasks someone needs to do.",
          <ListEditor version={version} items={content.openItems} onChange={setC("openItems")} fields={ITEM_FIELDS} addLabel="Add open item"
            itemLabel={(o, i) => o.title || `Item ${i + 1}`} emptyText="No open items."
            make={() => ({ id: makeId("oi"), title: "", detail: "", owner: "", due: "", priority: "normal" as const })} />)}

        {section("decisions", "Decisions", "Calls that may come up while you're gone, and what you'd do.",
          <ListEditor version={version} items={content.decisions} onChange={setC("decisions")} fields={DECISION_FIELDS} addLabel="Add decision"
            itemLabel={(d, i) => d.topic || `Decision ${i + 1}`} emptyText="No pending decisions."
            make={() => ({ id: makeId("dc"), topic: "", context: "", decider: "", deadline: "", recommendation: "" })} />)}

        {section("people", "Who to ask", "The people covering for you. The assistant only refers colleagues to people listed on this page.",
          <ListEditor version={version} items={content.contacts} onChange={setC("contacts")} fields={CONTACT_FIELDS} addLabel="Add person"
            itemLabel={(c, i) => c.name || `Person ${i + 1}`} emptyText="Nobody listed yet. Add who covers your work."
            make={() => ({ id: makeId("ct"), name: "", role: "", askAbout: "", reach: "" })} />)}

        {section("risks", "Risks", "What could go wrong and what to do about it.",
          <ListEditor version={version} items={content.risks} onChange={setC("risks")} fields={RISK_FIELDS} addLabel="Add risk"
            itemLabel={(_r, i) => `Risk ${i + 1}`} emptyText="No risks listed."
            make={() => ({ id: makeId("rk"), risk: "", mitigation: "", level: "medium" as const })} />)}

        {section("resources", "Links", "Boards, docs and dashboards people will need.",
          <ListEditor version={version} items={content.resources} onChange={setC("resources")} fields={RESOURCE_FIELDS} addLabel="Add link"
            itemLabel={(r, i) => r.label || `Link ${i + 1}`} emptyText="No links yet."
            make={() => ({ id: makeId("rs"), label: "", url: "", note: "" })} />)}

        {section("faq", "FAQ", "Answers you add here are used by the assistant too.",
          <ListEditor version={version} items={content.faq} onChange={setC("faq")} fields={FAQ_FIELDS} addLabel="Add question"
            itemLabel={(f, i) => f.q || `Question ${i + 1}`} emptyText="No questions yet. Answers to colleagues' questions can be added from the Questions tab."
            make={() => ({ id: makeId("fq"), q: "", a: "" })} />)}
      </fieldset>

      {!readOnly && (
        <MoreNotes
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          meta={meta}
          content={content}
          onApply={(c) => {
            onReplaceContent(c);
            setMoreOpen(false);
          }}
        />
      )}
    </div>
  );
}

function MoreNotes({
  open,
  onClose,
  meta,
  content,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  meta: HandoverMeta;
  content: HandoverContent;
  onApply: (c: HandoverContent) => void;
}) {
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<HandoverContent | null>(null);

  function close() {
    if (busy) return;
    setResult(null);
    setError("");
    onClose();
  }

  async function run() {
    setBusy(true);
    setError("");
    try {
      const r = await api.structure(meta, notes, content);
      setResult(r.content);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const diff = (a: number, b: number) => (b > a ? ` (+${b - a})` : b < a ? ` (${b - a})` : "");

  return (
    <Modal
      open={open}
      onClose={close}
      labelledBy="more-h"
      actions={
        result ? (
          <>
            <button type="button" className="btn" onClick={() => setResult(null)}>Back</button>
            <button type="button" className="btn btn-primary" onClick={() => { onApply(result); setNotes(""); setResult(null); }}>Apply changes</button>
          </>
        ) : (
          <>
            <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={run} disabled={busy || notes.trim().length < LIMITS.notesMin}>
              {busy ? <><span className="spinner" aria-hidden="true" /> Updating…</> : <><IconSparkle /> Update handover</>}
            </button>
          </>
        )
      }
    >
      <h2 id="more-h">Add more notes</h2>
      {result ? (
        <div className="stack">
          <p className="muted">Here's what the updated handover contains. Applying replaces the current content, and you can still edit it after.</p>
          <ul>
            <li>{result.workstreams.length} workstreams{diff(content.workstreams.length, result.workstreams.length)}</li>
            <li>{result.openItems.length} open items{diff(content.openItems.length, result.openItems.length)}</li>
            <li>{result.decisions.length} decisions{diff(content.decisions.length, result.decisions.length)}</li>
            <li>{result.contacts.length} people{diff(content.contacts.length, result.contacts.length)}</li>
            <li>{result.risks.length} risks, {result.resources.length} links, {result.faq.length} FAQ</li>
          </ul>
        </div>
      ) : (
        <div className="stack">
          <p className="muted">Paste anything new or changed. Claude merges it into your handover and keeps what's still true.</p>
          {error && <Notice tone="error">{error}</Notice>}
          <Field label="New notes" hint={`${notes.trim().length.toLocaleString("en-US")} / ${LIMITS.notesMax.toLocaleString("en-US")} characters`}>
            {(p) => <textarea {...p} className="textarea notes" style={{ minHeight: 200 }} maxLength={LIMITS.notesMax} value={notes} onChange={(e) => setNotes(e.target.value)} disabled={busy} />}
          </Field>
        </div>
      )}
    </Modal>
  );
}
