# HM-01: Compare Shortlisted Candidates

## User story

As a hiring manager, I want shortlisted candidates side by side.

## What it does

- Up to four candidates, with score, evidence, interview scores and approved summaries.
- Candidates with unfinished interviews are marked incomplete.
- Hiring managers see only their own positions.

## Files

| File | What it is |
|---|---|
| `backend/src/hiring/compare-and-decide.controller.ts` | Receives requests from the hiring manager's screens (HM-01 and HM-02) |
| `backend/src/hiring/compare-and-decide.service.ts` | Builds the comparison and saves each decision (HM-01 and HM-02) |
| `frontend/src/pages/hiring-manager/CompareCandidates.tsx` | The side-by-side comparison screen, with the decision pop-up |

## Works with

Recording the decision is shown in folder 12.
