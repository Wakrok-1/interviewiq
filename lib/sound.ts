/** Loudness of normal speech is far above this. A quiet room is far below it. */
export const SPEECH_LEVEL = 0.01;
/** Long enough to take a breath first, short enough not to waste an answer */
export const QUIET_MS = 5000;

export function loudness(samples: ArrayLike<number>): number {
  let sum = 0;
  for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
  return samples.length ? Math.sqrt(sum / samples.length) : 0;
}

/**
 * Calls `onQuiet(true)` when nothing was heard in the first seconds, and `onQuiet(false)` once
 * there is sound. Says nothing when the browser cannot measure, so it never warns by mistake.
 * Returns a function that stops it.
 */
export function watchForSound(stream: MediaStream, onQuiet: (quiet: boolean) => void): () => void {
  let context: AudioContext;
  try {
    context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    context.resume().catch(() => {});
    const samples = new Float32Array(analyser.fftSize);
    let measured = 0;
    let warned = false;
    const timer = setInterval(() => {
      if (context.state !== "running") return;
      analyser.getFloatTimeDomainData(samples);
      if (loudness(samples) > SPEECH_LEVEL) {
        if (warned) onQuiet(false);
        stop();
        return;
      }
      measured += 100;
      if (!warned && measured >= QUIET_MS) {
        warned = true;
        onQuiet(true);
      }
    }, 100);
    const stop = () => {
      clearInterval(timer);
      if (context.state !== "closed") context.close().catch(() => {});
    };
    return stop;
  } catch {
    return () => {};
  }
}
