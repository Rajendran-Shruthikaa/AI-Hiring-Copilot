# HireLens: AI-Assisted Hiring Copilot

HireLens is a web-based recruitment support system. It helps HR screen CVs against an approved skills list, with evidence for every score, while people make every hiring decision. The AI suggests and explains. It never shortlists, rejects or hires anyone.

## Academic Project

- Institution: APIIT Sri Lanka
- Module: COMP50074 - Professional Practice and Project Management
- Project Type: Group Software Development Project
- Development Phases: Sprint 1.1 (core screening) and Sprint 1.2 (the rest of the hiring process)

## What the system does

Staff sign in with one of four roles. Candidates do not have accounts, and the system sends no email: HR passes each message on and confirms it in the app.

| Role | What they do |
|---|---|
| **HR recruiter** | Creates positions, approves the skills list, records candidate consent, uploads CVs, reviews scores and evidence, ranks and shortlists, books interviews, moves candidates through stages and drafts outcome messages. |
| **Interviewer** | Marks free times, uses a tailored question pack, scores candidates against a shared rubric and approves an AI summary of the interview notes. |
| **Hiring manager** | Sees their own positions, compares shortlisted candidates side by side and records the final decision with a written reason. |
| **Management** | Views the pipeline and time-to-hire dashboard and exports reports without names or CV details. |

### The hiring process, end to end

1. **Position and skills list.** HR pastes a job description and gets a suggested list of must-have and nice-to-have skills. HR edits it and approves it. A later change is approved again as a new version.
2. **Consent and upload.** HR records how candidates agreed to AI-assisted reading, then uploads CVs in bulk (up to 500). CVs still waiting for consent are stored but not read. A progress screen shows each file's status.
3. **Safe reading.** PDFs, Word files and scans (OCR) are read. Hidden text and instructions aimed at the AI are removed and flagged for HR. Flagged CVs are never rejected automatically.
4. **Blind scoring with evidence.** Each CV becomes a structured profile and is scored against the approved list. Every skill is marked met, partly met or not found, with a quote from the CV. Names, gender, age, photos and universities are hidden. HR can review and correct what was read.
5. **Ranking and shortlisting.** Candidates are ranked by score. HR ticks who to shortlist, and identities are shown only after shortlisting. After a skills list change, HR starts re-scoring from the ranking page.
6. **Interviews.** HR books an interview with an available interviewer. The interviewer gets a question pack built from the CV gaps, scores against the shared rubric and approves an AI summary of the notes. Personal questions and comments are blocked.
7. **Decision.** The hiring manager compares candidates, sees every interviewer's scores and approved summaries, and records the final decision with a reason. HR drafts respectful outcome messages for each stage.
8. **Privacy and reports.** CVs are deleted automatically when the retention period ends, unless the candidate agrees to a longer period. Management sees a pipeline dashboard and can export reports. An audit log records who did what, and when.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | NestJS, Node.js, TypeScript |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth, with roles |
| File Storage | Supabase Storage (private) |
| Generative AI | Google Gemini API |
| PDF Processing | PDF.js |
| DOCX Processing | Mammoth |
| OCR | Tesseract.js |
| Hosting | Vercel |
| Version Control | Git and GitHub |

## System Architecture

The React frontend talks to the NestJS backend through REST endpoints. The backend handles sign-in, role checks, business rules, CV reading and the AI calls. Supabase provides the database, sign-in and private CV storage. Google Gemini is optional and is used for the skills list suggestion, CV reading, interview questions, interview summaries and message wording. If the AI is off or fails, built-in rules and templates are used instead.

## Project Structure

The finished app is organised by feature. Each numbered folder holds the backend and frontend files for one backlog story. Folder 01 also holds the shared parts and the `package.json` that builds and runs all the folders together, so all 17 folders are needed.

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

The top-level `backend/`, `frontend/` and `database/` folders are the original Sprint 1.1 prototype. They are kept as the Sprint 1.1 baseline. The combined app is built from the numbered folders.

## Installation and Local Setup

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

Create a file named `.env` in the `01 Sprint 1.1 fixes, shared files and app setup` folder, using `backend/.env.example` in that folder as a guide. Ask a teammate for the keys privately. **Never commit `.env`.**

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

```bash
cd "01 Sprint 1.1 fixes, shared files and app setup"
npm install
```

Start the server and the website in two separate terminals, both in that folder:

```bash
npm run server
```

```bash
npm run website
```

Open http://localhost:5173. Keep both terminals running. In Windows PowerShell, use `npm.cmd` if `npm` is blocked.

