import { useCallback, useRef } from "react";
import { BodyTally, type BodyMetrics, type BodyReport } from "@/lib/body";
import type { RecorderStatus } from "./use-recorder";

/** Adds up what the camera sees while an answer is being recorded. */
export function useBodyReport() {
  const tally = useRef<BodyTally | null>(null); // only set while recording
  const last = useRef<BodyReport | null>(null);

  const onMetrics = useCallback((m: BodyMetrics) => tally.current?.add(m, performance.now()), []);
  const onStatusChange = useCallback((status: RecorderStatus) => {
    if (status === "recording") tally.current = new BodyTally();
    else if (tally.current) {
      last.current = tally.current.report();
      tally.current = null;
    }
  }, []);
  /** The report of the answer that was just recorded */
  const lastReport = useCallback(() => last.current, []);

  return { onMetrics, onStatusChange, lastReport };
}
