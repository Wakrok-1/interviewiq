import Link from "next/link";
import { ArrowLeft } from "lucide-react";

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
    title: "Feedback on what you said",
    tech: "GPT-OSS 120B on Groq",
    description:
      "The question and your answer are sent to a language model. It only judges the content. AI feedback can be wrong, so use it as a second opinion.",
    details: [
      "Answers the question: 0 to 100",
      "Grammar and clarity: 0 to 100",
      "STAR structure, for questions about past experience: 25 points each for situation, task, action and result",
    ],
  },
  {
    title: "Fluency",
    tech: "Measured from the time of every word",
    description:
      "Fluency is counted, not guessed by the AI. Fillers, repeated words and long pauses are marked in your answer where they happened.",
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
      "Your head must face the camera and your irises must be near the middle of your eyes",
      "Lowered eyelids count as looking down. They are compared with your own normal, because eye shapes differ",
      "If your face is out of view for more than half of the answer, nothing is reported",
    ],
  },
  {
    title: "Posture",
    tech: "MediaPipe Pose Landmarker, in your browser",
    description:
      "Good posture here means level, relaxed shoulders and a raised head. If your shoulders are not in the picture, only your head is used.",
    details: ["The result is the share of your whole answer", "It is a rough check, so sit where your shoulders are visible"],
  },
  {
    title: "The overall score",
    tech: "A fixed sum",
    description:
      "The app adds up the parts you see, always in the same way. Looking at the camera and posture are shown separately and do not change the score.",
    details: [
      "Questions about past experience: STAR 40%, answers the question 30%, grammar 15%, fluency 15%",
      "Other questions: answers the question 50%, grammar 25%, fluency 25%",
      "If fluency could not be measured, the other parts share its weight",
    ],
  },
];

export default function HowItWorksPage() {
  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <header className="border-b border-gray-800 px-6 py-4 flex items-center justify-between">
        <Link href="/" className="text-xl font-bold">
          Interview<span className="text-blue-400">IQ</span>
        </Link>
        <Link
          href="/"
          className="flex items-center gap-1 text-sm text-gray-400 hover:text-white transition-colors"
        >
          <ArrowLeft size={16} />
          Back
        </Link>
      </header>

      <div className="max-w-3xl mx-auto px-4 py-12 space-y-12">
        <div>
          <h1 className="text-3xl font-bold mb-3">How It Works</h1>
          <p className="text-gray-400 leading-relaxed">
            What is measured, how the score is added up, and where it can be wrong.
          </p>
        </div>

        {sections.map((section) => (
          <div key={section.title} className="space-y-4">
            <div className="flex items-center gap-3">
              <div>
                <h2 className="text-xl font-bold">{section.title}</h2>
                <span className="text-xs text-blue-400 font-mono">{section.tech}</span>
              </div>
            </div>

            <p className="text-gray-300 leading-relaxed text-sm">{section.description}</p>

            <ul className="space-y-2">
              {section.details.map((d, i) => (
                <li key={i} className="flex gap-2 text-sm text-gray-400">
                  <span className="text-blue-400 mt-0.5 shrink-0">→</span>
                  {d}
                </li>
              ))}
            </ul>

            <div className="border-b border-gray-800" />
          </div>
        ))}

        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 text-sm text-gray-400 space-y-2">
          <p className="text-white font-semibold text-base">Privacy</p>
          <p>Your camera picture stays in your browser and is never uploaded. The sound of your answer is sent to Groq to be written down, and the text is sent to Groq for feedback. InterviewIQ does not store either one.</p>
        </div>

        <div className="text-center">
          <Link
            href="/interview"
            className="inline-block bg-blue-500 hover:bg-blue-600 text-white font-semibold px-8 py-3 rounded-xl transition-colors"
          >
            Start Practicing
          </Link>
        </div>
      </div>
    </div>
  );
}
