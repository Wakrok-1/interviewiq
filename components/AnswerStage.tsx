import { useState, type ReactNode } from "react";
import type { useRecorder } from "@/hooks/use-recorder";
import { MAX_ANSWER_SECONDS } from "@/lib/audio";
import type { BodyMetrics } from "@/lib/body";
import CameraFeed from "./CameraFeed";
import SiteHeader from "./SiteHeader";

const clock = (total: number) => `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;

interface Props {
  /** Small line above the question */
  label: string;
  question: string;
  help: string;
  /** The next question is still being written, so nothing can be recorded yet */
  thinking?: boolean;
  /** Something has to be fixed first */
  blocked?: boolean;
  recorder: ReturnType<typeof useRecorder>;
  onMetrics: (metrics: BodyMetrics) => void;
  onCameraOff: (off: boolean) => void;
  onUseLive: () => void;
  /** Links under the question while nothing is being recorded */
  children?: ReactNode;
}

/** One question, your camera, your words, and the button to record. */
export default function AnswerStage({
  label, question, help, thinking = false, blocked = false, recorder, onMetrics, onCameraOff, onUseLive, children,
}: Props) {
  const [cameraNote, setCameraNote] = useState("Starting your camera...");
  const { status } = recorder;
  const recording = status === "recording";
  const waiting = thinking || blocked || status === "starting" || status === "transcribing";
  const words = [recorder.live, recorder.interim].filter(Boolean).join(" ");

  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 pb-8 pt-4 sm:px-8 sm:pt-12">
        <div className="gap-x-16 sm:grid sm:grid-cols-[minmax(0,1fr)_17rem] sm:gap-x-12 lg:grid-cols-[minmax(0,1fr)_24rem]">
          <div>
            <p className="text-soft">{label}</p>
            <h1
              aria-live="polite"
              className="mt-1 text-balance text-[1.6rem] font-semibold leading-[1.28] tracking-[-0.01em] sm:text-[2.4rem] sm:leading-[1.2]"
            >
              {question}
            </h1>
            {!recording && !thinking && <p className="mt-2 max-w-xl text-soft sm:mt-4 sm:text-lg">{help}</p>}
            {status === "idle" && !thinking && children}
          </div>
          <div className="relative mt-3 sm:col-start-2 sm:row-span-2 sm:row-start-1 sm:mt-1">
            <CameraFeed
              onMetrics={onMetrics}
              onNote={setCameraNote}
              onOff={onCameraOff}
              className="relative h-[42dvh] min-h-56 w-full sm:aspect-[4/5] sm:h-auto"
            />
            <p className="absolute inset-x-0 bottom-0 bg-ink px-3 py-2 text-white">{cameraNote}</p>
          </div>
          {!thinking && (recording || words) && (
            <p className="mt-4 text-xl leading-9 [overflow-wrap:anywhere] sm:mt-8 sm:border-t sm:border-ink sm:pt-5">
              {words || (recorder.captions ? "Start talking." : "Start talking. Your words appear when you are done.")}
              {recording && <span aria-hidden className="ml-1 inline-block h-6 w-0.5 bg-red align-[-5px]" />}
            </p>
          )}
        </div>
      </main>

      <section aria-label="Recording" className="sticky bottom-0 border-t border-line bg-white">
        <div hidden={blocked} className="mx-auto max-w-5xl px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-8">
          <div role="alert">
            {recorder.error && <p className="mb-3 text-red">{recorder.error}</p>}
            {recording && recorder.quiet && !words && (
              <p className="mb-3 text-red">We hear nothing yet. Speak up, or check that your microphone is on.</p>
            )}
          </div>
          {status === "failed" ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
              <button onClick={recorder.sendAgain} className="btn btn-red">Send it again</button>
              {recorder.live && <button onClick={onUseLive} className="link">Use the live text</button>}
              <button onClick={recorder.reset} className="link">Start over</button>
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
                  <p role="status" className="text-[0.95rem] leading-snug text-soft">
                    {thinking
                      ? "The interviewer is thinking..."
                      : status === "transcribing"
                        ? "Writing down your answer..."
                        : "Answer out loud, up to 5 minutes"}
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
