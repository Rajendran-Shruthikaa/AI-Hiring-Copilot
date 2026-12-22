# HireLens: AI-Assisted Hiring Copilot

A recruitment support system that helps HR screen CVs with evidence, while people make every decision.

## Academic Project

- Institution: APIIT Sri Lanka
- Module: COMP50074 — Professional Practice and Project Management
- Development Phase: Sprint 1.2
- Project Type: Group Software Development Project

## What it does

Staff sign in with one of four roles: **HR**, **Interviewer**, **Hiring manager** or **Management**. Candidates do not have accounts, and the system sends no email.

- HR creates a position, gets a suggested skills list from the job description and approves it.
- HR records how candidates gave consent, then uploads CVs in bulk. CVs still waiting for consent are stored but not scored.
- Hidden or manipulative text is detected and flagged. Flagged CVs are never rejected automatically.
- CVs are scored against the approved list with evidence, during blind screening.
- HR ranks and shortlists. The AI never shortlists, rejects or hires.
- Interviews, decisions, messages, retention and reports follow.

## Technology

| Part | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | NestJS, Node.js, TypeScript |
| Database, sign-in, file storage | Supabase |
| AI | Google Gemini API |
| CV reading | PDF.js, Mammoth, Tesseract.js (OCR) |

## Project structure

The app is organised by feature. Each numbered folder holds its own `backend/` and `frontend/` files.

| Folder | Story | Feature |
|---|---|---|
| 01 | Sprint 1.1 | Fixes to Sprint 1.1, shared files and app setup |
| 02 | SYS-01b | Roles for Interviewers, Hiring Managers & Management |
| 03 | HR-11 | Record Candidate Consent for AI Use |
| 04 | HR-10 | Bulk Upload CVs |
| 05 | HR-10b | Bulk Upload Progress Screen |
| 06 | HR-14 | Review & Correct Parsed CVs |
| 07 | INT-01 | Tailored Interview Question Pack |
| 08 | INT-02 | Score Against a Shared Rubric |
| 09 | INT-03 | AI Summary of Interview Notes |
| 10 | HR-07 | Move Candidates Through Stages |
| 11 | HM-01 | Compare Shortlisted Candidates |
| 12 | HM-02 | Record the Final Decision |
| 13 | HR-08 | Respectful Outcome Messages |
| 14 | HR-15 | Automatic Deletion After Retention Period |
| 15 | HR-16 | Extend Retention With Candidate Agreement |
| 16 | MGT-01 | Pipeline & Time-to-Hire Dashboard |
| 17 | MGT-02 | Export Reports |

`package.json` in folder 01 builds and runs all of them together, so all 17 folders are needed.

### In this folder (01)

- Sign-in, positions and skills lists, CV reading and scoring, hidden-text checks, blind screening, ranking and the audit log.
- Shared parts: the database connection, the AI (`backend/src/artificial-intelligence`), the menu, buttons and styles.
- Database scripts (`database/migrations`) and screen notes (`docs`).

## Setup

You need Node.js, npm, Git and access to the team's Supabase project. This repository does not include a full database export, so a brand new Supabase project cannot be built from it alone.

### 1. Database

On a database that does not have them yet, run these in the Supabase SQL Editor, in this order:

1. `01 Sprint 1.1 fixes, shared files and app setup/database/migrations/sprint_1_2.sql`
2. `01 Sprint 1.1 fixes, shared files and app setup/database/migrations/sprint_1_2_hirelens.sql`
3. `01 Sprint 1.1 fixes, shared files and app setup/database/migrations/design_guide_v3.sql`
4. `03 HR-11 - Record Candidate Consent for AI Use/database/migrations/consent_after_upload.sql`
5. `10 HR-07 - Move Candidates Through Stages/database/migrations/interviewer_availability.sql`
6. `01 Sprint 1.1 fixes, shared files and app setup/database/migrations/audit_log_protection.sql`

### 2. Settings

Create a file named `.env` in the `01 Sprint 1.1 fixes, shared files and app setup` folder. Ask a teammate for the keys privately. **Never commit `.env`.**

| Variable | Purpose |
|---|---|
| `PORT` | Server port (3000) |
| `SUPABASE_URL` | Supabase project address |
| `SUPABASE_KEY` | Publishable key |
| `SUPABASE_SECRET_KEY` | Secret server key |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Gemini access |
| `AI_CV_EXTRACTION_ENABLED` | `true` to let AI read CVs (identity details are removed first). Use fictional CVs only. |
| `AI_INTERVIEW_ASSIST_ENABLED` | AI help for interview questions and summaries |
| `DATA_RETENTION_MONTHS`, `RETENTION_JOB_ENABLED` | Automatic deletion |

### 3. Install and run

Open a terminal in the `01 Sprint 1.1 fixes, shared files and app setup` folder:

```bash
cd "01 Sprint 1.1 fixes, shared files and app setup"
npm install
```

Then start the server and the website in two separate terminals, both in that folder:

```bash
npm run server
```

```bash
npm run website
```

Open http://localhost:5173. Keep both terminals running. In Windows PowerShell, use `npm.cmd` if `npm` is blocked.

## Hosting on Vercel

One Vercel project serves both the website and the server. The owner of this repository imports it with these settings:

| Setting | Value |
|---|---|
| Framework Preset | Other |
| Root Directory | leave as the repository root |
| Build Command | `node "01 Sprint 1.1 fixes, shared files and app setup/host-on-vercel.js"` |
| Install Command | `echo ok` |

Add these Environment Variables before deploying: `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` and `AI_CV_EXTRACTION_ENABLED`.

`host-on-vercel.js` builds the app for the web, and `hosted-server.js` answers the `/api` addresses there.

## Signing in

Choose the tab that matches the account's role and use an `@surge.global` email. Ask the person who set up the database for the login details. Users are signed out after 30 minutes without activity.

## Testing

Testing so far has been manual. Automated tests are not included yet. Run `npm run build` in folder 01 to check that a change builds.

## Responsible AI

- AI-generated requirements need human approval.
- Identity details are removed from CV text before the AI reads it. The removal is rule-based, so test it with fictional CVs and do not treat it as guaranteed.
- Evidence must be found in the CV.
- No shortlisting, rejection or hiring happens without a person.
