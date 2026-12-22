# MGT-02: Export Reports

## User story

As a manager, I want to export reports and share them.

## What it does

- Reports download as PDF or CSV.
- Sections: time-to-hire, pipeline funnel, source of hire and interviewer scoring consistency.
- No names, CV content or individual scores are included, and each export is logged.

## Files

| File | What it is |
|---|---|
| `frontend/src/helpers/download-a-file.ts` | Saves a file sent by the server |
| `frontend/src/pages/shared/ExportPopup.tsx` | The Export pop-up: choose PDF or CSV and what to include |

## Works with

The server code is in folder 16 (dashboard-and-reports).
