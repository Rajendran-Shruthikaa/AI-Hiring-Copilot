# INT-01: Tailored Interview Question Pack

## User story

As an interviewer, I want questions aimed at each candidate's CV gaps.

## What it does

- A question pack can be made for any shortlisted candidate.
- Everyone for the same role gets the same core questions.
- Interviewers can add, edit, replace and remove the candidate-specific questions.
- If AI help is off or fails, ready-made questions are used.

## Files

| File | What it is |
|---|---|
| `backend/src/interviews/interview-feedback.controller.ts` | Receives requests from the interviewer screens (INT-01, INT-02 and INT-03) |
| `backend/src/interviews/interview-feedback.service.ts` | Question packs, score sheets and summaries (INT-01, INT-02 and INT-03) |
| `frontend/src/pages/interviewer/InterviewQuestions.tsx` | The interview question pack screen |
| `frontend/src/pages/interviewer/MyInterviews.tsx` | The interviewer's home screen |

## Works with

The score sheet is in folder 08, the summary in folder 09 and the AI in folder 01.
