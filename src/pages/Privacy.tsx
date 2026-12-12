import { Link } from "react-router-dom";
import { Footer, Header, useTitle } from "../components/Layout.tsx";

export function Privacy() {
  useTitle("About and privacy");
  return (
    <>
      <Header solid />
      <main id="main" className="container page">
        <article className="prose" style={{ maxWidth: 720 }}>
          <p className="eyebrow">About Handover</p>
          <h1>About and privacy</h1>
          <p className="lead">
            Handover turns your messy pre-leave notes into a clear coverage page your team can read and ask questions. This page
            explains what the app stores, what it sends to an AI model, and how to delete your data.
          </p>

          <h2>How it works</h2>
          <ol>
            <li>You paste your notes and dates. Claude, through Netlify AI Gateway, turns them into a draft with workstreams, open items, decisions, people to ask, risks and links.</li>
            <li>You review and edit the draft. Nothing is shared until you press Publish.</li>
            <li>Colleagues open your read-only link and ask questions. The assistant answers only from your handover. If the answer isn't there, it says so and points to someone you listed.</li>
            <li>Every question is logged in Netlify Database. When you're back, you get a short catch-up of what people asked and what to follow up on.</li>
          </ol>

          <h2>What we store</h2>
          <ul>
            <li><strong>Your handover page:</strong> the title, your name, role and team, your dates, and the structured content you reviewed.</li>
            <li><strong>Questions colleagues ask:</strong> the question, the name they chose to give (optional), the answer and when it was asked.</li>
            <li><strong>Your raw notes are not stored.</strong> They're sent to the AI once to build the draft, then discarded. Your browser keeps an unsent copy on your device until the draft is created, so you don't lose work.</li>
            <li><strong>Abuse protection:</strong> to limit misuse we record a one-way hash of your IP address with each request that uses AI. These records are deleted after two days. We never store the IP address itself.</li>
          </ul>

          <h2>What goes to the AI</h2>
          <p>
            Your notes, your handover content and colleagues' questions are sent to Anthropic's Claude models through Netlify AI
            Gateway to build the draft, answer questions and write the catch-up. Before notes are sent, Handover removes text that
            looks like passwords, API keys or tokens. Even so, please don't paste secrets, customer data, health information or
            anything your company wouldn't allow in a third-party tool.
          </p>

          <h2>Links and access</h2>
          <ul>
            <li>There are no accounts. When you create a handover, you get two links: a public link anyone can read, and a private edit link only you should have.</li>
            <li>Your private key is stored as a hash, so we can't recover it if you lose it. Your browser remembers it on this device in local storage.</li>
            <li>Public pages aren't listed anywhere and ask search engines not to index them. Anyone you give the link to can read the page and ask it questions.</li>
          </ul>

          <h2>Cookies and tracking</h2>
          <p>Handover uses no cookies, no analytics and no advertising trackers. It uses your browser's local storage only to remember your private links, your unsent notes and the name you chose for asking questions.</p>

          <h2>How long data is kept</h2>
          <p>
            Each handover and its questions are deleted automatically 30 days after your return date (or 90 days after creation if
            you didn't set one). You can delete yours at any time from the Share tab in the editor. Deletion is immediate and
            permanent.
          </p>

          <h2>The sample handover</h2>
          <p>
            The <Link to="/h/demo">sample handover</Link> belongs to a fictional person. Questions visitors ask it are kept for one
            day so the demo stays tidy, and they aren't shown to anyone.
          </p>

          <h2>Built with</h2>
          <p>
            Handover runs on Netlify: the pages and functions are hosted there, Netlify Database (Postgres) stores handovers and the
            question log, and Netlify AI Gateway connects to Claude. It was built for Netlify Unwrapped 2026.
          </p>

          <p style={{ marginTop: 32 }}>
            <Link to="/new" className="btn btn-primary">Create a handover</Link>
          </p>
        </article>
      </main>
      <Footer />
    </>
  );
}
