# InterviewIQ

> AI-powered mock interview platform with real-time feedback on your answers, speech fluency, eye contact, and posture.

**[Live Demo →](https://interviewiq-omega.vercel.app)**

---

## About

InterviewIQ simulates a real job interview and gives you instant, AI-driven feedback on every dimension that matters — what you say, how clearly you say it, and how you carry yourself on camera. It combines large language models for answer analysis with computer vision for body language tracking, all running in the browser.

---

## Features

### AI Answer Analysis
**GPT-OSS 120B** on Groq judges the content of every answer:
- **Relevance**: how directly the answer addresses the question
- **Grammar and clarity**
- **Structure**: story questions need situation, task, action and result (STAR), direct questions need a point, a reason and an example, and an introduction needs now, past and next. Each part is written in the margin next to the sentence that covers it
- The best thing about the answer, and at most two notes on what to improve

The overall score is a fixed sum in code (`lib/score.ts`), not a number from the AI. Answers under 15 words get no score.

### Transcription
- **Live captions** from the Web Speech API, where the browser has it
- **Final transcript** from Groq Whisper large-v3, plus a word-for-word reading with word times

### Fluency, marked in your answer
- Fillers, repeated words and long pauses are highlighted where they happened (`lib/speech.ts`)
- "Like" or "you know" only count when they stand apart from the sentence
- Pace in words per minute

### Eye Contact and Posture
- **MediaPipe** Face and Pose Landmarker run in the browser. Video is never uploaded
- Checked about ten times a second while recording, and shown as the share of the whole answer
- Eye contact uses the direction of the head, the irises and the eyelids
- Eyelids and shoulders are compared with the person's own normal, and measured in shoulder widths, so a phone and a laptop agree
- Shown separately from the score, because it is a rough check

### Full Interview
- Name the job, and add the job ad or a resume if you like. A PDF is read in the browser
- 4 or 6 answers. Every second question is a follow-up on what you just said
- One report: strengths with your own quotes, what to work on, and what the job asks for
- Reports are kept in the browser, or in the account when signed in, and the main weak point comes back next time

### Custom Questions
- Create and save your own interview question sets for any role or domain
- Questions stored per-user in **Supabase PostgreSQL** with row-level security
- Sign in with Google to access — anonymous usage still works for built-in questions

---

## Tech Stack

| Layer | Tech |
|---|---|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Answer AI | Groq — GPT-OSS 120B |
| Transcription | Groq — Whisper large-v3 |
| Computer Vision | MediaPipe FaceLandmarker + PoseLandmarker |
| Auth & Database | Supabase (Google OAuth + PostgreSQL) |
| Deployment | Vercel |

---

## Pages

| Route | Description |
|---|---|
| `/` | Landing page |
| `/interview` | One question, marked straight away |
| `/interview/full` | A full interview with follow-ups and a report |
| `/results` | Earlier reports |
| `/questions` | Custom question manager (Google sign-in required) |
| `/how-it-works` | Feature walkthrough |

---

## Run Locally

### Prerequisites
- Node.js 22+
- Groq API key — free at [console.groq.com](https://console.groq.com)
- Supabase project — free at [supabase.com](https://supabase.com)

```bash
git clone https://github.com/Wakrok-1/interviewiq
cd interviewiq
npm install
```

Create `.env.local`:
```env
GROQ_API_KEY=your-groq-key
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Optional
SUPABASE_SECRET_KEY=      # one request limit for all servers
ALERT_URL=                # a message when the AI fails, for example https://ntfy.sh/your-topic
BACKUP_AI_URL=            # a second AI company with an OpenAI-style chat endpoint
BACKUP_AI_KEY=
BACKUP_AI_MODEL=
```

```bash
npm run dev
npm test
```

Open `http://localhost:3000`

### Supabase Setup

Run this in the Supabase SQL editor:

```sql
create table custom_questions (
  id uuid default gen_random_uuid() primary key,
  user_id uuid references auth.users not null,
  question text not null,
  created_at timestamptz default now()
);

alter table custom_questions enable row level security;

create policy "Users access own questions only"
  on custom_questions for all
  using (auth.uid() = user_id);
```

Then run `supabase/interviewiq.sql` for results in the account and the shared request limit.

Enable Google OAuth: Supabase Dashboard → Authentication → Providers → Google.
