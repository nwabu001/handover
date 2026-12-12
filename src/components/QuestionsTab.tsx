import { useCallback, useEffect, useMemo, useState } from "react";
import type { CatchupDigest, HandoverContent, QuestionRecord } from "../../shared/schema.ts";
import { api, ApiRequestError } from "../lib/api.ts";
import { timeAgo } from "../lib/format.ts";
import { CoveragePill, Field, Notice } from "./Bits.tsx";
import { IconCheck, IconInbox, IconRefresh, IconSparkle } from "./Icons.tsx";
import { useToast } from "./Toast.tsx";

type Filter = "all" | "gaps" | "unread";

export function QuestionsTab({
  slug,
  editKey,
  readOnly,
  onContent,
  onUnseenChange,
}: {
  slug: string;
  editKey: string | null;
  readOnly: boolean;
  onContent: (c: HandoverContent) => void;
  onUnseenChange: (n: number) => void;
}) {
  const toast = useToast();
  const [questions, setQuestions] = useState<QuestionRecord[] | null>(null);
  const [digest, setDigest] = useState<CatchupDigest | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [digestBusy, setDigestBusy] = useState(false);
  const [teaching, setTeaching] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await api.questions(slug, editKey);
      setQuestions(r.questions);
      setDigest(r.catchup);
    } catch (err) {
      setError(err instanceof ApiRequestError ? err.message : "Couldn't load questions.");
    }
  }, [slug, editKey]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (questions) onUnseenChange(questions.filter((q) => !q.seen).length);
  }, [questions, onUnseenChange]);

  const shown = useMemo(() => {
    if (!questions) return [];
    if (filter === "gaps") return questions.filter((q) => q.coverage !== "covered");
    if (filter === "unread") return questions.filter((q) => !q.seen);
    return questions;
  }, [questions, filter]);

  async function writeDigest() {
    setDigestBusy(true);
    try {
      setDigest(await api.catchup(slug, editKey));
    } catch (err) {
      toast(err instanceof ApiRequestError ? err.message : "Couldn't write the catch-up.", "error");
    } finally {
      setDigestBusy(false);
    }
  }

  async function markSeen(id: string | "all") {
    if (!editKey) return;
    try {
      await api.markSeen(slug, editKey, id);
      setQuestions((qs) => qs?.map((q) => (id === "all" || q.id === id ? { ...q, seen: true } : q)) ?? null);
    } catch (err) {
      toast(err instanceof ApiRequestError ? err.message : "Couldn't update.", "error");
    }
  }

  async function teach(q: QuestionRecord) {
    if (!editKey || answer.trim().length < 2) return;
    try {
      const r = await api.teach(slug, editKey, q.id, answer.trim());
      onContent(r.content);
      setQuestions((qs) => qs?.map((x) => (x.id === q.id ? { ...x, seen: true } : x)) ?? null);
      setTeaching(null);
      setAnswer("");
      toast("Added to your FAQ. The assistant will use it from now on.");
    } catch (err) {
      toast(err instanceof ApiRequestError ? err.message : "Couldn't save the answer.", "error");
    }
  }

  if (error) {
    return <Notice tone="error" actions={<button className="btn btn-sm" onClick={() => void load()}>Try again</button>}>{error}</Notice>;
  }
  if (!questions) return <div className="skeleton" style={{ height: 240 }} aria-label="Loading questions" />;

  const gaps = questions.filter((q) => q.coverage !== "covered").length;
  const unread = questions.filter((q) => !q.seen).length;

  return (
    <div className="stack" style={{ ["--gap" as string]: "18px", maxWidth: 820 }}>
      <section className="card digest" aria-labelledby="digest-h">
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <span className="eyebrow"><IconInbox width={14} height={14} /> While you were away</span>
          {!readOnly && (
            <button className="btn btn-sm" onClick={writeDigest} disabled={digestBusy || questions.length === 0}>
              {digestBusy ? <span className="spinner" aria-hidden="true" /> : digest ? <IconRefresh width={15} height={15} /> : <IconSparkle width={15} height={15} />}
              {digest ? "Refresh catch-up" : "Write my catch-up"}
            </button>
          )}
        </div>
        {digest ? (
          <>
            <h3 id="digest-h">{digest.headline}</h3>
            {digest.bullets.length > 0 && <ul>{digest.bullets.map((b, i) => <li key={i}>{b}</li>)}</ul>}
            {digest.followUps.length > 0 && (
              <>
                <h4 style={{ marginTop: 14, fontSize: "0.9375rem" }}>Follow up</h4>
                <ul className="checklist">{digest.followUps.map((f, i) => <li key={i}>{f}</li>)}</ul>
              </>
            )}
            <p className="small muted" style={{ marginTop: 12 }}>
              Based on {digest.questionCount} question{digest.questionCount === 1 ? "" : "s"} · {timeAgo(digest.generatedAt)}
            </p>
          </>
        ) : (
          <>
            <h3 id="digest-h">{questions.length === 0 ? "No questions yet" : `${questions.length} question${questions.length === 1 ? "" : "s"} so far`}</h3>
            <p className="muted">
              {questions.length === 0
                ? "When colleagues ask your handover something, it shows up here. On your first day back, get a short summary of what people needed."
                : "Get a short summary of what people asked and what to follow up on."}
            </p>
          </>
        )}
      </section>

      {questions.length > 0 && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <div role="tablist" aria-label="Filter questions" className="toc" style={{ marginTop: 0 }}>
              {([["all", `All ${questions.length}`], ["gaps", `Not covered ${gaps}`], ["unread", `Unread ${unread}`]] as const).map(([k, label]) => (
                <button key={k} role="tab" aria-selected={filter === k} className="btn btn-sm" style={filter === k ? { borderColor: "var(--brand)", color: "var(--brand)" } : undefined} onClick={() => setFilter(k)}>
                  {label}
                </button>
              ))}
            </div>
            {!readOnly && unread > 0 && (
              <button className="btn btn-sm btn-ghost" onClick={() => void markSeen("all")}><IconCheck width={15} height={15} /> Mark all as read</button>
            )}
          </div>

          {shown.length === 0 && <div className="empty-hint">Nothing here.</div>}
          {shown.map((q) => (
            <article key={q.id} className={`card question-card ${q.seen ? "" : "unseen"}`}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <span className="small muted">{q.asker || "Someone"} · {timeAgo(q.createdAt)}</span>
                <CoveragePill coverage={q.coverage} />
              </div>
              <p className="q" style={{ marginTop: 8 }}>{q.question}</p>
              <p className="a">{q.answer}</p>
              {q.referTo && <p className="small muted" style={{ marginTop: 6 }}>Pointed to {q.referTo}</p>}
              {!readOnly && (
                <div className="form-actions" style={{ marginTop: 12 }}>
                  {q.coverage !== "covered" && teaching !== q.id && (
                    <button className="btn btn-sm" onClick={() => { setTeaching(q.id); setAnswer(""); }}>
                      Add the answer to my handover
                    </button>
                  )}
                  {!q.seen && <button className="btn btn-sm btn-ghost" onClick={() => void markSeen(q.id)}>Mark as read</button>}
                </div>
              )}
              {teaching === q.id && (
                <div className="stack" style={{ marginTop: 12 }}>
                  <Field label="Your answer" hint="Saved to your FAQ, so the next person gets it right.">
                    {(p) => <textarea {...p} className="textarea" rows={3} maxLength={1200} value={answer} onChange={(e) => setAnswer(e.target.value)} autoFocus />}
                  </Field>
                  <div className="form-actions">
                    <button className="btn btn-sm btn-primary" onClick={() => void teach(q)} disabled={answer.trim().length < 2}>Save to FAQ</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => setTeaching(null)}>Cancel</button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </>
      )}
    </div>
  );
}
