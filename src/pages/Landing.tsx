import { Link } from "react-router-dom";
import { Footer, Header, useTitle } from "../components/Layout.tsx";
import {
  IconArrowRight,
  IconCalendar,
  IconChat,
  IconInbox,
  IconList,
  IconLock,
  IconShield,
  IconSparkle,
  IconUsers,
} from "../components/Icons.tsx";
import { savedHandovers } from "../lib/storage.ts";
import { formatDate, initials } from "../lib/format.ts";

function HeroPreview() {
  return (
    <div className="preview-stage" aria-hidden="true">
      <div className="preview-card">
        <div className="owner-row">
          <div className="avatar">MO</div>
          <div>
            <b>Maya Okafor</b>
            <div className="small muted">Senior PM · Payments</div>
          </div>
          <span className="away-chip">Back Mon, Jan 5</span>
        </div>
        <p className="small" style={{ marginTop: 16, color: "var(--ink-2)" }}>
          Checkout v3 is at 25% of traffic and needs a go/no-go before Jan 6. Daniel covers engineering questions.
        </p>
        <div style={{ display: "grid", gap: 8, marginTop: 16 }}>
          {[
            ["Checkout v3 rollout", "at_risk", "At risk", "Daniel Reyes"],
            ["Refund automation", "on_track", "On track", "Priya Shah"],
            ["Processor contract", "blocked", "Blocked", "Tomás Lindqvist"],
          ].map(([name, s, label, who]) => (
            <div key={name} className="stat" style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
              <div>
                <b style={{ fontSize: "0.9375rem" }}>{name}</b>
                <span>Covered by {who}</span>
              </div>
              <span className={`pill s-${s}`}>{label}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="preview-chat">
        <div className="bubble q" style={{ maxWidth: "88%" }}>Can we ship the Safari fix during the freeze?</div>
        <div className="bubble a" style={{ marginTop: 8 }}>
          Yes, if it's behind the flag with QA sign-off. Daniel Reyes makes the call.
        </div>
        <div className="msg-meta" style={{ display: "flex", gap: 6, marginTop: 6 }}>
          <span className="pill c-covered">From the handover</span>
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  { icon: IconSparkle, title: "Messy notes in, clear page out", text: "Paste bullet fragments, Slack snippets or a brain dump. Claude sorts it into workstreams, owners, deadlines and risks." },
  { icon: IconUsers, title: "Who to ask, for what", text: "Every workstream names who's covering it, so nobody has to guess, or message you on the beach." },
  { icon: IconChat, title: "Colleagues can just ask", text: "Questions are answered only from your handover. If it isn't covered, it says so and points to the right person." },
  { icon: IconInbox, title: "While you were away", text: "Every question is logged. On your first day back, get a short catch-up of what people needed and what to follow up." },
  { icon: IconList, title: "You stay in control", text: "Review and edit everything before you publish. Nothing is shared until you say so." },
  { icon: IconLock, title: "No accounts, private links", text: "Your page lives at an unlisted link. A separate private link lets only you edit it. Pages delete themselves 30 days after you're back." },
];

export function Landing() {
  useTitle("");
  const mine = savedHandovers();
  return (
    <>
      <Header />
      <main id="main">
        <section className="hero">
          <div className="container hero-grid">
            <div>
              <span className="eyebrow"><IconCalendar width={14} height={14} /> For your last day before a break</span>
              <h1>
                Hand over your work. Then <em>actually switch off.</em>
              </h1>
              <p className="lede">
                Paste your messy notes. Handover turns them into a clear coverage page with owners, open items and who to
                ask, then answers your colleagues' questions while you're away.
              </p>
              <div className="hero-cta">
                <Link to="/new" className="btn btn-primary btn-lg">
                  Create your handover <IconArrowRight />
                </Link>
                <Link to="/h/demo" className="btn btn-lg">
                  Try the sample
                </Link>
              </div>
              <p className="hero-note">Free, no sign-up. Takes about five minutes.</p>
            </div>
            <HeroPreview />
          </div>
        </section>

        {mine.length > 0 && (
          <section className="section" aria-labelledby="mine-h">
            <div className="container">
              <div className="section-head" style={{ marginBottom: 16 }}>
                <h2 id="mine-h" style={{ fontSize: "1.25rem" }}>Your handovers on this device</h2>
              </div>
              <div className="mine-list">
                {mine.map((m) => (
                  <Link key={m.slug} to={`/h/${m.slug}/manage`} className="card mine-item">
                    <div className="avatar sm">{initials(m.ownerName)}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <b>{m.title}</b>
                      <div className="small muted">{m.returnOn ? `Back ${formatDate(m.returnOn)}` : "No return date"}</div>
                    </div>
                    <IconArrowRight />
                  </Link>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="section" aria-labelledby="how-h">
          <div className="container">
            <div className="section-head">
              <h2 id="how-h">A proper handover in three steps</h2>
              <p>The handover you'd write if you had a spare afternoon. Without the spare afternoon.</p>
            </div>
            <ol className="steps" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              <li className="step">
                <h3>Paste what's in your head</h3>
                <p>Notes, to-dos, half sentences. Add when you're away and how reachable you are.</p>
              </li>
              <li className="step">
                <h3>Review the page</h3>
                <p>Claude structures it. You fix anything that's off, add a link or two, and publish.</p>
              </li>
              <li className="step">
                <h3>Share one link and log off</h3>
                <p>Put it in your out-of-office. Colleagues read it, ask it questions, and leave you alone.</p>
              </li>
            </ol>
          </div>
        </section>

        <section className="section" aria-labelledby="feat-h">
          <div className="container">
            <div className="section-head">
              <h2 id="feat-h">Everything your team needs while you're gone</h2>
            </div>
            <div className="features">
              {FEATURES.map((f) => (
                <div key={f.title} className="feature">
                  <div className="ficon"><f.icon /></div>
                  <h3>{f.title}</h3>
                  <p>{f.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section" aria-labelledby="plat-h">
          <div className="container">
            <div className="section-head">
              <h2 id="plat-h">Built on Netlify</h2>
              <p>Two Netlify primitives do the heavy lifting, with no API keys or database servers to manage.</p>
            </div>
            <div className="platform">
              <div className="platform-card">
                <span className="tag">Netlify AI Gateway</span>
                <h3>Claude, with zero keys</h3>
                <p className="muted">Every AI feature calls Claude through Netlify AI Gateway.</p>
                <ul>
                  <li>Turns raw notes into a structured handover with forced, schema-checked output</li>
                  <li>Answers colleagues' questions grounded only in the handover, with honest "not covered" replies</li>
                  <li>Writes your "while you were away" catch-up from the question log</li>
                </ul>
              </div>
              <div className="platform-card">
                <span className="tag">Netlify Database</span>
                <h3>Postgres that ships with the site</h3>
                <p className="muted">Handovers, questions and abuse limits live in Netlify Database.</p>
                <ul>
                  <li>Handovers stored as validated JSON, with hashed private edit keys</li>
                  <li>Every question and answer logged for the owner's return</li>
                  <li>Rate limits and daily cleanup of expired pages, all in SQL migrations</li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        <div className="container">
          <div className="cta-band">
            <div>
              <h2>Going away soon?</h2>
              <p>Five minutes now saves a week of "quick questions" later.</p>
            </div>
            <div className="hero-cta" style={{ marginTop: 0 }}>
              <Link to="/new" className="btn btn-lg">Create your handover <IconArrowRight /></Link>
            </div>
          </div>
          <p className="small muted" style={{ marginTop: 18, display: "flex", gap: 8, alignItems: "center" }}>
            <IconShield width={16} height={16} /> Don't paste passwords or customer data. Handover removes anything that looks like a key or password.{" "}
            <Link to="/privacy">How your data is used</Link>
          </p>
        </div>
      </main>
      <Footer />
    </>
  );
}
