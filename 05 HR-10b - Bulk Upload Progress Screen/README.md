# HR-10b: Bulk Upload Progress Screen

## User story

As HR, I want to see how far a bulk upload has got.

## What it does

- Shows which CVs are waiting, being read or finished.
- A CV that failed can be tried again.

## Files

| File | What it is |
|---|---|
| `frontend/src/pages/hr/UploadProgress.tsx` | The CV reading progress screen |

## Works with

The server code for the queue is in folder 04 (cv-upload.service.ts).
