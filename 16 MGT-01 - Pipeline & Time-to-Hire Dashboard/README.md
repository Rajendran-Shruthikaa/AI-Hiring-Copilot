# MGT-01: Pipeline & Time-to-Hire Dashboard

## User story

As a manager, I want to see time-to-hire and pipeline numbers.

## What it does

- Shows time-to-hire, candidates at each stage and source of hire.
- Can be filtered by date and position.
- Shows totals only, never individual CVs.

## Files

| File | What it is |
|---|---|
| `backend/src/reports/dashboard-and-reports.controller.ts` | Receives requests for dashboard numbers and reports (MGT-01 and MGT-02) |
| `backend/src/reports/dashboard-and-reports.service.ts` | Works out the totals and builds the reports (MGT-01 and MGT-02) |
| `frontend/src/pages/management/ManagementDashboard.tsx` | The management dashboard screen |

## Works with

Exporting is in folder 17.
