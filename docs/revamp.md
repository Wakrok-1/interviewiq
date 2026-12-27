# InterviewIQ revamp

Every step has its own branch and tests. Nothing is merged until Raimi says so.

## Plan
1. Fix and protect: `feature/fix-and-protect`
2. Honest scores: `feature/honest-scores` (built on step 1)
3. Real interview: a role or job ad, five questions, one report
4. New design, after choosing between two or three directions
5. History and progress (needs a new Supabase table)

## Step 1: fix and protect
- An AI error no longer crashes the page. The answer stays and can be sent again.
- A recording that fails to upload is kept and can be sent again.
- Recording works without live captions, so Firefox works too. iPhone recordings are sent as mp4.
- Answers stop at 5 minutes, because Vercel refuses uploads above 4.5 MB.
- The microphone and camera switch off when you leave the page.
- The camera shows before the face model loads, and each has its own message.
- `/api/analyze` and `/api/transcribe` accept only requests from the site itself, check sizes, and
  allow 40 requests per visitor in 10 minutes. The count is per server, so it slows abuse but is not exact.
- Groq's own error text stays in the server log.
- The answer is sent to the AI apart from the instructions, and the result is checked before it is shown.
- Login can only send you to a page on this site, and a failed login says so.
- Fonts are bundled (`geist`), so the build does not need Google. `npm audit` reports 0 problems.
