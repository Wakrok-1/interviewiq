"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import CameraFeed from "@/components/CameraFeed";
import MarkedAnswer from "@/components/MarkedAnswer";
import PenScore from "@/components/PenScore";
import Results from "@/components/Results";
import SiteHeader from "@/components/SiteHeader";
import { useRecorder, type RecorderStatus } from "@/hooks/use-recorder";
import { MAX_ANSWER_SECONDS } from "@/lib/audio";
import { BodyTally, type BodyMetrics, type BodyReport } from "@/lib/body";
import { isFeedback, type AIFeedback } from "@/lib/feedback";
import { DEFAULT_QUESTIONS, randomQuestion } from "@/lib/questions";
import { totalScore } from "@/lib/score";
import type { SpeechReport } from "@/lib/speech";
import { createClient } from "@/lib/supabase";

interface Answer {
  transcript: string;
  speech: SpeechReport | null;
}

const clock = (total: number) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;

export default function InterviewPage() {
  const [question, setQuestion] = useState("");
  const [number, setNumber] = useState(1);
  const [pool, setPool] = useState<string[]>(DEFAULT_QUESTIONS);
  const [answer, setAnswer] = useState<Answer | null>(null); // set once the recording is written down
  const [feedback, setFeedback] = useState<AIFeedback | null>(null);
  const [feedbackError, setFeedbackError] = useState("");
  const [body, setBody] = useState<BodyReport | null>(null);
  const [cameraNote, setCameraNote] = useState("Starting your camera...");
  const tallyRef = useRef<BodyTally | null>(null); // only set while recording
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // Picked after loading, so the server and the browser show the same first page
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuestion(randomQuestion(DEFAULT_QUESTIONS));

    // Signed in: add your own questions for the next picks, without
    // changing the question you may already be answering
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: rows } = await supabase.from("custom_questions").select("question");
      if (rows?.length) setPool([...DEFAULT_QUESTIONS, ...rows.map((r: { question: string }) => r.question)]);
    }).catch(() => { /* the built-in questions still work */ });
  }, []);

  const handleMetrics = useCallback((m: BodyMetrics) => tallyRef.current?.add(m), []);

  function handleStatus(status: RecorderStatus) {
    if (status === "recording") tallyRef.current = new BodyTally();
    else if (tallyRef.current) {
      setBody(tallyRef.current.report());
      tallyRef.current = null;
    }
  }

  async function markAnswer(transcript: string) {
    setFeedbackError("");
    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, transcript }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && isFeedback(data)) setFeedback(data);
      else setFeedbackError(data?.error ?? "The feedback did not load. Try again.");
    } catch {
      setFeedbackError("No connection. Check your internet and try again.");
    }
  }

  function handleAnswer(transcript: string, speech: SpeechReport | null) {
    setAnswer({ transcript, speech });
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
    markAnswer(transcript);
  }

  const recorder = useRecorder({ question, onAnswer: handleAnswer, onStatusChange: handleStatus });

  function tryAgain() {
    recorder.reset();
    setAnswer(null);
    setFeedback(null);
    setFeedbackError("");
    setBody(null);
    window.scrollTo({ top: 0 });
  }

  function nextQuestion() {
    if (answer) setNumber((n) => n + 1);
    tryAgain();
    setQuestion(randomQuestion(pool, question));
  }

  if (answer) {
    const score = feedback && totalScore(feedback, answer.speech?.fluency ?? null);
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-5xl px-5 pb-12 pt-6 sm:px-8 sm:pt-12">
          <div className="gap-x-16 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div>
              <div className={`flex items-start justify-between gap-5 ${feedback ? "marking" : ""}`}>
                <h1
                  ref={headingRef}
                  tabIndex={-1}
                  className="max-w-xl pt-2 text-lg font-semibold leading-snug outline-none sm:text-2xl"
                >
                  {question}
                </h1>
                {score && <PenScore score={score.overall} />}
              </div>

              <div role="status">
                {!feedback && !feedbackError && (
                  <p className="mt-5 font-pen text-[1.85rem] leading-8 text-red">Marking your answer...</p>
                )}
              </div>
              {feedbackError && (
                <div role="alert" className="mt-5 border-y border-red py-4">
                  <p>{feedbackError} Your answer is still here.</p>
                  <button onClick={() => markAnswer(answer.transcript)} className="btn btn-red mt-3">
                    Mark it again
                  </button>
                </div>
              )}

              <div className="mt-6 max-w-2xl sm:mt-9">
                <MarkedAnswer
                  key={feedback ? "marked" : "plain"}
                  transcript={answer.transcript}
                  speech={feedback ? answer.speech : null}
                  parts={feedback?.sentenceParts ?? null}
                  notes={feedback?.improvements ?? []}
                  animate
                />
              </div>
            </div>

            <div className="mt-8 lg:mt-2">
              {feedback && score && <Results feedback={feedback} score={score} speech={answer.speech} body={body} />}
              {(feedback || feedbackError) && (
                <div className="mt-8 flex flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:gap-6 lg:flex-col lg:items-stretch lg:gap-1">
                  <button onClick={tryAgain} className="btn btn-ink">Answer it again</button>
                  <button onClick={nextQuestion} className="link justify-center">Next question</button>
                </div>
              )}
            </div>
          </div>
        </main>
      </>
    );
  }

  const { status } = recorder;
  const recording = status === "recording";
  const waiting = status === "starting" || status === "transcribing";
  const words = [recorder.live, recorder.interim].filter(Boolean).join(" ");

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-8 pt-4 sm:px-8 sm:pt-12">
        <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-x-5 sm:grid-cols-[minmax(0,1fr)_15rem] sm:gap-x-12 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-x-16">
          <div className="pt-1 text-soft">
            <p>Question {number}</p>
            <p>{cameraNote}</p>
          </div>
          <CameraFeed
            onMetrics={handleMetrics}
            onNote={setCameraNote}
            className="col-start-2 row-start-1 aspect-[4/5] self-start sm:row-span-2"
          />
          <div className="col-span-2 mt-7 sm:col-span-1 sm:col-start-1 sm:mt-4">
            <h1 className="min-h-[2.6em] text-balance text-[1.95rem] font-semibold leading-[1.28] tracking-[-0.01em] sm:text-[2.6rem] sm:leading-[1.2]">
              {question}
            </h1>
            {status === "idle" && (
              <button onClick={nextQuestion} className="link mt-2">Give me another question</button>
            )}
            {(recording || words) && (
              <p className="mt-7 border-t border-ink pt-5 text-xl leading-9 [overflow-wrap:anywhere]">
                {words || (recorder.captions ? "Start talking." : "Start talking. Your words appear when you are done.")}
                {recording && <span aria-hidden className="ml-1 inline-block h-6 w-0.5 bg-red align-[-5px]" />}
              </p>
            )}
          </div>
        </div>
      </main>

      <section aria-label="Recording" className="sticky bottom-0 border-t border-line bg-white">
        <div className="mx-auto max-w-5xl px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
          <div role="alert">
            {recorder.error && <p className="mb-3 text-red">{recorder.error}</p>}
          </div>
          {status === "failed" ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <button onClick={recorder.sendAgain} className="btn btn-red">Send it again</button>
              {recorder.live && (
                <button onClick={() => handleAnswer(recorder.live, null)} className="link">Use the live text</button>
              )}
              <button onClick={tryAgain} className="link">Start over</button>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4">
              <div>
                {recording ? (
                  <>
                    <p className="text-[1.9rem] leading-none tabular-nums">{clock(recorder.seconds)}</p>
                    <p className="mt-1 text-[0.95rem] text-soft">of {clock(MAX_ANSWER_SECONDS)}</p>
                  </>
                ) : (
                  <p className="text-[0.95rem] leading-snug text-soft">
                    {status === "transcribing" ? "Writing down your answer..." : "Answer out loud, up to 5 minutes"}
                  </p>
                )}
              </div>
              <button
                onClick={recording ? recorder.stop : recorder.start}
                disabled={waiting}
                className={`btn shrink-0 ${recording ? "btn-red" : "btn-ink"}`}
              >
                {recording ? "I'm done" : waiting ? "One moment" : "Start answering"}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
