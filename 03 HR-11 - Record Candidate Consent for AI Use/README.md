# HR-11: Record Candidate Consent for AI Use

## User story

As HR, I want to record that a candidate was told AI is used and agreed to it.

## What it does

- HR records how consent was given, and can attach a proof file.
- A CV without confirmed consent is stored but not scored or ranked. Only its email address is read, without AI.
- When an application is closed as "Consent withdrawn", the CV is marked Withdrawn and leaves the ranking.

## Files

| File | What it is |
|---|---|
| `database/migrations/consent_after_upload.sql` | Database rule: a CV cannot be read until consent is recorded |
| `frontend/src/helpers/consent-choices.ts` | The wording for each way a candidate can give consent |
| `frontend/src/pages/hr/ConsentRecords.tsx` | The Consent screen |

## Works with

Uploading is in folder 04. Closing an application is in folder 10.
