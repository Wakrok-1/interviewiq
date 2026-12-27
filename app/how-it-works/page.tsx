import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";

const sections = [
  {
    title: "Writing down your answer",
    tech: "Groq Whisper large-v3",
    description:
      "Your voice is recorded in the browser. When you stop, the sound is sent to Whisper, which writes it down twice: once cleanly for the feedback, and once word for word with the time of every word.",
    details: [
      "Live text while you speak comes from your browser, where it is supported",
      "If sending fails, the recording is kept so you can send it again",
      "One answer can be up to 5 minutes long",
    ],
  },
  {
    title: "The full interview",
    tech: "GPT-OSS 120B on Groq",
    description:
      "You name the job, and can add the job ad and your resume. The order is always the same: an opening, a story, and in the long version something the job needs that you have not shown yet. After each one comes a follow-up about what you just said.",
    details: [
      "The AI writes the questions. The order and the scores are fixed in the app",
      "Your answers are marked in the background. You see nothing until the end, like in a real interview",
      "The total is the average of your answers. An answer that is too short counts as 0",
      "Strengths must have a quote. The app checks that you really said it, and drops the point if you did not",
      "Your main weak point comes back in the next interview",
    ],
  },
  {
    title: "Three kinds of questions",
    tech: "Fixed rules, not the AI",
    description:
      "Not every question asks for a story, so each kind has its own idea of a full answer. You see the kind before you answer. In a full interview the app chooses the kind first, and then the AI writes a question for it.",
    details: [
      'Story question, such as "Tell me about a time...": situation, task, action, result. This is often called STAR',
      'Direct question, such as "What motivates you?": point, reason, example',
      'Introduction, "Tell me about yourself": now, past, next',
    ],
  },
  {
    title: "What InterviewIQ does not do",
    tech: "No technical questions",
    description:
      "InterviewIQ trains how you answer: your story, your structure and how you come across. It does not test what you know.",
    details: [
      "It works for every job, so it never asks for definitions or facts",
      "It does not check if a technical or professional statement is correct, because an AI can be wrong about that and still sound sure",
    ],
  },
  {
    title: "Feedback on what you said",
    tech: "GPT-OSS 120B on Groq",
    description:
      "The question and your answer are sent to a language model. It only judges the content. AI feedback can be wrong, so use it as a second opinion.",
    details: [
      "Answers the question: 0 to 100",
      "Grammar and clarity: 0 to 100",
      "Structure: how many parts of a full answer you covered. Each part is written next to the sentence where it was found",
    ],
  },
  {
    title: "Fluency",
    tech: "Measured from the time of every word",
    description:
      "Fluency is counted, not guessed by the AI. Fillers, repeated words and long silences are highlighted in yellow, right where they happened.",
    details: [
      'Sounds such as "um" and "uh" always count as fillers',
      'Words such as "like" and "you know" only count when they stand apart, as in "it was, like, hard"',
      "A long pause is 1 second inside a sentence, or 2.5 seconds between sentences",
      "Fluency starts at 100. Every filler, repeat or long pause per 100 words takes off 5 points",
      "Answers under 20 words are too short to judge",
      "Whisper can miss a filler or get a time slightly wrong",
    ],
  },
  {
    title: "Looking at the camera",
    tech: "MediaPipe Face Landmarker, in your browser",
    description:
      "While you record, the camera picture is checked about ten times a second. The result is the share of your whole answer, not the last moment.",
    details: [
      "Your head must face the camera, not turned away or dropped, and your irises must be near the middle of your eyes",
      "Lowered eyelids count as looking down. They are compared with your own normal, because eye shapes differ",
      "If your face is out of view for more than half of the answer, nothing is reported",
      "Everything is compared with the size of your own face and shoulders, so sitting close or far gives the same result. If you are too far away to see your eyes, the app asks you to come closer",
    ],
  },
  {
    title: "Posture",
    tech: "MediaPipe Pose Landmarker, in your browser",
    description:
      "Sitting straight here means your shoulders are about level, and your head has not sunk towards them compared with how you usually sit.",
    details: ["The result is the share of your whole answer", "It is a rough check, and it needs your shoulders in the picture"],
  },
  {
    title: "The overall score",
    tech: "A fixed sum",
    description:
      "The app adds up the parts you see, always in the same way. Looking at the camera and posture are shown separately and do not change the score.",
    details: [
      "Structure 40%, answers the question 30%, grammar 15%, fluency 15%",
      "The total can be at most 10 points above \"Answers the question\". Good grammar cannot rescue an answer to another question",
      "Under 15 words there is nothing to mark, so there is no score",
      "If fluency could not be measured, the other parts share its weight",
    ],
  },
];

export default function HowItWorksPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-8 sm:px-8 sm:pt-14">
        <h1 className="text-[2.1rem] font-semibold leading-tight tracking-[-0.01em] sm:text-[2.6rem]">How it is scored</h1>
        <p className="mt-3 max-w-2xl text-lg">
          What is measured, how the score is added up, and where it can be wrong.
        </p>

        {sections.map((section) => (
          <section key={section.title} className="mt-10 grid gap-x-12 gap-y-3 border-t border-line pt-6 md:grid-cols-[16rem_minmax(0,1fr)]">
            <div>
              <h2 className="text-xl font-semibold leading-snug">{section.title}</h2>
              <p className="mt-1 text-soft">{section.tech}</p>
            </div>
            <div className="max-w-2xl">
              <p>{section.description}</p>
              <ul className="mt-3 list-disc space-y-2 pl-5 marker:text-red">
                {section.details.map((detail) => <li key={detail}>{detail}</li>)}
              </ul>
            </div>
          </section>
        ))}

        <section className="mt-10 grid gap-x-12 gap-y-3 border-t border-line pt-6 md:grid-cols-[16rem_minmax(0,1fr)]">
          <h2 className="text-xl font-semibold leading-snug">Your privacy</h2>
          <p className="max-w-2xl">
            Your camera picture stays in your browser and is never uploaded. The sound of your answer is sent to Groq to
            be written down, and the text is sent to Groq for feedback, together with the job ad and resume if you add them. InterviewIQ does not keep the recording. A resume file is read on your device, and email addresses and phone numbers are removed before the text is sent. Your results are kept in this browser, or in your account if you are signed in. Only you can see them, and you can delete them. If Groq is down, the text can go to a second AI company instead.
          </p>
        </section>

        <Link href="/interview" className="btn btn-red mt-12">Start practising</Link>
      </main>
    </>
  );
}
