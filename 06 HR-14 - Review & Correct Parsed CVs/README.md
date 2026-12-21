# HR-14: Review & Correct Parsed CVs

## User story

As HR, I want to correct what was read from a CV, so that candidates are not scored on mistakes.

## What it does

- HR can check and correct skills, projects and experience.
- Evidence from the CV is shown beside each requirement.

## Files

| File | What it is |
|---|---|
| `backend/src/intake/candidate-records.service.ts` | Candidate details, notes and corrections |
| `frontend/src/pages/hr/candidate/CorrectCvDetails.tsx` | The screen for correcting what was read from a CV |

## Works with

Reading and scoring CVs is in folder 01.
