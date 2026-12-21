# HR-16: Extend Retention With Candidate Agreement

## User story

As HR, I want to keep a CV longer only with the candidate's agreement.

## What it does

- Data is kept for 12 months by default.
- With the candidate's agreement it can be extended by 6 months at a time, up to 24 months in total.
- HR can place a hold for a dispute, legal claim or investigation.

## Files

| File | What it is |
|---|---|
| `backend/src/privacy/data-retention.service.ts` | Works out how long data is kept and deletes what is past its date |
| `frontend/src/pages/hr/DataRetention.tsx` | The Retention screen |

## Works with

The deleting itself is in folder 14.
