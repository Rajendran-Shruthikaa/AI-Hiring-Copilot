# SYS-01b: Roles for Interviewers, Hiring Managers & Management

## User story

As HR, I want each staff member to have a role, so that they only see what they are allowed to.

## What it does

- HR adds staff and gives them a role: HR, Interviewer, Hiring manager or Management.
- Interviewers and hiring managers are assigned to positions.
- Accounts can be suspended.

## Files

| File | What it is |
|---|---|
| `backend/src/position-team/position-staff.controller.ts` | Receives requests about who works on each position |
| `backend/src/position-team/position-staff.service.ts` | Saves which interviewer or hiring manager works on which position |
| `backend/src/staff-accounts/staff-accounts.controller.ts` | Receives requests from the Team and roles screen |
| `backend/src/staff-accounts/staff-accounts.service.ts` | Adds staff, sets their roles and suspends accounts |
| `frontend/src/pages/hr/TeamAndRoles.tsx` | The Team and roles screen (HR) |

## Works with

Sign-in and role checks are in folder 01.
