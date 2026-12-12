# Deploying Handover with Claude Code

This guide takes the Handover code from the zip to a live, public Netlify site that uses Netlify AI Gateway and Netlify Database. It takes about 15 minutes.

The contest deadline is **December 14, 2026 at 11:59 PM Pacific time** (Tuesday December 15 at 8:59 AM in Lagos). Deploy well before then, and don't publish new production deploys after the deadline.

## Before you start

- A Netlify account on a **credit-based plan** (the Free plan works). AI Gateway and Netlify Database are only available on credit-based plans.
- A GitHub account.
- On your computer: Node.js 22.18 or newer, git, the GitHub CLI (`gh`), the Netlify CLI version 26 or newer (`npm i -g netlify-cli`), and Claude Code.
- Signed in: `gh auth login` and `netlify login`.

## Steps

### 1. Unzip and install

```bash
unzip handover.zip
cd handover
npm install
```

### 2. Check that everything passes

```bash
npm run typecheck
npm test        # 44 tests: API, unit, and UI flows against a local Postgres
npm run build
```

If `npm test` can't start the local database on your machine, the build still works; note it and carry on.

### 3. Put it on GitHub

```bash
git init -b main
git add -A
git commit -m "Handover: holiday handover pages with AI Gateway and Netlify Database"
gh repo create handover --public --source=. --push
```

The contest asks for a public code link, so the repo is public. Check `git status` first: there should be no `.env` file committed (`.gitignore` excludes them).

### 4. Create the Netlify project and connect the repo

```bash
netlify init
```

Choose **Create & configure a new project**, pick your team, give it a site name (for example `handover-app`, which becomes `handover-app.netlify.app`), and accept the build settings that come from `netlify.toml` (build command `npm run build`, publish directory `dist`). Let it connect to the GitHub repo so every push deploys.

You can do the same in the Netlify dashboard instead: **Add new project → Import an existing project → GitHub → handover**.

### 5. Deploy to production

Pushing to `main` (or the import in step 4) starts a production deploy. If it didn't, run:

```bash
netlify deploy --prod --build
```

During this first deploy Netlify:

- **Provisions Netlify Database** automatically, because the project uses `@netlify/database` and has migrations in `netlify/database/migrations`. It then applies the two migrations: the schema and the sample handover.
- **Activates AI Gateway.** AI Gateway turns on once a project has at least one production deploy. It then injects `ANTHROPIC_BASE_URL` and `ANTHROPIC_API_KEY` into the functions.

Do **not** add your own `ANTHROPIC_API_KEY` or `NETLIFY_DB_URL` environment variables.

### 6. Redeploy once

Because AI Gateway activates after the first production deploy, trigger one more so the functions pick it up for sure:

```bash
netlify deploy --prod --build
```

(or **Deploys → Trigger deploy → Deploy project** in the dashboard).

### 7. Check it works

Replace `YOUR-SITE` with your site name.

1. Open `https://YOUR-SITE.netlify.app/api/health`. You should see `"ok": true`, `"database": "ok"` and `"aiGateway": "configured"`.
   - `database: unreachable` or `missing sample data`: open **Data & Storage → Database** in the project. If no database is listed, choose **Create a database manually**, then redeploy. Run `netlify database status` to see applied migrations.
   - `aiGateway: missing`: make sure the project has had a production deploy, the team is on a credit-based plan, and AI features aren't turned off in the team settings. Then redeploy.
2. Open `/h/demo`. The sample handover for Maya Okafor appears. Ask it "Who decides on the checkout ramp?" and you should get an answer that names Daniel Reyes.
3. Open `/h/demo/manage`. The owner's view shows the question log and the catch-up summary, read-only.
4. Open `/new`, press **Use sample notes**, fill in a name and a return date, and press **Build my handover**. You should land in the editor with a draft. Publish it from the Share tab, open the public link in a private window and ask it a question. Then go back to the Questions tab and press **Write my catch-up**.
5. Open the home page on your phone to check the layout.
6. Delete your test handover from the Share tab when you're done.

### 8. Submit

Use `SUBMISSION.md` for the form text. You'll need the live URL from step 7 and the GitHub repo URL from step 3.

## Ready-to-paste prompt for Claude Code

Open a terminal in the unzipped `handover` folder, start Claude Code, and paste this:

```text
This folder is "Handover", a finished Vite + React app with Netlify Functions, Netlify Database migrations and Netlify AI Gateway calls. Please deploy it for me as a new public Netlify project. Follow CLAUDE_CODE_HANDOFF.md in this folder step by step:

1. Run npm install, npm run typecheck, npm test and npm run build. Report any failures before going further. Don't change application code unless a step fails, and if you do, explain the change.
2. Create a new public GitHub repo called "handover" under my account with gh, commit everything (make sure no .env file or secrets are committed) and push to main.
3. Create a new Netlify project with the Netlify CLI, connected to that GitHub repo, using the settings in netlify.toml. Ask me which Netlify team and site name to use before creating it.
4. Deploy to production. Then trigger one more production deploy so AI Gateway is active for the functions. Don't set ANTHROPIC_API_KEY or NETLIFY_DB_URL yourself.
5. Verify: fetch /api/health and confirm ok is true, database is "ok" and aiGateway is "configured". Fetch /api/handovers/demo and confirm it returns the sample. POST to /api/handovers/demo/ask with {"question":"Who decides on the checkout ramp?","asker":"","history":[]} and show me the answer. If something fails, use netlify database status and the deploy logs to fix it, following the troubleshooting notes in the guide.
6. Tell me the live URL and the GitHub repo URL when everything works.

Ask me before anything that costs money or changes my account settings.
```

## After the deadline

Keep the site and repo public and running through December 31, 2026. Don't push new production deploys after the submission deadline. If you need to fix something, ask the organizers first.

## Costs

AI Gateway and the database use Netlify credits. Handover uses a fast, low-cost Claude model and rate limits every AI feature per visitor and per handover, so normal judging traffic should stay small. You can watch usage under **Team → Usage** in Netlify.
