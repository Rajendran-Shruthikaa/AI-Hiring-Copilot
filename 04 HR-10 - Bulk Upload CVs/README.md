# HR-10: Bulk Upload CVs

## User story

As HR, I want to upload many CVs into a position at once.

## What it does

- Up to 500 files at a time: PDF, Word (.docx), text, JPG and PNG.
- Each file can be up to 10 MB (4 MB on a hosted website).
- Scanned and image CVs are read with OCR.
- The email address is filled in from the CV, and a duplicate is flagged.
- HR records where candidates heard about the job and how they gave consent.

## Files

| File | What it is |
|---|---|
| `backend/src/intake/cv-needs-checking.ts` | Decides when HR should check a CV by eye |
| `backend/src/intake/cv-upload.controller.ts` | Receives requests from the upload, consent and progress screens |
| `backend/src/intake/cv-upload.service.ts` | Takes uploaded CVs, queues them, then reads and scores them |
| `frontend/src/pages/hr/UploadCvs.tsx` | The Upload CVs screen |

## Works with

Consent is in folder 03, the progress screen in folder 05 and the CV reader in folder 01.
