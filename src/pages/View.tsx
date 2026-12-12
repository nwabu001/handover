import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { PublicHandover } from "../../shared/schema.ts";
import { Footer, Header, useTitle } from "../components/Layout.tsx";
import { HandoverView } from "../components/HandoverView.tsx";
import { AskPanel } from "../components/AskPanel.tsx";
import { Notice } from "../components/Bits.tsx";
import { api, ApiRequestError } from "../lib/api.ts";
import { keyFor } from "../lib/storage.ts";
import { LogoMark } from "../components/Logo.tsx";

export function View() {
  const { slug = "" } = useParams();
  const [state, setState] = useState<
    { kind: "loading" } | { kind: "ok"; handover: PublicHandover; owner: boolean } | { kind: "error"; error: ApiRequestError }
  >({ kind: "loading" });
  const key = keyFor(slug);

  useTitle(state.kind === "ok" ? state.handover.meta.title : "Handover");

  useEffect(() => {
    let alive = true;
    setState({ kind: "loading" });
    api
      .get(slug, key)
      .then((r) => alive && setState({ kind: "ok", handover: r.handover, owner: r.role === "owner" }))
      .catch((err) => {
        if (!alive) return;
        // A stale key on this device shouldn't block the public page.
        if (key && err instanceof ApiRequestError && err.status === 403) {
          api.get(slug).then((r) => alive && setState({ kind: "ok", handover: r.handover, owner: false }))
            .catch((e2) => alive && setState({ kind: "error", error: e2 }));
          return;
        }
        setState({ kind: "error", error: err instanceof ApiRequestError ? err : new ApiRequestError(0, "error", "Something went wrong.") });
      });
    return () => {
      alive = false;
    };
  }, [slug, key]);

  if (state.kind === "error") {
    const notShared = state.error.code === "not_published";
    return (
      <>
        <Header solid />
        <main id="main" className="center-state">
          <div>
            <div style={{ width: 56, margin: "0 auto" }}><LogoMark /></div>
            <h1>{notShared ? "This handover isn't shared yet" : state.error.status === 404 ? "We couldn't find this handover" : "Something went wrong"}</h1>
            <p>{state.error.message}</p>
            <div className="hero-cta" style={{ justifyContent: "center" }}>
              {state.error.status === 0 || state.error.status >= 500 ? (
                <button className="btn btn-primary" onClick={() => location.reload()}>Try again</button>
              ) : (
                <Link to="/new" className="btn btn-primary">Create your own handover</Link>
              )}
              <Link to="/" className="btn">Go home</Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const h = state.kind === "ok" ? state.handover : null;
  const ownerPreview = state.kind === "ok" && state.owner;

  return (
    <>
      {h?.isDemo && (
        <div className="demo-banner no-print">
          <div className="container">
            <span>This is a sample handover. Ask it a question, or</span>
            <Link to="/h/demo/manage">see what the owner sees</Link>
            <span aria-hidden="true">·</span>
            <Link to="/new">create your own</Link>
          </div>
        </div>
      )}
      <Header solid>
        {ownerPreview ? (
          <Link className="btn btn-sm" to={`/h/${slug}/manage`}>Back to editing</Link>
        ) : (
          <Link className="btn btn-sm" to="/new">Create your own</Link>
        )}
      </Header>
      <main id="main" className="container page">
        {ownerPreview && h && (
          <div style={{ marginBottom: 18 }}>
            <Notice tone="info">
              {h.status === "draft"
                ? "Preview: this is a draft, so only you can see it. Publish it from the editor to share the link."
                : "You're viewing your own handover. Questions you ask here aren't logged."}
            </Notice>
          </div>
        )}
        {state.kind === "loading" ? (
          <div className="view-layout" aria-busy="true" aria-label="Loading handover">
            <div>
              <div className="skeleton" style={{ height: 280 }} />
              <div className="skeleton" style={{ height: 120, marginTop: 20 }} />
              <div className="skeleton" style={{ height: 180, marginTop: 20 }} />
            </div>
            <div className="skeleton" style={{ height: 420 }} />
          </div>
        ) : (
          h && (
            <div className="view-layout">
              <HandoverView handover={h} />
              <AskPanel slug={slug} ownerName={h.meta.ownerName} content={h.content} previewKey={ownerPreview ? key : null} />
            </div>
          )
        )}
      </main>
      <Footer />
    </>
  );
}
