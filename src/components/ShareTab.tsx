import { useState } from "react";
import type { OwnerHandover } from "../../shared/schema.ts";
import { formatDate } from "../lib/format.ts";
import { CopyField, Notice } from "./Bits.tsx";
import { IconLock, IconTrash } from "./Icons.tsx";
import { Modal } from "./Modal.tsx";

export function ShareTab({
  handover,
  editKey,
  onPublish,
  onDelete,
  publishing,
  readOnly,
}: {
  handover: OwnerHandover;
  editKey: string | null;
  onPublish: (publish: boolean) => void;
  onDelete: () => Promise<void>;
  publishing: boolean;
  readOnly: boolean;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const origin = window.location.origin;
  const publicUrl = `${origin}/h/${handover.slug}`;
  const privateUrl = editKey ? `${origin}/h/${handover.slug}/manage#k=${editKey}` : "";
  const published = handover.status === "published";
  const m = handover.meta;
  const firstContact = handover.content.contacts[0]?.name;

  const ooo = [
    `Hi, I'm out of office${m.returnOn ? ` until ${formatDate(m.returnOn, { weekday: "long", month: "long", day: "numeric" })}` : ""}.`,
    "",
    `Everything you need while I'm away (who's covering what, open items and decisions) is here, and you can ask it questions:`,
    publicUrl,
    "",
    firstContact ? `If it doesn't answer your question, ${firstContact} can help.` : "If it doesn't answer your question, the page lists who can help.",
    "",
    m.ownerName,
  ].join("\n");

  return (
    <div className="stack" style={{ ["--gap" as string]: "18px", maxWidth: 760 }}>
      <section className="card card-pad" aria-labelledby="pub-h">
        <div className="card-head">
          <div>
            <h2 id="pub-h">Share with your team</h2>
            <p className="small muted">Anyone with this link can read the page and ask it questions. It isn't listed anywhere or indexed by search engines.</p>
          </div>
          <span className={`pill status-${handover.status}`}>{published ? "Published" : "Draft"}</span>
        </div>
        {!published && !readOnly && (
          <div style={{ marginBottom: 14 }}>
            <Notice tone="info" actions={<button className="btn btn-sm btn-primary" onClick={() => onPublish(true)} disabled={publishing}>Publish now</button>}>
              Your handover is a draft. Publish it to make this link work for others.
            </Notice>
          </div>
        )}
        <CopyField value={publicUrl} label="public link" disabled={!published} />
        {published && !readOnly && (
          <button className="btn btn-sm btn-ghost" style={{ marginTop: 10 }} onClick={() => onPublish(false)} disabled={publishing}>
            Stop sharing (back to draft)
          </button>
        )}
      </section>

      {published && (
        <section className="card card-pad" aria-labelledby="ooo-h">
          <div className="card-head">
            <div>
              <h2 id="ooo-h">Out-of-office message</h2>
              <p className="small muted">Paste this into your email auto-reply or Slack status.</p>
            </div>
          </div>
          <label htmlFor="ooo" className="sr-only">Out-of-office message</label>
          <textarea id="ooo" className="textarea" rows={8} readOnly value={ooo} onFocus={(e) => e.currentTarget.select()} />
          <div style={{ marginTop: 10 }}>
            <button className="btn btn-sm" onClick={() => void navigator.clipboard?.writeText(ooo)}>Copy message</button>
          </div>
        </section>
      )}

      {!readOnly && editKey && (
        <section className="card card-pad" aria-labelledby="priv-h">
          <div className="card-head">
            <div>
              <h2 id="priv-h" style={{ display: "flex", gap: 8, alignItems: "center" }}><IconLock /> Your private edit link</h2>
              <p className="small muted">This link lets anyone edit or delete your handover. Keep it to yourself. Save it somewhere safe so you can open the editor from another device or after you're back.</p>
            </div>
          </div>
          <CopyField value={privateUrl} label="private edit link" />
        </section>
      )}

      {!readOnly && (
        <section className="card card-pad danger-zone" aria-labelledby="del-h">
          <h2 id="del-h" style={{ fontSize: "1.125rem" }}>Your data</h2>
          <p className="small muted" style={{ marginTop: 6 }}>
            This handover and its questions are deleted automatically
            {handover.expiresAt ? ` on ${new Date(handover.expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}` : ""}, 30 days after your return date. You can delete it now instead.
          </p>
          <button className="btn btn-danger btn-sm" style={{ marginTop: 14 }} onClick={() => setConfirmOpen(true)}>
            <IconTrash width={15} height={15} /> Delete handover
          </button>
        </section>
      )}

      <Modal
        open={confirmOpen}
        onClose={() => !deleting && setConfirmOpen(false)}
        labelledBy="confirm-del-h"
        actions={
          <>
            <button className="btn" onClick={() => setConfirmOpen(false)} disabled={deleting}>Keep it</button>
            <button
              className="btn btn-danger"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true);
                try {
                  await onDelete();
                } finally {
                  setDeleting(false);
                  setConfirmOpen(false);
                }
              }}
            >
              {deleting ? "Deleting…" : "Delete for good"}
            </button>
          </>
        }
      >
        <h2 id="confirm-del-h">Delete this handover?</h2>
        <p className="muted">The page, its link and every question colleagues asked will be gone. This can't be undone.</p>
      </Modal>
    </div>
  );
}
