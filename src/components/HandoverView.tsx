import type { PublicHandover } from "../../shared/schema.ts";
import { contentStats } from "../../shared/schema.ts";
import { awayState, formatDate, formatRange, initials } from "../lib/format.ts";
import { ExtLink, PriorityPill, RiskPill, StatusPill } from "./Bits.tsx";
import { IconCalendar, IconInfo, IconPrint } from "./Icons.tsx";

const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 } as const;
const STATUS_ORDER = { blocked: 0, at_risk: 1, waiting: 2, on_track: 3, done: 4 } as const;

export function HandoverView({ handover }: { handover: PublicHandover }) {
  const { meta, content } = handover;
  const stats = contentStats(content);
  const away = awayState(meta.awayFrom, meta.returnOn);
  const workstreams = [...content.workstreams].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]);
  const items = [...content.openItems].sort((a, b) => PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority]);

  const toc = [
    content.contacts.length && ["people", "Who to ask"],
    workstreams.length && ["work", "Workstreams"],
    items.length && ["open", "Open items"],
    content.decisions.length && ["decisions", "Decisions"],
    content.risks.length && ["risks", "Risks"],
    content.resources.length && ["links", "Links"],
    content.faq.length && ["faq", "FAQ"],
  ].filter(Boolean) as Array<[string, string]>;

  return (
    <article>
      <header className="handover-hero">
        <div className="owner-row">
          <div className="avatar" aria-hidden="true">{initials(meta.ownerName)}</div>
          <div>
            <div style={{ fontWeight: 650 }}>{meta.ownerName}</div>
            <div className="small muted">{[meta.ownerRole, meta.team].filter(Boolean).join(" · ")}</div>
          </div>
          {meta.returnOn && (
            <span className={`away-chip ${away.kind === "back" ? "back" : ""}`}>
              <IconCalendar width={15} height={15} />
              {away.kind === "away" || away.kind === "before" ? `Back ${formatDate(meta.returnOn)}` : away.label}
            </span>
          )}
        </div>
        <h1>{meta.title}</h1>
        {content.summary && <p className="summary">{content.summary}</p>}
        <p className="small muted" style={{ marginTop: 10 }}>
          {formatRange(meta.awayFrom, meta.returnOn)}
          {meta.returnOn && (away.kind === "away" || away.kind === "before") ? ` · ${away.label}` : ""}
          {" · "}Updated {new Date(handover.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
        </p>
        {meta.reachability && (
          <div className="reach">
            <IconInfo />
            <div><b>Reaching {meta.ownerName.split(" ")[0]}:</b> {meta.reachability}</div>
          </div>
        )}
        <div className="stats">
          <div className="stat"><b>{stats.workstreams}</b><span>Workstreams</span></div>
          <div className="stat"><b>{stats.openItems}</b><span>Open items{stats.highPriority ? ` · ${stats.highPriority} high` : ""}</span></div>
          <div className="stat"><b>{stats.decisions}</b><span>Decisions pending</span></div>
          <div className="stat"><b>{stats.blocked}</b><span>Blocked or at risk</span></div>
        </div>
        <div className="toc no-print" style={{ justifyContent: "space-between", alignItems: "center" }}>
          <nav aria-label="Sections" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {toc.map(([id, label]) => (
              <a key={id} href={`#${id}`}>{label}</a>
            ))}
          </nav>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => window.print()}>
            <IconPrint width={15} height={15} /> Print
          </button>
        </div>
      </header>

      {content.contacts.length > 0 && (
        <section id="people" className="vsection" aria-labelledby="people-h">
          <h2 id="people-h">Who to ask <span className="count">{content.contacts.length}</span></h2>
          <div className="people">
            {content.contacts.map((c) => (
              <div key={c.id} className="card person">
                <div className="avatar sm" aria-hidden="true">{initials(c.name)}</div>
                <div style={{ minWidth: 0 }}>
                  <h3>{c.name}</h3>
                  {c.role && <div className="role">{c.role}</div>}
                  {c.askAbout && <p className="about">{c.askAbout}</p>}
                  {c.reach && <div className="reach-line">{c.reach}</div>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {workstreams.length > 0 && (
        <section id="work" className="vsection" aria-labelledby="work-h">
          <h2 id="work-h">Workstreams <span className="count">{workstreams.length}</span></h2>
          {workstreams.map((w) => (
            <div key={w.id} className="card ws">
              <div className="ws-head">
                <div>
                  <h3>{w.name}</h3>
                  {w.cover && <div className="cover">Covered by <b>{w.cover}</b></div>}
                </div>
                <StatusPill status={w.status} />
              </div>
              {w.summary && <p className="sum">{w.summary}</p>}
              {w.nextSteps.length > 0 && (
                <ul className="checklist" aria-label={`Next steps for ${w.name}`}>
                  {w.nextSteps.map((s, i) => <li key={i}>{s}</li>)}
                </ul>
              )}
              {w.links.length > 0 && (
                <div className="links">{w.links.map((l, i) => <ExtLink key={i} link={l} />)}</div>
              )}
            </div>
          ))}
        </section>
      )}

      {items.length > 0 && (
        <section id="open" className="vsection" aria-labelledby="open-h">
          <h2 id="open-h">Open items <span className="count">{items.length}</span></h2>
          <ul className="card items">
            {items.map((o) => (
              <li key={o.id}>
                <PriorityPill priority={o.priority} />
                <div>
                  <div style={{ fontWeight: 600 }}>{o.title}</div>
                  {o.owner && <div className="meta">Owner: {o.owner}</div>}
                  {o.detail && <div className="detail">{o.detail}</div>}
                </div>
                {o.due ? <span className="due">{o.due}</span> : <span />}
              </li>
            ))}
          </ul>
        </section>
      )}

      {content.decisions.length > 0 && (
        <section id="decisions" className="vsection" aria-labelledby="dec-h">
          <h2 id="dec-h">Decisions that may come up <span className="count">{content.decisions.length}</span></h2>
          {content.decisions.map((d) => (
            <div key={d.id} className="card decision">
              <h3>{d.topic}</h3>
              <div className="kv">
                {d.decider && <span>Decides: <b>{d.decider}</b></span>}
                {d.deadline && <span>By: <b>{d.deadline}</b></span>}
              </div>
              {d.context && <p style={{ marginTop: 8, color: "var(--ink-2)" }}>{d.context}</p>}
              {d.recommendation && (
                <div className="rec"><b>{meta.ownerName.split(" ")[0]} recommends:</b> {d.recommendation}</div>
              )}
            </div>
          ))}
        </section>
      )}

      {content.risks.length > 0 && (
        <section id="risks" className="vsection" aria-labelledby="risk-h">
          <h2 id="risk-h">Risks to watch <span className="count">{content.risks.length}</span></h2>
          <ul className="card items">
            {content.risks.map((r) => (
              <li key={r.id} style={{ gridTemplateColumns: "auto 1fr" }}>
                <RiskPill level={r.level} />
                <div>
                  <div style={{ fontWeight: 600 }}>{r.risk}</div>
                  {r.mitigation && <div className="detail"><b>If it happens:</b> {r.mitigation}</div>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {content.resources.length > 0 && (
        <section id="links" className="vsection" aria-labelledby="links-h">
          <h2 id="links-h">Useful links</h2>
          <ul className="card items">
            {content.resources.map((r) => (
              <li key={r.id} style={{ gridTemplateColumns: "1fr" }}>
                <div>
                  <ExtLink link={{ label: r.label, url: r.url }} />
                  {r.note && <div className="detail">{r.note}</div>}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {content.faq.length > 0 && (
        <section id="faq" className="vsection" aria-labelledby="faq-h">
          <h2 id="faq-h">Questions people ask</h2>
          <div className="card faq">
            {content.faq.map((f) => (
              <details key={f.id}>
                <summary>{f.q}</summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
