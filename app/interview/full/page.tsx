"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import AnswerStage from "@/components/AnswerStage";
import InterviewReport from "@/components/InterviewReport";
import SetupForm from "@/components/SetupForm";
import SiteHeader from "@/components/SiteHeader";
import { useBodyReport } from "@/hooks/use-body-report";
import { useRecorder } from "@/hooks/use-recorder";
import type { AIFeedback } from "@/lib/feedback";
import { interviewScore, PLANS, type Setup, type Summary, type Turn } from "@/lib/interview";
import { markAnswer, post } from "@/lib/mark";
import { KINDS, questionKind, type QuestionKind } from "@/lib/question-kind";
import { keepResult, loadAllResults, type Place } from "@/lib/account";
import { loadDraft, saveDraft, type Draft } from "@/lib/saved";
import { countWords, minWords, type SpeechReport } from "@/lib/speech";

const EMPTY: Setup = { job: "", ad: "", resume: "", length: "short", focus: "" };
const kindOf = (turn: Pick<Turn, "step" | "question">): QuestionKind =>
  turn.step === "followup" ? "followup" : questionKind(turn.question);

type Phase = "loading" | "setup" | "interview" | "report";

export default function FullInterviewPage() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [setup, setSetup] = useState<Setup>(EMPTY);
  const [draft, setDraft] = useState<Draft | null>(null); // an interview that was interrupted
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [kept, setKept] = useState<Place | null>(null);
  // Answers are marked while the interview goes on, so the report does not have to wait for all of them
  const marks = useRef(new Map<string, Promise<AIFeedback | null>>());
  const camera = useBodyReport();

  useEffect(() => {
    // Read after loading, because the server cannot see this browser's storage
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDraft(loadDraft());
    loadAllResults().then(({ results: [last] }) => {
      if (last) setSetup({ ...EMPTY, job: last.job, focus: last.summary.weaknesses[0]?.text ?? "" });
      setPhase("setup");
    });
  }, []);

  const plan = PLANS[setup.length];

  function mark(all: Turn[], i: number): Promise<AIFeedback | null> {
    const turn = all[i];
    if (turn.feedback || countWords(turn.transcript) < minWords(kindOf(turn))) return Promise.resolve(turn.feedback);
    const key = `${turn.question}\n${turn.transcript}`;
    let running = marks.current.get(key);
    if (!running) {
      running = markAnswer(turn.question, turn.transcript, turn.step === "followup" ? all[i - 1] : undefined).then((r) => {
        if ("feedback" in r) return r.feedback;
        marks.current.delete(key); // so the report can try again
        return null;
      });
      marks.current.set(key, running);
    }
    return running;
  }

  /** Asks for the question after `done`, or goes to the report when all are answered. */
  async function goOn(using: Setup, done: Turn[]) {
    setError("");
    if (done.length >= PLANS[using.length].length) return finish(using, done);
    setBusy(true);
    const result = await post("/api/next-question", { ...using, turns: done.map(({ question, transcript }) => ({ question, transcript })) });
    setBusy(false);
    if ("error" in result) return setError(result.error);
    const next = (result.data as { question?: string }).question;
    if (!next) return setError("The next question did not load. Try again.");
    setQuestion(next);
    setPhase("interview");
    saveDraft({ setup: using, turns: done, question: next });
  }

  async function finish(using: Setup, done: Turn[]) {
    setPhase("report");
    setBusy(true);
    setError("");
    const [report, ...feedback] = await Promise.all([
      post("/api/report", { job: using.job, ad: using.ad, turns: done.map(({ question, transcript }) => ({ question, transcript })) }),
      ...done.map((_, i) => mark(done, i)),
    ]);
    const marked = done.map((turn, i) => ({ ...turn, feedback: feedback[i] }));
    setTurns(marked);
    setBusy(false);
    if ("error" in report) return setError(report.error);
    const missing = marked.some((t) => !t.feedback && countWords(t.transcript) >= minWords(kindOf(t)));
    if (missing) return setError("Some answers could not be marked yet.");
    const result = report.data as Summary;
    setSummary(result);
    saveDraft(null);
    setKept(await keepResult({
      id: crypto.randomUUID(),
      date: new Date().toISOString(),
      job: using.job,
      score: interviewScore(marked),
      summary: result,
      turns: marked,
    }));
  }

  function start(chosen: Setup) {
    setSetup(chosen);
    setTurns([]);
    setDraft(null);
    goOn(chosen, []);
  }

  function resume(from: Draft) {
    setSetup(from.setup);
    setTurns(from.turns);
    setQuestion(from.question);
    setPhase("interview");
  }

  function handleAnswer(transcript: string, speech: SpeechReport | null) {
    const step = plan[turns.length];
    const done: Turn[] = [...turns, { question, step, transcript, speech, body: camera.lastReport(), feedback: null }];
    setTurns(done);
    recorder.reset();
    window.scrollTo({ top: 0 });
    mark(done, done.length - 1);
    goOn(setup, done);
  }

  function redoLast() {
    const last = turns.at(-1);
    if (!last) return;
    const before = turns.slice(0, -1);
    setTurns(before);
    setQuestion(last.question);
    setError("");
    saveDraft({ setup, turns: before, question: last.question });
  }

  const recorder = useRecorder({ question, onAnswer: handleAnswer, onStatusChange: camera.onStatusChange });

  if (phase === "interview") {
    const at = Math.min(turns.length, plan.length - 1);
    const kind = kindOf({ step: plan[at], question });
    // While the next question is being written, or when that failed
    const between = busy || !!error;
    return (
      <AnswerStage
        label={between ? setup.job : `Question ${at + 1} of ${plan.length}. ${KINDS[kind].name}`}
        question={between ? (error ? "The next question did not arrive." : "Thank you. One moment...") : question}
        help={error ? `${error} Your answers are safe.` : KINDS[kind].help}
        thinking={busy}
        blocked={!!error}
        recorder={recorder}
        onMetrics={camera.onMetrics}
        onCameraOff={() => {}}
        onUseLive={() => handleAnswer(recorder.live, null)}
      >
        {error ? (
          <button onClick={() => goOn(setup, turns)} className="btn btn-red mt-3">Try again</button>
        ) : (
          turns.length > 0 && <button onClick={redoLast} className="link">Do my last answer again</button>
        )}
      </AnswerStage>
    );
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-6 sm:px-8 sm:pt-12">
        {phase === "setup" && (
          <>
            <h1 className="text-[2.1rem] font-semibold leading-tight tracking-[-0.01em] sm:text-[2.6rem]">A full interview</h1>
            <p className="mt-3 max-w-2xl text-lg">
              One question after another, like the real thing. Every second question comes from what you just said. You get
              no feedback in between, and a report at the end.
            </p>
            {draft && (
              <div className="mt-6 max-w-2xl border-y border-ink py-4">
                <p className="font-semibold">You have an interview in progress: {draft.setup.job}</p>
                <p className="mt-1 text-soft">{draft.turns.length} of {PLANS[draft.setup.length].length} answered</p>
                <button onClick={() => resume(draft)} className="btn btn-ink mt-3">Continue it</button>
              </div>
            )}
            <SetupForm key={setup.focus + setup.job} start={setup} busy={busy} error={error} onStart={start} />
          </>
        )}

        {phase === "report" && !summary && (
          <div>
            <h1 className="text-[2.1rem] font-semibold leading-tight tracking-[-0.01em]">
              {error ? "Your report is not ready" : "That was the last question"}
            </h1>
            {error ? (
              <div role="alert" className="mt-3">
                <p>{error} Your answers are still here.</p>
                <button onClick={() => finish(setup, turns)} className="btn btn-red mt-4">Try again</button>
                <p><button onClick={() => { setPhase("setup"); setError(""); }} className="link mt-2">Start a new interview</button></p>
              </div>
            ) : (
              <p role="status" className="mt-4 font-pen text-[1.85rem] leading-8 text-red">Writing your report...</p>
            )}
          </div>
        )}

        {phase === "report" && summary && (
          <InterviewReport title={setup.job} score={interviewScore(turns)} summary={summary} turns={turns}>
            <p className="text-soft">
              {kept === "account"
                ? "Saved to your account, under Results."
                : kept === "browser"
                  ? "Saved in this browser only, under Results. Sign in there to have it on every device."
                  : kept === "nowhere"
                    ? "This browser did not let us save the report, so it is gone when you leave this page."
                    : "Saving..."}
            </p>
            <div className="mt-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-6">
              <button
                onClick={() => {
                  setSetup({ ...setup, focus: summary.weaknesses[0]?.text ?? "" });
                  setSummary(null);
                  setTurns([]);
                  setPhase("setup");
                  window.scrollTo({ top: 0 });
                }}
                className="btn btn-ink"
              >
                Interview again
              </button>
              <Link href="/interview" className="link justify-center">Practise one question</Link>
            </div>
          </InterviewReport>
        )}
      </main>
    </>
  );
}
