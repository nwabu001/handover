import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Footer, Header, useTitle } from "../components/Layout.tsx";
import { Field, Notice } from "../components/Bits.tsx";
import { IconArrowRight, IconCheck, IconShield, IconSparkle } from "../components/Icons.tsx";
import { useToast } from "../components/Toast.tsx";
import { api, ApiRequestError } from "../lib/api.ts";
import { clearNewDraft, loadNewDraft, rememberHandover, saveNewDraft } from "../lib/storage.ts";
import { LIMITS, normalizeMeta, validateMetaForCreate, type HandoverMeta } from "../../shared/schema.ts";
import { SAMPLE_NOTES } from "../../shared/demo.ts";
import { scrubSecrets } from "../../shared/scrub.ts";

interface DraftForm {
  ownerName: string;
  ownerRole: string;
  team: string;
  awayFrom: string;
  returnOn: string;
  reachability: string;
  notes: string;
}

const EMPTY: DraftForm = { ownerName: "", ownerRole: "", team: "", awayFrom: "", returnOn: "", reachability: "", notes: "" };

const STEPS = ["Reading your notes", "Finding workstreams and owners", "Pulling out open items and decisions", "Writing the summary", "Saving your draft"];

function Progress({ step }: { step: number }) {
  return (
    <div className="card card-pad progress-panel" aria-live="polite">
      <h2 style={{ fontSize: "1.25rem", display: "flex", alignItems: "center", gap: 10 }}>
        <IconSparkle /> Building your handover
      </h2>
      <p className="muted small" style={{ marginTop: 6 }}>This usually takes 10 to 20 seconds. Keep this tab open.</p>
      <div className="bar" aria-hidden="true">
        <span style={{ width: `${Math.min(96, ((step + 1) / STEPS.length) * 100)}%` }} />
      </div>
      <ol className="progress-list">
        {STEPS.map((s, i) => (
          <li key={s} className={i < step ? "done" : i === step ? "active" : ""}>
            <span className="pdot">{i < step && <IconCheck width={13} height={13} />}</span>
            {s}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Create() {
  useTitle("Create a handover");
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState<DraftForm>(() => ({ ...EMPTY, ...(loadNewDraft<DraftForm>() ?? {}) }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"ai" | "blank" | null>(null);
  const [step, setStep] = useState(0);
  const [failure, setFailure] = useState<ApiRequestError | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Keep a local copy so nothing is lost if the tab closes or the AI fails.
  useEffect(() => {
    const t = setTimeout(() => saveNewDraft(form), 400);
    return () => clearTimeout(t);
  }, [form]);

  useEffect(() => {
    if (busy !== "ai") return;
    setStep(0);
    const timers = [2500, 6000, 10500, 15000].map((ms, i) => setTimeout(() => setStep((s) => Math.max(s, i + 1)), ms));
    return () => timers.forEach(clearTimeout);
  }, [busy]);

  const set = (k: keyof DraftForm) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: "" }));
  };

  const meta: HandoverMeta = useMemo(() => normalizeMeta({ ...form, title: "" }), [form]);
  const notesLength = form.notes.trim().length;
  const secretsFound = useMemo(() => scrubSecrets(form.notes).removed, [form.notes]);

  function validate(requireNotes: boolean) {
    const v = validateMetaForCreate(meta);
    const errs: Record<string, string> = { ...v.errors };
    if (form.awayFrom && form.returnOn && form.returnOn < form.awayFrom) errs.returnOn = "Your return date is before your leave starts.";
    if (requireNotes) {
      if (notesLength < LIMITS.notesMin) errs.notes = `Add a little more detail (at least ${LIMITS.notesMin} characters).`;
      if (notesLength > LIMITS.notesMax) errs.notes = `Trim your notes to ${LIMITS.notesMax.toLocaleString("en-US")} characters.`;
    }
    setErrors(errs);
    if (Object.keys(errs).length) {
      const first = Object.keys(errs)[0];
      document.getElementById(`f-${first}`)?.focus();
      return false;
    }
    return true;
  }

  async function finish(content: Parameters<typeof api.create>[1], secretsRemoved = 0) {
    setStep(STEPS.length - 1);
    const created = await api.create(meta, content, honeypot.current?.value ?? "");
    rememberHandover({
      slug: created.slug,
      key: created.key,
      title: created.handover.meta.title,
      ownerName: created.handover.meta.ownerName,
      returnOn: created.handover.meta.returnOn,
    });
    clearNewDraft();
    navigate(`/h/${created.slug}/manage#k=${created.key}`, { state: { fresh: true, secretsRemoved } });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy || !validate(true)) return;
    setFailure(null);
    setBusy("ai");
    try {
      const { content, secretsRemoved } = await api.structure(meta, form.notes);
      await finish(content, secretsRemoved);
    } catch (err) {
      const apiErr = err instanceof ApiRequestError ? err : new ApiRequestError(0, "error", "Something went wrong. Please try again.");
      setFailure(apiErr);
      setBusy(null);
      if (apiErr.details) setErrors(apiErr.details);
      setTimeout(() => errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    }
  }

  async function startBlank() {
    if (busy || !validate(false)) return;
    setFailure(null);
    setBusy("blank");
    try {
      await finish(null);
    } catch (err) {
      setBusy(null);
      toast(err instanceof Error ? err.message : "Couldn't create the handover.", "error");
    }
  }

  if (busy === "ai") {
    return (
      <>
        <Header solid />
        <main id="main" className="container page page-narrow" style={{ maxWidth: 560 }}>
          <Progress step={step} />
        </main>
      </>
    );
  }

  const aiUnavailable = failure && ["ai_not_configured", "ai_paused", "ai_unavailable"].includes(failure.code);

  return (
    <>
      <Header solid />
      <main id="main" className="container page">
        <div className="create-layout">
          <form onSubmit={onSubmit} noValidate className="stack" style={{ ["--gap" as string]: "20px" }}>
            <div>
              <h1 className="page-title">Create your handover</h1>
              <p className="muted">Two minutes of typing, then you review it before anyone sees it.</p>
            </div>

            {failure && (
              <div ref={errorRef}>
                <Notice
                  tone="error"
                  actions={
                    <>
                      <button type="submit" className="btn btn-sm">Try again</button>
                      <button type="button" className="btn btn-sm" onClick={startBlank}>
                        {aiUnavailable ? "Build it by hand instead" : "Start from a blank page"}
                      </button>
                    </>
                  }
                >
                  <b>{failure.message}</b>
                  <div className="small" style={{ marginTop: 4 }}>Your notes are saved on this device, so nothing is lost.</div>
                </Notice>
              </div>
            )}

            <section className="card card-pad" aria-labelledby="about-h">
              <div className="card-head"><h2 id="about-h">About you and your time off</h2></div>
              <div className="stack" style={{ ["--gap" as string]: "14px" }}>
                <div className="grid-3">
                  <Field id="f-ownerName" label="Your name" error={errors.ownerName}>
                    {(p) => <input {...p} className="input" autoComplete="name" value={form.ownerName} onChange={set("ownerName")} maxLength={80} required />}
                  </Field>
                  <Field label="Role" hint="Optional">
                    {(p) => <input {...p} className="input" autoComplete="organization-title" value={form.ownerRole} onChange={set("ownerRole")} maxLength={100} placeholder="Product manager" />}
                  </Field>
                  <Field label="Team" hint="Optional">
                    {(p) => <input {...p} className="input" value={form.team} onChange={set("team")} maxLength={100} placeholder="Payments" />}
                  </Field>
                </div>
                <div className="grid-2">
                  <Field label="Away from" hint="Optional">
                    {(p) => <input {...p} type="date" className="input" value={form.awayFrom} onChange={set("awayFrom")} />}
                  </Field>
                  <Field id="f-returnOn" label="Back on" error={errors.returnOn} hint={!errors.returnOn ? "Your first day back" : undefined}>
                    {(p) => <input {...p} type="date" className="input" value={form.returnOn} onChange={set("returnOn")} min={form.awayFrom || undefined} required />}
                  </Field>
                </div>
                <Field label="Can people reach you?" hint="Optional. For example: Offline. For emergencies only, message Sam and they'll reach me.">
                  {(p) => <textarea {...p} className="textarea" rows={2} value={form.reachability} onChange={set("reachability")} maxLength={300} />}
                </Field>
              </div>
            </section>

            <section className="card card-pad" aria-labelledby="notes-h">
              <div className="card-head">
                <h2 id="notes-h">Your notes</h2>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    setForm((f) => ({
                      ...f,
                      notes: SAMPLE_NOTES,
                      ownerName: f.ownerName || "Maya Okafor",
                      ownerRole: f.ownerRole || "Senior Product Manager",
                      team: f.team || "Payments",
                      awayFrom: f.awayFrom || "2026-12-19",
                      returnOn: f.returnOn || "2027-01-05",
                      reachability: f.reachability || "Offline. For emergencies, text Daniel and he'll reach me.",
                    }));
                    setErrors({});
                  }}
                >
                  Use sample notes
                </button>
              </div>
              <Field
                id="f-notes"
                label="Paste everything colleagues might need"
                error={errors.notes}
                hint="Projects and where they stand, deadlines, who covers what, pending decisions, links. Messy is fine."
              >
                {(p) => (
                  <textarea
                    {...p}
                    className="textarea notes"
                    value={form.notes}
                    onChange={set("notes")}
                    placeholder={"launch: landing page 80% done, Ken finishing copy by 12/22\ninvoices go out on the 28th, ask Ana\nwaiting on legal for the vendor contract..."}
                    spellCheck
                  />
                )}
              </Field>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 8, flexWrap: "wrap" }}>
                <span className="small muted" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                  <IconShield width={15} height={15} />
                  {secretsFound > 0
                    ? `${secretsFound} thing${secretsFound > 1 ? "s" : ""} that look like passwords or keys will be removed.`
                    : "Don't include passwords or customer data."}
                </span>
                <span className={`counter ${notesLength > LIMITS.notesMax ? "over" : ""}`}>
                  {notesLength.toLocaleString("en-US")} / {LIMITS.notesMax.toLocaleString("en-US")}
                </span>
              </div>
              <div className="hp" aria-hidden="true">
                <label>
                  Website <input ref={honeypot} tabIndex={-1} autoComplete="off" name="website" />
                </label>
              </div>
            </section>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary btn-lg" disabled={busy !== null}>
                <IconSparkle /> Build my handover
              </button>
              <button type="button" className="btn btn-ghost" onClick={startBlank} disabled={busy !== null}>
                {busy === "blank" ? "Creating…" : "Or start from a blank page"}
              </button>
            </div>
            <p className="small muted">
              Your notes are sent to Claude through Netlify AI Gateway to build the page, and aren't stored. You review
              everything before it's shared. <Link to="/privacy">Privacy</Link>
            </p>
          </form>

          <aside className="side-tips card card-pad" aria-label="Tips">
            <h2 style={{ fontSize: "1rem" }}>What makes a great handover</h2>
            <ul>
              <li>Name who covers each project while you're out.</li>
              <li>Say what "done" or "go" looks like for anything that may need a decision.</li>
              <li>Include links to boards, docs and dashboards.</li>
              <li>Flag what can safely wait until you're back.</li>
            </ul>
            <Link to="/h/demo" className="btn btn-sm" style={{ marginTop: 16 }}>
              See a finished example <IconArrowRight width={15} height={15} />
            </Link>
          </aside>
        </div>
      </main>
      <Footer />
    </>
  );
}
