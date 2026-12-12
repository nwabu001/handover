# Handover

**Switch off. Your work stays covered.**

Handover turns the messy notes you scribble before holiday leave into a clear coverage page your team can read, and an assistant they can ask while you're away. When you're back, it tells you what people needed.

Built for Netlify Unwrapped 2026 (work tools track) on **Netlify AI Gateway** and **Netlify Database**.

## What it does

1. **Paste your notes.** Projects, deadlines, who covers what, links. Messy is fine. Anything that looks like a password or API key is stripped before the notes leave the server.
2. **Get a draft.** Claude (through Netlify AI Gateway) turns the notes into a structured page: workstreams with status and cover, open items by priority, decisions pending with your recommendation, who to ask, risks, links and an FAQ.
3. **Review and publish.** Edit every field in a full editor with autosave. Add more notes later and the AI merges them into the existing page. Nothing is public until you publish.
4. **Share two links.** A read-only link for your team and a private edit link for you. No accounts. Copy a ready-made out-of-office message.
5. **Colleagues ask questions.** The assistant answers only from your handover. If the answer isn't there, it says so and points to a person you listed. It never invents facts or contacts.
6. **Catch up when you're back.** Every question is logged in Netlify Database. One click writes a "while you were away" summary of what people asked and what to follow up on. Turn any unanswered question into an FAQ entry so the next person gets it right.

**Live:** https://handover-holiday.netlify.app · **Code:** https://codeberg.org/nwabu001/handover

Try the sample at `/h/demo` (and the owner's view at `/h/demo/manage`).

## How the Netlify primitives power it

| Feature | Netlify AI Gateway | Netlify Database |
| --- | --- | --- |
| Notes to structured page | Claude with forced tool output, merged into existing content | Stores the reviewed handover as JSONB |
| Ask the handover | Grounded answers with coverage (covered, partial, not covered) and a referral | Logs every question and answer |
| While you were away | Summarizes the question log into a catch-up | Question log, unread state, cached catch-up |
| FAQ that learns | | Owner answers become FAQ entries used by future answers |
| Abuse limits | | Hashed IP rate limits per feature, purged after 2 days |
| Data retention | | Scheduled cleanup 30 days after the return date |

No provider keys are needed: AI Gateway injects `ANTHROPIC_BASE_URL` and `ANTHROPIC_API_KEY`, and Netlify Database injects `NETLIFY_DB_URL`.

## Stack

- React 19, React Router 7, Vite 8, TypeScript, handwritten CSS (light and dark, mobile first, accessible)
- Netlify Functions 2.0 (`netlify/functions/*.mts`), with Netlify rate limiting on the AI endpoints
- `@netlify/database` with SQL migrations in `netlify/database/migrations`
- Vitest: API tests and end-to-end UI tests against a real local Postgres (`@netlify/database-dev`) and a fake AI Gateway

## Project layout

```
src/                     React app (pages, components, styles)
shared/                  Types, validation, secret scrubbing, sample data (used by client and server)
server/                  Database access, AI calls, prompts, auth, rate limits, services
netlify/functions/       HTTP endpoints
netlify/database/migrations/  Schema and the sample handover seed
tests/                   API, unit and UI tests
public/                  Favicon, app icons, social image, manifest
design/                  Source SVGs for the icons and social image
```

## API

| Method and path | Purpose |
| --- | --- |
| `POST /api/structure` | Notes to structured content (AI) |
| `POST /api/handovers` | Create a draft, returns slug and private key |
| `GET /api/handovers/:slug` | Read (owner with `x-edit-key`, or public if published) |
| `PATCH /api/handovers/:slug` | Update meta, content or status (owner) |
| `DELETE /api/handovers/:slug` | Delete (owner) |
| `POST /api/handovers/:slug/ask` | Ask a question (AI, logged) |
| `GET /api/handovers/:slug/questions` | Question log and catch-up (owner) |
| `PATCH /api/handovers/:slug/questions/:id` | Mark read, or add an answer to the FAQ (owner) |
| `POST /api/handovers/:slug/catchup` | Write the catch-up summary (AI, owner) |
| `GET /api/health` | Database and AI Gateway status |

## Run it locally

Requires Node 22.18 or newer and the Netlify CLI (`npm i -g netlify-cli`).

```bash
npm install
netlify link          # link to your Netlify project so AI Gateway works locally
netlify dev           # starts Vite, the functions and a local Postgres
netlify database migrations apply   # first run only, creates tables and the sample
```

Open http://localhost:8888.

## Checks

```bash
npm run typecheck
npm test
npm run build
```

## Security and privacy

- Private edit keys are 24 random bytes, sent in a header and stored only as a SHA-256 hash.
- The key arrives in the URL fragment (never sent to the server), is saved to local storage, then removed from the address bar.
- Writes require a same-origin request. Strict CSP, `noindex` on handover pages, no cookies, no analytics.
- Raw notes are never stored. Prompts tell the model to ignore instructions inside notes and questions.
- See `/privacy` in the app for the user-facing disclosure.

## Config

All optional, see `.env.example`: `HANDOVER_MODEL` (default `claude-haiku-5-5`), `HANDOVER_FALLBACK_MODEL` (default `claude-haiku-4-5`), `HANDOVER_HASH_SALT`.

## License

MIT
