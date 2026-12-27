import type { BodyReport } from "@/lib/body";
import type { AIFeedback } from "@/lib/feedback";
import type { Score } from "@/lib/score";
import type { SpeechReport } from "@/lib/speech";

interface Props {
  feedback: AIFeedback;
  score: Score;
  speech: SpeechReport | null;
  body: BodyReport | null;
}

function paceNote(pace: number) {
  if (pace > 170) return "which is fast. Slow down a little.";
  if (pace < 100) return "which is slow. Try a little faster.";
  return "which is easy to follow.";
}

export default function Results({ feedback, score, speech, body }: Props) {
  const slips = speech ? speech.fillers + speech.repeats + speech.pauses : 0;
  const facts = [
    speech?.fluency == null &&
      `${speech ? "Your answer was too short to judge fluency" : "Fluency could not be measured this time"}, so it is not in the score.`,
    speech?.pace != null && `You spoke ${speech.pace} words a minute, ${paceNote(speech.pace)}`,
    body?.eyeContact != null && `You looked at the camera for ${body.eyeContact}% of the time.`,
    body?.posture != null && `You sat well for ${body.posture}% of the time.`,
    body?.eyeContact == null && "Eye contact was not measured.",
  ].filter((fact): fact is string => !!fact);

  return (
    <div className="space-y-6">
      <dl className="border-t border-ink pt-4">
        {score.parts.map((part) => (
          <div key={part.label} className="flex justify-between gap-4 py-1">
            <dt>
              {part.label === "Fluency" && speech
                ? `Fluency, ${slips} slip${slips === 1 ? "" : "s"} in ${speech.words} words`
                : part.label}
            </dt>
            <dd className="font-semibold">{part.score}</dd>
          </div>
        ))}
      </dl>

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
      <div className="space-y-1 text-soft">
        {facts.map((fact) => <p key={fact}>{fact}</p>)}
      </div>
    </div>
  );
}
