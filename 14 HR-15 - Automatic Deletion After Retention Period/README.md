# HR-15: Automatic Deletion After Retention Period

## User story

As HR, I want CVs deleted automatically when their retention period ends.

## What it does

- The CV file, profile, scores and messages are deleted.
- CVs still waiting for consent are deleted after 14 days by default.
- Audit log entries are kept.

## Files

| File | What it is |
|---|---|
| `backend/src/governance/daily-job.controller.ts` | The once-a-day job on the hosted website |
| `backend/src/privacy/candidate-data-deletion.service.ts` | Deletes a candidate's CV, scores, interview records and messages |
| `frontend/src/pages/hr/FairnessAndPrivacy.tsx` | The AI-use notice and retention rules screen |

## Works with

The rules for when data is due are in folder 15 (data-retention.service.ts).
