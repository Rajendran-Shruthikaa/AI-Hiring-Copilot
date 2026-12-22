# HR-08: Respectful Outcome Messages

## User story

As HR, I want ready-made, respectful outcome messages.

## What it does

- Wording for offer, not chosen, not shortlisted, withdrew, position filled and consent withdrawn.
- HR can edit a message or ask the AI to change its tone.
- The system sends no email. HR tells the candidate, then confirms it, with 30 seconds to undo.
- A message that mentions scores, rankings or AI cannot be confirmed.

## Files

| File | What it is |
|---|---|
| `backend/src/messages/candidate-messages.controller.ts` | Receives requests from the Messages screen |
| `backend/src/messages/candidate-messages.service.ts` | Drafts, checks and records messages to candidates |
| `backend/src/messages/standard-message-wording.ts` | The ready-made wording for each kind of message |
| `frontend/src/pages/hr/CandidateMessages.tsx` | The Messages screen |

## Works with

The AI is in folder 01.
