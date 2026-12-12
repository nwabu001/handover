import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import type { HandoverContent, HandoverMeta, OwnerHandover } from "../../shared/schema.ts";
import { Footer, Header, useTitle } from "../components/Layout.tsx";
import { Editor } from "../components/Editor.tsx";
import { QuestionsTab } from "../components/QuestionsTab.tsx";
import { ShareTab } from "../components/ShareTab.tsx";
import { Notice } from "../components/Bits.tsx";
import { IconCheck, IconEye } from "../components/Icons.tsx";
import { LogoMark } from "../components/Logo.tsx";
import { useToast } from "../components/Toast.tsx";
import { api, ApiRequestError } from "../lib/api.ts";
import { forgetHandover, keyFor, rememberHandover } from "../lib/storage.ts";
import { formatRange } from "../lib/format.ts";

type Tab = "edit" | "questions" | "share";
type SaveState = "saved" | "dirty" | "saving" | "error";

/** Reads a `#k=` private key from the URL, stores it on this device and removes it from the address bar. */
function takeKeyFromHash(): string | null {
  const m = /[#&]k=([A-Za-z0-9_-]{20,})/.exec(window.location.hash);
  if (!m) return null;
  window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
  return m[1] ?? null;
}

export function Manage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const fresh = (location.state as { fresh?: boolean; secretsRemoved?: number } | null) ?? null;

  const [editKey, setEditKey] = useState<string | null>(() => takeKeyFromHash() ?? keyFor(slug));
  const [handover, setHandover] = useState<OwnerHandover | null>(null);
  const [meta, setMeta] = useState<HandoverMeta | null>(null);
  const [content, setContent] = useState<HandoverContent | null>(null);
  const [version, setVersion] = useState(0);
  const [error, setError] = useState<ApiRequestError | null>(null);
  const [tab, setTab] = useState<Tab>("edit");
  const [save, setSave] = useState<SaveState>("saved");
  const [publishing, setPublishing] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const [showFresh, setShowFresh] = useState(Boolean(fresh?.fresh));

  const isDemo = slug === "demo";
  const readOnly = isDemo || !editKey;
  const pending = useRef<{ meta?: HandoverMeta; content?: HandoverContent }>({});
  const timer = useRef<number | undefined>(undefined);

  useTitle(meta ? `Edit: ${meta.title}` : "Your handover");

  // Load
  useEffect(() => {
    let alive = true;
    setError(null);
    const load = async () => {
      try {
        const r = await api.get(slug, isDemo ? null : editKey);
        if (!alive) return;
        if (r.role === "owner") {
          setHandover(r.handover);
          setUnseen(r.handover.unseenQuestions);
          if (editKey) rememberHandover({ slug, key: editKey, title: r.handover.meta.title, ownerName: r.handover.meta.ownerName, returnOn: r.handover.meta.returnOn });
        } else if (isDemo) {
          setHandover({ ...r.handover, createdAt: new Date().toISOString(), expiresAt: null, unseenQuestions: 0 });
        } else {
          throw new ApiRequestError(403, "not_owner", "You need the private edit link to open this editor.");
        }
        setMeta(r.handover.meta);
        setContent(r.handover.content);
        setVersion((v) => v + 1);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof ApiRequestError ? err : new ApiRequestError(0, "error", "Something went wrong."));
      }
    };
    if (!isDemo && !editKey) {
      setError(new ApiRequestError(403, "no_key", "Open the private edit link you saved when you created this handover."));
      return;
    }
    void load();
    return () => {
      alive = false;
    };
  }, [slug, editKey, isDemo]);

  // Autosave
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    const patch = pending.current;
    if (!editKey || readOnly || (!patch.meta && !patch.content)) return true;
    pending.current = {};
    setSave("saving");
    try {
      const r = await api.update(slug, editKey, patch);
      // Keep what's on screen (the person may have kept typing); only refresh server-owned fields.
      setHandover((h) => (h ? { ...r.handover, meta: h.meta, content: h.content } : r.handover));
      setSave(pending.current.meta || pending.current.content ? "dirty" : "saved");
      return true;
    } catch (err) {
      pending.current = { ...patch, ...pending.current };
      setSave("error");
      if (err instanceof ApiRequestError && err.status === 403) {
        toast(err.message, "error");
      }
      return false;
    }
  }, [editKey, readOnly, slug, toast]);

  const schedule = useCallback(() => {
    setSave("dirty");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void flush(), 1200);
  }, [flush]);

  const onMeta = (m: HandoverMeta) => {
    setMeta(m);
    pending.current.meta = m;
    schedule();
  };
  const onContent = (c: HandoverContent) => {
    setContent(c);
    pending.current.content = c;
    schedule();
  };
  const onReplaceContent = (c: HandoverContent) => {
    onContent(c);
    setVersion((v) => v + 1);
  };

  useEffect(() => {
    if (save !== "dirty" && save !== "saving" && save !== "error") return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [save]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function setStatus(publish: boolean) {
    if (!editKey || !handover) return;
    setPublishing(true);
    const ok = await flush();
    if (!ok) {
      setPublishing(false);
      toast("Your latest changes didn't save. Try again in a moment.", "error");
      return;
    }
    try {
      const r = await api.update(slug, editKey, { status: publish ? "published" : "draft" });
      setHandover((h) => (h ? { ...h, status: r.handover.status, publishedAt: r.handover.publishedAt } : r.handover));
      toast(publish ? "Published. Share the link with your team." : "Back to draft. The link no longer works for others.");
      if (publish) setTab("share");
    } catch (err) {
      toast(err instanceof ApiRequestError ? err.message : "Couldn't change the status.", "error");
    } finally {
      setPublishing(false);
    }
  }

  async function remove() {
    if (!editKey) return;
    try {
      await api.remove(slug, editKey);
      forgetHandover(slug);
      toast("Handover deleted.");
      navigate("/", { replace: true });
    } catch (err) {
      toast(err instanceof ApiRequestError ? err.message : "Couldn't delete it.", "error");
    }
  }

  const contentForQuestions = useCallback((c: HandoverContent) => {
    // The server already saved this content (with the new FAQ entry).
    if (pending.current.content) pending.current.content = c;
    setContent(c);
    setVersion((v) => v + 1);
  }, []);

  if (error) {
    const needKey = error.status === 403;
    return (
      <>
        <Header solid />
        <main id="main" className="center-state">
          <div>
            <div style={{ width: 56, margin: "0 auto" }}><LogoMark /></div>
            <h1>{needKey ? "This editor needs your private link" : error.status === 404 ? "We couldn't find this handover" : "Something went wrong"}</h1>
            <p>{error.message}</p>
            <div className="hero-cta" style={{ justifyContent: "center" }}>
              {needKey && <Link to={`/h/${slug}`} className="btn btn-primary">View the shared page</Link>}
              {!needKey && error.status !== 404 && <button className="btn btn-primary" onClick={() => window.location.reload()}>Try again</button>}
              <Link to="/" className="btn">Go home</Link>
            </div>
            {needKey && editKey && (
              <p className="small" style={{ marginTop: 16 }}>
                <button className="btn btn-ghost btn-sm" onClick={() => { forgetHandover(slug); setEditKey(null); }}>
                  Forget the saved link on this device
                </button>
              </p>
            )}
          </div>
        </main>
      </>
    );
  }

  if (!handover || !meta || !content) {
    return (
      <>
        <Header solid />
        <main id="main" className="container page" aria-busy="true">
          <div className="skeleton" style={{ height: 60, maxWidth: 480 }} />
          <div className="skeleton" style={{ height: 420, marginTop: 24 }} />
        </main>
      </>
    );
  }

  const published = handover.status === "published";
  const saveLabel =
    save === "saving" ? "Saving…" : save === "dirty" ? "Unsaved changes" : save === "error" ? "Not saved" : "All changes saved";

  return (
    <>
      {isDemo && (
        <div className="demo-banner no-print">
          <div className="container">
            <span>You're looking at the owner's view of the sample. It's read-only.</span>
            <Link to="/new">Create your own handover</Link>
          </div>
        </div>
      )}
      <Header solid>
        <Link className="btn btn-sm" to={`/h/${slug}`}>
          <IconEye width={15} height={15} /> <span className="hide-xs">{published ? "View page" : "Preview"}</span>
        </Link>
        {!readOnly && (
          published ? (
            <span className="pill status-published hide-xs">Published</span>
          ) : (
            <button className="btn btn-sm btn-primary" onClick={() => void setStatus(true)} disabled={publishing}>
              {publishing ? "Publishing…" : "Publish"}
            </button>
          )
        )}
      </Header>
      <main id="main" className="container page" style={{ paddingTop: 0 }}>
        <div className="workspace-bar">
          <div>
            <p className="small muted">{formatRange(meta.awayFrom, meta.returnOn) || "Set your dates in the overview"}</p>
            <h1>{meta.title || "Untitled handover"}</h1>
          </div>
          <div className="workspace-actions">
            {!readOnly && (
              <span className={`save-state ${save === "error" ? "error" : ""}`} role="status" aria-live="polite">
                {save === "saved" && <IconCheck width={14} height={14} />}
                {saveLabel}
                {save === "error" && (
                  <button className="btn btn-sm btn-ghost" onClick={() => void flush()}>Retry</button>
                )}
              </span>
            )}
            <span className={`pill status-${handover.status}`}>{published ? "Published" : "Draft"}</span>
          </div>
        </div>

        {showFresh && (
          <div style={{ marginTop: 18 }}>
            <Notice
              tone="info"
              actions={
                <>
                  <button className="btn btn-sm btn-primary" onClick={() => { setTab("share"); setShowFresh(false); }}>Save my private link</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => setShowFresh(false)}>Got it</button>
                </>
              }
            >
              <strong>Your draft is ready.</strong> Check each section, fix anything the AI got wrong, then publish. This page is saved
              on this device. To edit from anywhere else, keep your private link from the Share tab.
              {fresh?.secretsRemoved ? ` We removed ${fresh.secretsRemoved} thing${fresh.secretsRemoved === 1 ? "" : "s"} that looked like a password or key before sending your notes to the AI.` : ""}
            </Notice>
          </div>
        )}

        <div className="tabs" role="tablist" aria-label="Handover workspace">
          {([
            ["edit", "Edit"],
            ["questions", "Questions"],
            ["share", "Share"],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              id={`tab-${id}`}
              role="tab"
              className="tab"
              aria-selected={tab === id}
              aria-controls={`panel-${id}`}
              onClick={() => setTab(id)}
            >
              {label}
              {id === "questions" && unseen > 0 && <span className="badge" aria-label={`${unseen} unread`}>{unseen}</span>}
            </button>
          ))}
        </div>

        <div id={`panel-${tab}`} role="tabpanel" aria-labelledby={`tab-${tab}`}>
          {tab === "edit" && (
            <Editor
              meta={meta}
              content={content}
              onMeta={onMeta}
              onContent={onContent}
              onReplaceContent={onReplaceContent}
              readOnly={readOnly}
              version={version}
            />
          )}
          {tab === "questions" && (
            <QuestionsTab slug={slug} editKey={isDemo ? null : editKey} readOnly={readOnly} onContent={contentForQuestions} onUnseenChange={setUnseen} />
          )}
          {tab === "share" && (
            <ShareTab
              handover={{ ...handover, meta, content }}
              editKey={isDemo ? null : editKey}
              onPublish={(p) => void setStatus(p)}
              onDelete={remove}
              publishing={publishing}
              readOnly={readOnly}
            />
          )}
        </div>
      </main>
      <Footer />
    </>
  );
}