### Hosting on Vercel

One Vercel project serves both the website and the server. Import the repository with these settings:

| Setting | Value |
|---|---|
| Framework Preset | Other |
| Root Directory | the repository root |
| Build Command | `node "01 Sprint 1.1 fixes, shared files and app setup/host-on-vercel.js"` |
| Install Command | `echo ok` |

Add `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SECRET_KEY`, `GEMINI_API_KEY`, `GEMINI_MODEL` and `AI_CV_EXTRACTION_ENABLED` as Environment Variables before deploying.

### Signing in

Choose the tab that matches the account's role and use an `@surge.global` email. Ask the person who set up the database for the login details. Users are signed out after 30 minutes without activity.

## Implemented Features

| Story | Feature | Sprint |
|---|---|---|
| SYS-01 | Login with a role, sign-out after inactivity | 1 |
| SYS-01b | Roles for interviewers, hiring managers and management | 1 |
| SYS-02 | Audit log | 1 |
| HR-01 | Create a position and generate requirements | 1 |
| HR-02 | Approve the skills list and handle later changes (versioning) | 1 |
| HR-11 | Candidate consent for AI use (source, optional proof, Confirmed / Pending / Withdrawn) | 1 |
| HR-10 | Bulk CV upload | 1 |
| HR-10b | Bulk upload progress screen | 1 |
| HR-05 | Hidden-text defence | 1 |
| HR-03 | Structured profile and scoring with evidence | 1 |
| HR-06 | Blind screening | 1 |
| HR-04 | Ranking and manual shortlisting | 1 |
| HR-14 | Review and correct parsed CVs | 1 |
| INT-01 | Tailored interview question pack | 1 |
| INT-02 | Score against a shared rubric | 1 |
| INT-03 | AI summary of interview notes | 1 |
| HR-07 | Move candidates through stages and book interviews | 1 |
| HM-01 | Compare shortlisted candidates | 1 |
| HM-02 | Record the final decision | 1 |
| HR-08 | Respectful outcome messages | 1 |
| HR-15 | Automatic deletion after the retention period | 1 |
| HR-16 | Extend retention with the candidate's agreement | 1 |
| MGT-01 | Pipeline and time-to-hire dashboard | 1 |
| MGT-02 | Export reports | 1 |
| HR-13 | Re-score after the skills list changes (HR starts it from the ranking page) | 2 |

Two points to know:

- Interview notes are optional. INT-02 asks for a note on every score; the team chose to require the five scores only.
- Re-scoring never starts by itself. HR starts it from the ranking page.

### Planned and not built yet

- HR-09: validate the AI ranking against experienced recruiters (Sprint 2).
- HR-17: multiple interview rounds (Sprint 2).
- HR-18: automated candidate emails (Could Have).
- The non-functional stories, such as automated testing, fairness testing and security hardening.

HR-12 (candidate data requests) is not part of this version. Candidates have no accounts, so a data request or withdrawal is handled by HR outside the system. HR then closes the application and records the consent withdrawal.

## Testing

Testing so far has been manual and covered sign-in and roles, positions and skills list approval, consent, CV reading (PDF, Word and scans), hidden-text defence, blind screening, scoring, ranking, interviews, decisions, messages, retention and reports. Automated tests are planned. Run `npm run build` in folder 01 to check that a change builds.

## Responsible AI Principles

- AI-generated skills lists need human approval before any CV is scored.
- Identity details are removed from CV text before the AI reads it. The removal is rule-based, so test it with fictional CVs and do not treat it as guaranteed.
- Every score shows evidence found in the CV, and AI-written content is labelled.
- Candidates are ranked, but only a person shortlists, rejects or hires.
- AI-assisted reading needs the candidate's consent, and CVs without consent are not read.
- Suspicious document content is flagged for human review, never rejected automatically.
- Personal characteristics are blocked in interview questions and comments.
- Every important action is written to the audit log.

## Known Limitations

- Hidden-text detection does not cover every possible way of hiding text.
- OCR accuracy depends on document quality, and OCR is set up for English.
- AI-generated information can be wrong, so evidence needs human checking.
- Removing identity details before the AI reads a CV is rule-based and not guaranteed.
- The repository has no full database export, so a new Supabase project cannot be built from it alone.
- Automated tests and a full security review are still to do.

## Project Status

Sprints 1.1 and 1.2 are built and hosted on Vercel. Manual testing is done. Sprint 2 work is listed under "Planned and not built yet".

Developed as part of an academic group software development project at APIIT Sri Lanka.
