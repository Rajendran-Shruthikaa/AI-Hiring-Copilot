# HR-07: Move Candidates Through Stages

## User story

As HR, I want to move candidates through hiring stages and track progress.

## What it does

- Stages: Applied, Screened, Shortlisted, Interview, Manager review, Offer, Hired and Closed.
- Every move is saved with the user's name and date.
- Invalid moves show a warning, and closing needs a reason.
- Interviews are booked only in times the interviewer has marked as free.

## Files

| File | What it is |
|---|---|
| `backend/src/pipeline/stages-and-booking.controller.ts` | Receives requests about stages and interview booking |
| `backend/src/pipeline/stages-and-booking.service.ts` | Saves each candidate's stage, every move and interviewers' free times |
| `database/migrations/interviewer_availability.sql` | Database table for interviewers' free times |
| `frontend/src/pages/hr/BookInterview.tsx` | The screen for booking an interview |
| `frontend/src/pages/hr/CandidateRecord.tsx` | One candidate's record: stage, history and scores |
| `frontend/src/pages/hr/HiringStagesBoard.tsx` | The board showing candidates in each stage |
| `frontend/src/pages/interviewer/MyAvailability.tsx` | Where an interviewer ticks the times they are free |

## Works with

Positions and shortlisting are in folder 01.
