# Netlify Unwrapped submission: Handover

Fill in the two links after deploying (see CLAUDE_CODE_HANDOFF.md).

| Field | Answer |
| --- | --- |
| App name | Handover |
| Live URL | `https://YOUR-SITE.netlify.app` |
| Code link | `https://github.com/YOUR-GITHUB/handover` |
| Track or theme | Track 2: work tools |
| Featured primitive | Netlify AI Gateway (core), with Netlify Database |
| Team | Solo |

## One-line description

Paste your messy notes before holiday leave and Handover builds a coverage page your team can read and ask questions while you're away, then tells you what they needed when you're back.

## Short description (about 60 words)

Before you switch off for the holidays, paste everything in your head. Handover uses Claude through Netlify AI Gateway to turn it into a clear page: what's in flight, who covers it, open items, pending decisions and who to ask. Colleagues ask it questions and get answers grounded only in your handover. When you return, Netlify Database has logged every question, and one click gives you a catch-up.

## How the primitive powers the app

**Netlify AI Gateway** runs all three core features. Handover calls Claude through the gateway's injected Anthropic endpoint, with no provider keys in the code:

1. **Notes to coverage page.** Messy notes go to Claude with a forced structured-output tool, so the result always fits the page: workstreams with status and cover, prioritized open items, decisions with the owner's recommendation, contacts, risks and links. Adding more notes later merges them into the existing page instead of starting over.
2. **Ask the handover.** Colleagues' questions are answered only from the handover. Each answer is marked covered, partly covered or not covered, and when the page doesn't know, the assistant points to a real person listed on it rather than guessing.
3. **While you were away.** Claude reads the question log and writes a short catch-up with follow-ups for the owner's first day back.

**Netlify Database** is the memory that makes this work over weeks of leave: it stores each handover, logs every question and answer with read state, caches the catch-up, turns the owner's answers to unanswered questions into FAQ entries the assistant uses from then on, enforces hashed per-visitor rate limits on the AI features, and deletes everything 30 days after the return date through a scheduled function. The sample handover is seeded by a database migration so judges can try it instantly.

## What to try

1. Open `/h/demo` and ask: "Who decides on the checkout ramp?" or "Can we ship the Safari fix during the freeze?"
2. Ask something the page doesn't cover, like "What's the office Wi-Fi password?", and see it say so and suggest who to ask.
3. Open `/h/demo/manage` to see the owner's view: the question log and the "while you were away" summary.
4. Create your own at `/new` with **Use sample notes**, edit the draft, publish and share.

## Data collection disclosure

Handover has no accounts, cookies or analytics. It stores the handover pages people publish and the questions colleagues ask, sends notes and questions to Claude through Netlify AI Gateway, never stores raw notes, removes text that looks like passwords or keys, stores only hashed IP addresses for rate limits (deleted after two days), and deletes each handover 30 days after the owner's return date. The full notice is at `/privacy`.

## Originality and assets

All code, the logo, icons and the social image were made for this project. Fonts: Inter (SIL Open Font License). The sample person and company are fictional, and sample links point to example.com.
