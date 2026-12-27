import { after } from "next/server";
import { takeTurn } from "./limits";

const TEXTS = {
  "ai-down": "InterviewIQ: no AI answered, so people cannot get feedback right now.",
  "ai-backup": "InterviewIQ: the main AI failed. The backup is doing the work.",
  "whisper-down": "InterviewIQ: recordings cannot be written down right now.",
  "whisper-backup": "InterviewIQ: the main transcription failed. The backup is doing the work.",
};

/**
 * Sends a short message to ALERT_URL, at most once an hour for each kind. Works with ntfy.sh.
 * It never holds anything a user said, only what broke.
 */
export function alertOwner(kind: keyof typeof TEXTS, detail: string) {
  const url = process.env.ALERT_URL;
  if (!url) return;
  after(async () => {
    if ((await takeTurn(`alert:${kind}`, 1, 3600)) > 0) return;
    await fetch(url, { method: "POST", body: `${TEXTS[kind]} (${detail})`, signal: AbortSignal.timeout(5000) }).catch(() =>
      console.error("The alert could not be sent")
    );
  });
}
