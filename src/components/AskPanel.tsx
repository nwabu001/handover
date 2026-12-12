import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { Coverage, HandoverContent } from "../../shared/schema.ts";
import { LIMITS } from "../../shared/schema.ts";
import { api, ApiRequestError } from "../lib/api.ts";
import { loadAskerName, saveAskerName } from "../lib/storage.ts";
import { firstName } from "../lib/format.ts";
import { CoveragePill } from "./Bits.tsx";
import { IconChat, IconClose, IconSend, IconSparkle } from "./Icons.tsx";

interface Msg {
  id: string;
  q: string;
  a?: string;
  coverage?: Coverage;
  referTo?: string;
  error?: string;
}

function suggestionsFor(content: HandoverContent): string[] {
  const out: string[] = [];
  const blocked = content.workstreams.find((w) => w.status === "blocked" || w.status === "at_risk");
  if (blocked) out.push(`What's happening with ${blocked.name}?`);
  const decision = content.decisions[0];
  if (decision) out.push(decision.topic.endsWith("?") ? decision.topic : `Who decides on ${decision.topic.toLowerCase()}?`);
  const ws = content.workstreams.find((w) => w !== blocked);
  if (ws) out.push(`Who's covering ${ws.name}?`);
  out.push("What's urgent this week?");
  return Array.from(new Set(out)).slice(0, 4);
}

export function AskPanel({
  slug,
  ownerName,
  content,
  previewKey,
}: {
  slug: string;
  ownerName: string;
  content: HandoverContent;
  previewKey?: string | null;
}) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [question, setQuestion] = useState("");
  const [asker, setAsker] = useState(loadAskerName);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const logRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const suggestions = useMemo(() => suggestionsFor(content), [content]);
  const owner = firstName(ownerName);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => inputRef.current?.focus(), 250);
    const onKey = (e: globalThis.KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function send(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    if (q.length > LIMITS.questionMax) return;
    const id = `${Date.now()}`;
    const history = messages.filter((m) => m.a).slice(-3).map((m) => ({ q: m.q, a: m.a! }));
    setMessages((m) => [...m, { id, q }]);
    setQuestion("");
    setBusy(true);
    saveAskerName(asker.trim());
    try {
      const r = await api.ask(slug, q, asker.trim(), history, previewKey);
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, a: r.answer, coverage: r.coverage, referTo: r.referTo } : x)));
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : "Something went wrong. Please try again.";
      setMessages((m) => m.map((x) => (x.id === id ? { ...x, error: message } : x)));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void send(question);
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send(question);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-primary btn-lg ask-fab no-print" onClick={() => setOpen(true)} aria-controls="ask-panel" aria-expanded={open}>
        <IconChat /> Ask about this handover
      </button>
      {open && <div className="ask-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside id="ask-panel" className={`card ask-panel ${open ? "open" : ""}`} aria-labelledby="ask-h">
        <div className="ask-head">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
            <h2 id="ask-h"><IconSparkle /> Ask {owner}'s handover</h2>
            <button type="button" className="btn btn-ghost btn-icon ask-close" onClick={() => setOpen(false)} aria-label="Close questions">
              <IconClose />
            </button>
          </div>
          <p>
            Answers come only from this page. If it isn't covered, you'll be told who to ask.
            {previewKey ? " Your own test questions aren't logged." : ` ${owner} sees questions when they're back.`}
          </p>
        </div>

        <div className="ask-log" ref={logRef} aria-live="polite" aria-busy={busy}>
          {messages.length === 0 ? (
            <div className="suggestions">
              <span className="small muted">Try asking</span>
              {suggestions.map((s) => (
                <button key={s} type="button" className="suggestion" onClick={() => void send(s)} disabled={busy}>
                  {s}
                </button>
              ))}
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id}>
                <div className="msg"><div className="bubble q">{m.q}</div></div>
                <div className="msg" style={{ marginTop: 8 }}>
                  {m.a ? (
                    <>
                      <div className="bubble a">{m.a}</div>
                      <div className="msg-meta">
                        {m.coverage && <CoveragePill coverage={m.coverage} />}
                        {m.referTo && m.coverage !== "covered" && <span>Best person to ask: <b>{m.referTo}</b></span>}
                      </div>
                    </>
                  ) : m.error ? (
                    <div className="bubble a" style={{ borderColor: "var(--bad)" }}>
                      {m.error}{" "}
                      <button type="button" className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => {
                        setMessages((all) => all.filter((x) => x.id !== m.id));
                        void send(m.q);
                      }}>
                        Try again
                      </button>
                    </div>
                  ) : (
                    <div className="bubble a" style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                      <span className="spinner" aria-hidden="true" /> Checking the handover…
                    </div>
                  )}
                </div>
                <div style={{ height: 14 }} />
              </div>
            ))
          )}
        </div>

        <form className="ask-form" onSubmit={onSubmit}>
          <div className="ask-row">
            <label htmlFor="ask-input" className="sr-only">Your question</label>
            <textarea
              id="ask-input"
              ref={inputRef}
              className="textarea"
              rows={1}
              placeholder="Ask a question…"
              value={question}
              maxLength={LIMITS.questionMax}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={onKeyDown}
            />
            <button type="submit" className="btn btn-primary btn-icon" style={{ minHeight: 44, width: 44 }} disabled={busy || question.trim().length < 3} aria-label="Send question">
              <IconSend />
            </button>
          </div>
          {!previewKey && (
            <div className="ask-name">
              <label htmlFor="ask-name">Your name (optional)</label>
              <input id="ask-name" value={asker} onChange={(e) => setAsker(e.target.value)} maxLength={LIMITS.askerMax} placeholder={`so ${owner} knows who asked`} autoComplete="name" />
            </div>
          )}
        </form>
      </aside>
    </>
  );
}
