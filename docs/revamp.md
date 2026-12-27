# InterviewIQ revamp

Every step has its own branch and tests. Nothing is merged until Raimi says so.

## Plan
1. Fix and protect: `feature/fix-and-protect`
2. Honest scores: `feature/honest-scores` (built on step 1)
3. Full interview: `feature/full-interview` (built on step 4)
4. New design: `feature/red-pen` (built on step 2)
5. Results in the account (needs a new Supabase table). Until then they are kept in the browser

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

## Step 2: honest scores
- Fluency is measured once, from word times. The second fluency score from the AI is gone.
- Fillers, repeats and long pauses are marked in the answer. Normal use of "like", "so" or "right" no longer counts.
- Repeats are found in Whisper's word-for-word reading. The old way compared two transcripts, so a misheard
  word counted as a stutter.
- When the word-for-word reading does not match the clean one, fluency is left out instead of guessed.
- STAR (called "Structure" on the page) is 25 points for each part found. The overall score is added up in code with the old weights.
- Eye contact and posture cover the whole answer and stop when the recording stops.
- Eye contact now needs the head to face the camera, and compares eyelids with the person's own normal.

### Not tested yet
- Real Groq answers and real Whisper word times (no key in the test environment)
- The eye contact and posture limits on a real face
- Recording on a real iPhone

## Step 4: the Red pen design
Done before step 3, so the new screens of step 3 are built once. The old app is kept in the `legacy` branch.

- Idea: your answer comes back like a paper marked by a teacher. Fillers are circled, repeats are crossed out,
  silences are written in, and situation, task, action and result stand in the margin.
- Chosen by Raimi from three directions (Red pen, Word shapes, Watch it back).
- Colours in `app/globals.css`: white, ink `#1b2140`, red `#b5122b` for the pen and the main action only.
- Type: Literata for everything, Nanum Pen Script only for what the pen writes. Both are bundled.
- No cards, no shadows, no icons except the "camera off" one. Lines separate things.
- Motion: only the highlighter, one mark after the other. Off with reduced motion.
- After "I'm done" the answer is marked straight away. The old Submit and Clear buttons are gone.
- The AI labels numbered sentences with STAR parts (`sentenceParts`). `lib/sentences.ts` matches them to the
  word-for-word text, so the margin can never disagree with the structure score.

### Later
- Tap a red mark to replay that moment (idea from the Watch it back direction)

### After Raimi's first test on his phone
- **33 points for silence.** Whisper wrote a few words for silence, the AI gave 5 for the content and 90 for grammar,
  and the sum was 33. Now: silence is detected, under 15 words there is no score, and the total can be at most
  10 points above "Answers the question".
- **Not every question is a story.** Three kinds with their own parts, by fixed rules in `lib/question-kind.ts`.
  The kind is shown before you answer.
- **Every score shows /100.**
- **Camera:** big on a phone, with the advice on the picture. The results always give a percentage or say why not.
- **Posture** was wrong on phones, because the limits depended on the shape of the picture. They are now in shoulder
  widths. Tested with the real MediaPipe models on a public NASA portrait: same result in phone and laptop shape.
- **One highlighter** (Raimi's idea) instead of circles, strike-through and underlines. Yellow is how you said it,
  red is what is missing or the main button. Handwriting only for the score and the notes.

## Step 3: the full interview
- `/interview/full`: the job, and if wanted the job ad and resume. Then 4 or 6 answers, one report.
- The order is fixed in `lib/interview.ts` (opening, story, gap, each with a follow-up). The AI only writes the words.
- A follow-up must name something from the last answer. Its own kind in `lib/question-kind.ts` (answer, detail).
- Answers are marked in the background. Nothing is shown before the end.
- `/api/report` finds patterns across the answers. Every quote is checked against the transcript, and a strength
  without a real quote is dropped.
- A PDF resume is read in the browser. Email addresses and phone numbers are removed on our server before the AI sees it.
- The interview survives a refresh (sessionStorage). The last 15 reports are at `/results` (localStorage).
- The main weak point goes into the next interview.

### Which kind of question is it?
- Full interview: the app decides the kind (`STEP_KIND`), then the AI writes a question for it. Before, the kind was
  guessed from the words of the AI, so an unusual wording could be marked by the wrong rules.
- Built-in and own questions: fixed rules on the words (`questionKind`).
- Home: a random question first, without a form. The interview for a real job is the second button.

### No technical questions (Raimi's decision)
InterviewIQ trains how people answer, for every job. An AI cannot judge facts in accounting, medicine, HR and software
alike without being wrong and sounding sure. So the interviewer may not test knowledge, and the marking may not call a
professional statement right or wrong. A skill comes up as "how did you use it", never as "what is it".

The fixed questions went from 14 to 40, for every job and also for students. None comes back before all were asked.

### Shorter feedback
- One answer: the marked text, at most two notes, and what worked. The numbers open under "How you got this score".
- Report: one summary, two areas to improve, two strengths. Everything else is one line each that opens.
- The separate "tip" is gone, because it said the same as the notes.
- While recording, a warning after 5 seconds without any sound (`lib/sound.ts`).
- Not built, Raimi decided: practising a question again from the report, and a voice for the interviewer.

### Near and far
The face model did not find faces that are small in the picture, although the body model did. The app now zooms in on the
head first. Tested with the real models: from about 50 pixels across the face it gives the same result, below that it
asks the person to come closer. If the shoulders are out of the picture, it asks them to move back.

### Backend
- **Shared limit:** all servers count in Supabase (`take_turn`). Without the key, or when it fails, memory counts.
  Only a scrambled visitor is stored, never an IP address.
- **Backup AI** (`lib/ai.ts`): gpt-oss-120b, then gpt-oss-20b, then another company if one is set. Whisper large v3, then turbo.
- **Alert:** one short message an hour for each kind of failure, without anything a user said.
- **Results in the account:** table `interviews` with row level security. The newest 50 are kept.
- Whisper still runs twice on purpose: clean text for marking, word for word for the highlights.
- Not known yet: how many interviews fit in the Groq plan.

### To switch it on (needs Raimi)
Everything works without these. Each one switches on one part.

| What | Where | Switches on |
|---|---|---|
| Run `supabase/interviewiq.sql` | Supabase, SQL Editor | Results in the account |
| `SUPABASE_SECRET_KEY` | Vercel, Environment Variables | Shared limit |
| `ALERT_URL`, for example `https://ntfy.sh/<long random name>` | Vercel | Alerts on the phone |
| `BACKUP_AI_URL`, `BACKUP_AI_KEY`, `BACKUP_AI_MODEL` | Vercel | A second AI company |

Before using a second company: check on its site that it does not train on the text, because answers and resumes are personal.
