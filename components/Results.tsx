import type { BodyReport, Share } from "@/lib/body";
import type { AIFeedback } from "@/lib/feedback";
import type { Score } from "@/lib/score";
import type { SpeechReport } from "@/lib/speech";

interface Props {
  feedback: AIFeedback;
  score: Score;
  speech: SpeechReport | null;
}

function paceNote(pace: number) {
  if (pace > 170) return "fast, slow down a little";
  if (pace < 100) return "slow, try a little faster";
  return "easy to follow";
}

const list = "border-t border-ink pt-3";
const row = "flex items-baseline justify-between gap-4 py-1";

export default function Results({ feedback, score, speech }: Props) {
  const slips = speech ? speech.fillers + speech.repeats + speech.pauses : 0;
  return (
    <div className="space-y-6">
      <dl className={list}>
        {score.parts.map((part) => (
          <div key={part.label} className={row}>
            <dt>
              {part.label}
              {part.label === "Fluency" && slips > 0 && (
                <>, <span className="mark">{slips} slip{slips === 1 ? "" : "s"}</span></>
              )}
            </dt>
            <dd className="shrink-0 font-semibold">
              {part.score}<span className="font-normal text-soft">/100</span>
            </dd>
          </div>
        ))}
        {speech?.pace != null && (
          <div className={`${row} text-soft`}>
            <dt>Pace, {paceNote(speech.pace)}</dt>
            <dd className="shrink-0">{speech.pace} words a minute</dd>
          </div>
        )}
      </dl>
      {score.held && (
        <p className="text-soft">
          The total is held down because the answer missed the question. Good grammar cannot make up for that.
        </p>
      )}
      {speech?.fluency == null && (
        <p className="text-soft">
          {speech ? "The answer was too short to judge fluency" : "Fluency could not be measured this time"}, so it is
          not in the score.
        </p>
      )}

      {feedback.strengths.length > 0 && (
        <section>
          <h2 className="font-semibold">What worked</h2>
          {feedback.strengths.map((text) => <p key={text} className="mt-1">{text}</p>)}
        </section>
      )}
      {feedback.tip && (
        <section>
          <h2 className="font-semibold">Try this next time</h2>
          <p className="mt-1">{feedback.tip}</p>
        </section>
      )}
    </div>
  );
}

const WHY = {
  "not ready": "Not measured. The camera check was not ready yet.",
  "too short": "Not measured. The recording was too short.",
};

/** What the camera saw. Kept apart, because it does not change the score. */
export function OnCamera({ body, cameraOff }: { body: BodyReport; cameraOff: boolean }) {
  const value = (share: Share, unseen: string) =>
    typeof share === "number" ? `${share}% of the time` : share === "not in view" ? unseen : cameraOff ? "The camera was off" : WHY[share];
  const rows = [
    ["Looking at the camera", value(body.eyeContact, "Not measured. Your face was out of the picture or too far away.")],
    ["Sitting straight", value(body.posture, "Not measured. Your shoulders were out of the picture.")],
  ];
  return (
    <section>
      <h2 className="font-semibold">On camera</h2>
      <dl className="mt-1">
        {rows.map(([label, text]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 py-1">
            <dt>{label}</dt>
            <dd className={text.includes("%") ? "font-semibold" : "text-soft"}>{text}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-1 text-soft">A rough check. It is not part of the score.</p>
    </section>
  );
}
