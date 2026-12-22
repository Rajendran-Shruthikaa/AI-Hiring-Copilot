# AI-Assisted Hiring Copilot

## Project Overview

AI-Assisted Hiring Copilot is a web-based recruitment support system designed to assist HR professionals with candidate screening, CV analysis, job requirement generation and evidence-based candidate comparison.

The system supports responsible AI-assisted recruitment while maintaining human oversight over final hiring decisions.

## Academic Project

- Institution: APIIT Sri Lanka
- Module: COMP50074 — Professional Practice and Project Management
- Development Phase: Sprint 1.1
- Project Type: Group Software Development Project

## Project Objectives

- Reduce manual CV screening workload.
- Assist HR professionals in generating job requirements.
- Extract structured information from candidate CVs.
- Identify potentially suspicious document content.
- Support anonymised candidate screening.
- Maintain human control over recruitment decisions.
- Provide accountability through audit logging.

## Core Features

### HR Dashboard

- Secure HR authentication.
- Job position creation and management.
- AI-assisted job requirement generation.
- Manual job requirement approval.
- Blind candidate screening.
- Requirement-based evidence matching.
- Candidate comparison.
- Manual shortlisting and application status management.
- Document security warnings.

### Candidate Dashboard

- Secure candidate authentication.
- View approved job positions.
- Submit job applications.
- Provide consent for AI-assisted CV processing.
- Upload PDF and DOCX CV documents.
- View extracted skills and structured information.
- View CV processing results.
- Monitor application status.

### CV Processing

- PDF text extraction.
- DOCX text extraction.
- Optical Character Recognition for scanned PDF documents.
- Prototype hidden-text detection.
- Suspicious instruction detection.
- Skill extraction.
- Optional AI-assisted structured profile extraction.
- Requirement matching and supporting evidence.

### Security and Privacy

- Role-based access control.
- Supabase Authentication.
- Row Level Security.
- Private CV storage.
- Candidate AI consent enforcement.
- Controlled anonymised screening summaries.
- Human review requirements.
- Audit logging.
- Environment-based credential management.

## Technology Stack

| Component | Technology |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | NestJS, Node.js, TypeScript |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| File Storage | Supabase Storage |
| Generative AI | Google Gemini API |
| PDF Processing | PDF.js |
| DOCX Processing | Mammoth |
| OCR | Tesseract.js |
| Version Control | Git and GitHub |

## System Architecture

The application follows a client-server architecture.

The React frontend communicates with the NestJS backend through REST API endpoints.

The backend manages authentication, authorisation, business logic, document processing and AI integration.

Supabase provides database services, authentication and private document storage.

Google Gemini provides AI-assisted requirement generation and optional structured CV extraction.

## Project Structure

- `backend/` — NestJS backend application.
- `frontend/` — React frontend application.
- `database/` — Database architecture and security documentation.
- `supabase/` — Supabase CLI configuration.
- `README.md` — Main project documentation.
- `.gitignore` — Git exclusion configuration.

## Installation and Local Setup

### Prerequisites

- Node.js
- npm
- Git
- A configured Supabase project
- Google Gemini API credentials

### Backend Setup

Navigate to the backend directory:

```bash
cd backend
npm install
```

Create a `.env` file using `backend/.env.example` as the configuration template.

Configure the required Supabase and Gemini credentials.

Build and start the backend:

```bash
npm run build
npm start
```

The backend runs on port 3000 by default.

### Frontend Setup

Open a separate terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local URL displayed by Vite, normally:

http://localhost:5173

Both the frontend and backend must remain running during local development.

### Windows PowerShell

If PowerShell blocks npm script execution, use `npm.cmd` instead of `npm`.

## Environment Variables

| Variable | Purpose |
|---|---|
| PORT | Backend server port |
| SUPABASE_URL | Supabase project URL |
| SUPABASE_KEY | Supabase publishable key |
| SUPABASE_SECRET_KEY | Server-side Supabase secret key |
| GEMINI_API_KEY | Google Gemini API credential |
| GEMINI_MODEL | Configured Gemini model |
| AI_CV_EXTRACTION_ENABLED | Enables optional AI CV extraction |

Actual credentials must never be committed to GitHub.

External AI CV extraction is disabled by default in the environment template and should only be enabled for approved fictional test data during prototype development.

## Database Configuration

The existing application uses a configured Supabase PostgreSQL database.

Further information about database tables, relationships, functions, permissions and security controls is available in `database/README.md`.

A complete executable database schema export is not currently included. Additional database setup is required when recreating the project in a new Supabase environment.

## Sprint 1.1 Implementation

| Story ID | Feature | Status |
|---|---|---|
| TECH-01 | Project setup and CV parsing | Implemented |
| SYS-01 | HR and candidate authentication | Implemented |
| HR-01 | Position creation and AI requirement generation | Implemented |
| HR-02 | Human approval of requirements | Implemented |
| CAN-01 | CV upload and OCR | Prototype implemented |
| HR-05 | Hidden-text detection | Prototype implemented |
| HR-03 | Structured profiles and evidence matching | Implemented |
| HR-06 | Blind screening | Implemented |
| HR-04 | Candidate comparison and manual shortlisting | Implemented |
| SYS-02 | Audit logging | Implemented |

Implementation status represents prototype development and does not imply formal acceptance or production readiness.

## Testing

Manual functional and security testing was conducted during Sprint 1.1.

Testing covered:

- HR and candidate authentication.
- Position creation and requirement approval.
- AI-assisted requirement generation.
- Candidate applications and consent.
- PDF and DOCX CV processing.
- Scanned PDF OCR.
- Prototype hidden-text detection.
- Structured profile extraction.
- Requirement matching.
- Blind screening.
- Candidate comparison.
- Manual shortlisting.
- Database security permissions.
- Application regression testing.

Frontend and backend production builds were completed successfully.

Automated testing and further security validation are planned for subsequent development.

## Responsible AI Principles

The system is designed to assist HR professionals rather than replace human recruitment decisions.

- AI-generated requirements require human approval.
- Extracted information and evidence require human verification.
- Candidate comparisons are based on recorded requirement coverage.
- The application does not automatically make final hiring decisions.
- AI-assisted CV processing requires candidate consent.
- Suspicious document content is flagged for human review.

## Known Limitations

- Hidden-text detection does not cover every possible concealment technique.
- DOCX hidden-text detection requires further development.
- OCR accuracy depends on document quality.
- Current OCR processing is configured for English.
- AI-generated information may contain inaccuracies.
- Candidate evidence requires independent human verification.
- Production privacy and security safeguards require further validation.
- Full database schema reproducibility remains outstanding.
- Public deployment and deployed environment testing remain outstanding.

## Future Development

Potential Sprint 2 improvements include:

- Automated functional and integration testing.
- Enhanced hidden-text detection.
- Improved evidence validation.
- Further privacy and security controls.
- Improved error handling.
- User interface refinements.
- Deployment and operational improvements.

## Project Status

Sprint 1.1 — Functional local prototype with manual testing completed and further deployment and validation pending.

Developed as part of an academic group software development project at APIIT Sri Lanka.
