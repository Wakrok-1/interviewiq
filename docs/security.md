# Security audit, 28 December 2026

All server code, the login, the browser code, the packages and the whole git history (24 commits).
Attacks ran on a local copy. The live site and database were not touched.

## Already good

- 69 of 69 attacks on the server were refused: other websites, strange input, too long texts, and login links that lead to another site.
- No secret key in the code or the history. 0 known problems in the packages.
- Every text from the AI is shown as plain text, so it cannot run anything.
- The resume file stays in the browser. Email and phone number are taken out of its text before the interviewer AI sees it.

## Fixed on `feature/security-audit`

| Level | Problem | Fix |
| --- | --- | --- |
| Medium | When the AI refused a request, the first 500 characters of its error went to the server log. They can repeat what somebody said | Only the short error code |
| Low | No protection headers: the site could be shown inside a fake page, and code from any address could load | Headers in `next.config.ts` |

When the version of `@mediapipe/tasks-vision` changes, change it in `components/CameraFeed.tsx` and in `next.config.ts`, or the camera check stops.

## Look at once in Supabase

- `custom_questions` must have row level security switched on. The README has the right rule, but only the live database can show that it was used.
- The request limit is counted by each copy of the server until `supabase/interviewiq.sql` is run and `SUPABASE_SECRET_KEY` is set.
