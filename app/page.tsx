import Link from "next/link";
import MarkedAnswer from "@/components/MarkedAnswer";
import PenScore from "@/components/PenScore";
import SiteHeader from "@/components/SiteHeader";
import type { PartKey } from "@/lib/question-kind";
import type { SpeechReport, Token } from "@/lib/speech";

const words = (text: string, extra: Partial<Token> = {}): Token[] =>
  text.split(" ").map((word) => ({ text: word, ...extra }));

const EXAMPLE = {
  transcript:
    "In my last project the reports were late every week. I was asked to fix it. So I talked to the team first. Then I built a small tool that checks the data every night.",
  parts: [["situation"], ["task"], ["action"], ["action"]] as PartKey[][],
  tokens: [
    ...words("In my last project"),
    ...words("the", { mark: "repeat" }),
    ...words("the reports were late every week."),
    ...words("Um,", { mark: "filler" }),
    ...words("I was asked to fix it. So I"),
    ...words("talked", { pause: 1.7 }),
    ...words("to the team first. Then I,"),
    ...words("uh,", { mark: "filler" }),
    ...words("built a small tool that checks the data every night."),
  ],
};
const speech = { tokens: EXAMPLE.tokens } as SpeechReport;

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto grid max-w-5xl gap-x-16 gap-y-14 px-5 pb-16 pt-10 sm:px-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:pt-20">
        <div>
          <h1 className="text-balance text-[2.35rem] font-semibold leading-[1.15] tracking-[-0.015em] sm:text-[3.2rem]">
            Say your answer out loud. Get it back marked.
          </h1>
          <p className="mt-5 max-w-md text-lg leading-relaxed">
            Practise real interview questions. You see where you said &ldquo;um&rdquo;, where you went silent, and what
            your story is missing.
          </p>
          <div className="mt-8 max-w-md">
            <Link href="/interview" className="btn btn-red w-full sm:w-auto">Start with a random question</Link>
            <p className="mt-2">One question, marked straight away. Nothing to fill in.</p>
            <Link href="/interview/full" className="btn-outline mt-6 w-full sm:w-auto">Interview for a real job</Link>
            <p className="mt-2">Questions made for that job, with follow-ups about what you said, and a report at the end.</p>
          </div>
          <p className="mt-4 max-w-sm text-soft">Free, no account needed. You need a microphone. The camera is optional.</p>
        </div>

        <section aria-labelledby="example" className="border-t border-ink pt-6 lg:border-0 lg:pt-1">
          <div className="flex items-start justify-between gap-5">
            <div>
              <p id="example" className="text-soft">An example answer</p>
              <h2 className="mt-1 max-w-sm text-lg font-semibold leading-snug">
                Describe a challenge you faced at work and how you overcame it.
              </h2>
            </div>
            <PenScore score={73} />
          </div>
          <div className="mt-6">
            <MarkedAnswer
              transcript={EXAMPLE.transcript}
              speech={speech}
              structure={{ kind: "story", sentenceParts: EXAMPLE.parts }}
              notes={["And then? You stopped before the best part. How much time did it save?"]}
            />
          </div>
        </section>
      </main>
    </>
  );
}
