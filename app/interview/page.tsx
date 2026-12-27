"use client";

import { useEffect, useRef, useState } from "react";
import AnswerStage from "@/components/AnswerStage";
import MarkedAnswer from "@/components/MarkedAnswer";
import PenScore from "@/components/PenScore";
import Results from "@/components/Results";
import SiteHeader from "@/components/SiteHeader";
import { useBodyReport } from "@/hooks/use-body-report";
import { useRecorder } from "@/hooks/use-recorder";
import type { BodyReport } from "@/lib/body";
import type { AIFeedback } from "@/lib/feedback";
import { markAnswer } from "@/lib/mark";
import { KINDS, questionKind } from "@/lib/question-kind";
import { DEFAULT_QUESTIONS, freshQuestion } from "@/lib/questions";
import { loadAsked, noteAsked } from "@/lib/saved";
import { totalScore } from "@/lib/score";
import { countWords, minWords, type SpeechReport } from "@/lib/speech";
import { createClient } from "@/lib/supabase";

interface Answer {
  transcript: string;
  speech: SpeechReport | null;
  body: BodyReport | null;
}

export default function InterviewPage() {
  const [question, setQuestion] = useState("");
  const [number, setNumber] = useState(1);
  const [pool, setPool] = useState<string[]>(DEFAULT_QUESTIONS);
  const [answer, setAnswer] = useState<Answer | null>(null); // set once the recording is written down
  const [feedback, setFeedback] = useState<AIFeedback | null>(null);
  const [feedbackError, setFeedbackError] = useState("");
  const [cameraOff, setCameraOff] = useState(false);
  const camera = useBodyReport();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    // Picked after loading, so the server and the browser show the same first page
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuestion(freshQuestion(DEFAULT_QUESTIONS, loadAsked()));

    // Signed in: add your own questions for the next picks, without
    // changing the question you may already be answering
    const supabase = createClient();
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return;
      const { data: rows } = await supabase.from("custom_questions").select("question");
      if (rows?.length) setPool([...DEFAULT_QUESTIONS, ...rows.map((r: { question: string }) => r.question)]);
    }).catch(() => { /* the built-in questions still work */ });
  }, []);

  const kind = questionKind(question);
  const help = KINDS[kind].help;

  async function mark(transcript: string) {
    setFeedbackError("");
    const result = await markAnswer(question, transcript, kind);
    if ("error" in result) setFeedbackError(result.error);
    else setFeedback(result.feedback);
  }

  function handleAnswer(transcript: string, speech: SpeechReport | null) {
    noteAsked(question, pool);
    setAnswer({ transcript, speech, body: camera.lastReport() });
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
    if (countWords(transcript) >= minWords(kind)) mark(transcript);
  }

  const recorder = useRecorder({ question, onAnswer: handleAnswer, onStatusChange: camera.onStatusChange });

  function tryAgain() {
    recorder.reset();
    setAnswer(null);
    setFeedback(null);
    setFeedbackError("");
    window.scrollTo({ top: 0 });
  }

  function nextQuestion() {
    if (answer) setNumber((n) => n + 1);
    tryAgain();
    // A skipped question counts as asked too, so it does not come straight back
    noteAsked(question, pool);
    setQuestion(freshQuestion(pool, loadAsked()));
  }

  if (answer) {
    const tooShort = countWords(answer.transcript) < minWords(kind);
    const score = feedback && totalScore(feedback, answer.speech?.fluency ?? null);
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-5xl px-5 pb-12 pt-6 sm:px-8 sm:pt-12">
          <div className="gap-x-16 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem]">
            <div>
              <div className="flex items-start justify-between gap-5">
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
                {!feedback && !feedbackError && !tooShort && (
                  <p className="mt-5 font-pen text-[1.85rem] leading-8 text-red">Marking your answer...</p>
                )}
              </div>
              {tooShort && (
                <div className="mt-5 border-y border-ink py-4">
                  <p className="font-semibold">Too short to mark, so there is no score.</p>
                  <p className="mt-1">{help}</p>
                </div>
              )}
              {feedbackError && (
                <div role="alert" className="mt-5 border-y border-red py-4">
                  <p>{feedbackError} Your answer is still here.</p>
                  <button onClick={() => mark(answer.transcript)} className="btn btn-red mt-3">
                    Mark it again
                  </button>
                </div>
              )}

              <div className="mt-6 max-w-2xl sm:mt-9">
                <MarkedAnswer
                  key={feedback ? "marked" : "plain"}
                  transcript={answer.transcript}
                  speech={feedback ? answer.speech : null}
                  structure={feedback}
                  notes={feedback?.improvements ?? []}
                  animate
                />
              </div>
            </div>

            <div className="mt-8 lg:mt-2">
              {(feedback || feedbackError || tooShort) && (
                <div className="mb-8 flex flex-col items-stretch gap-1 sm:flex-row sm:items-center sm:gap-6 lg:flex-col lg:items-stretch lg:gap-1">
                  <button onClick={tryAgain} className="btn btn-ink">Answer it again</button>
                  <button onClick={nextQuestion} className="link justify-center">Next question</button>
                </div>
              )}
              {feedback && score && (
                <Results feedback={feedback} score={score} speech={answer.speech} body={answer.body} cameraOff={cameraOff} />
              )}
            </div>
          </div>
        </main>
      </>
    );
  }

  return (
    <AnswerStage
      label={`Question ${number}. ${KINDS[kind].name}`}
      question={question}
      help={help}
      recorder={recorder}
      onMetrics={camera.onMetrics}
      onCameraOff={setCameraOff}
      onUseLive={() => handleAnswer(recorder.live, null)}
    >
      <button onClick={nextQuestion} className="link">Give me another question</button>
    </AnswerStage>
  );
}
