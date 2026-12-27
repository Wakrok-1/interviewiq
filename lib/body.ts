export interface Point {
  x: number;
  y: number;
  visibility?: number;
}

export type Posture = "good" | "poor";

/** One look at the camera picture. null means it could not be seen. */
export interface BodyMetrics {
  eyeContact: boolean | null;
  posture: Posture | null;
}

// Face landmark numbers
const LEFT = { iris: 468, inner: 133, outer: 33, upper: 159, lower: 145 };
const RIGHT = { iris: 473, inner: 362, outer: 263, upper: 386, lower: 374 };
const NOSE_TIP = 1;
const CHIN = 152;
const FACE_EDGES = [234, 454];

const between = (n: number, low: number, high: number) => n > low && n < high;
const across = (point: Point, from: Point, to: Point) => (point.x - from.x) / (to.x - from.x || 1e-6);

/** How open the eyes are, compared with their width. `aspect` is video width / height. */
export function eyeOpenness(face: Point[], aspect: number): number {
  const one = (e: typeof LEFT) =>
    Math.abs(face[e.upper].y - face[e.lower].y) / (Math.abs(face[e.inner].x - face[e.outer].x) * aspect || 1e-6);
  return (one(LEFT) + one(RIGHT)) / 2;
}

/**
 * Looking at the camera: head not turned away or dropped, irises near the middle, and eyelids not
 * lowered. Lowered is judged against `usualOpenness`, the person's own normal, because
 * eye shapes differ.
 */
export function looksAtCamera(face: Point[], openness: number, usualOpenness: number): boolean {
  const headForward = between(across(face[NOSE_TIP], face[FACE_EDGES[0]], face[FACE_EDGES[1]]), 0.32, 0.68);
  const irisCentred = [LEFT, RIGHT].every((e) => between(across(face[e.iris], face[e.outer], face[e.inner]), 0.25, 0.75));
  // Where the nose sits between eyes and chin. About 0.38 when level, more when the head drops.
  const eyes = (face[LEFT.outer].y + face[RIGHT.outer].y) / 2;
  const headLevel = between((face[NOSE_TIP].y - eyes) / (face[CHIN].y - eyes || 1e-6), 0.2, 0.55);
  return headForward && headLevel && irisCentred && openness > usualOpenness * 0.6;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export interface Shoulders {
  /** Slope of the shoulders, 0 is level */
  slope: number;
  /** Height of the ears above the shoulders */
  neck: number;
}

/**
 * Everything is measured in shoulder widths, so sitting close, sitting far away, a phone and a
 * laptop give the same numbers. null when the shoulders are not in the picture.
 */
export function readShoulders(pose: Point[] | undefined, aspect: number): Shoulders | null {
  if (!pose) return null;
  const [leftEar, rightEar, left, right] = [pose[7], pose[8], pose[11], pose[12]];
  if ([left, right].some((p) => (p.visibility ?? 0) < 0.5 || p.y > 1)) return null;
  const width = Math.hypot((left.x - right.x) * aspect, left.y - right.y) || 1e-6;
  return {
    slope: Math.abs(left.y - right.y) / width,
    neck: ((left.y + right.y) / 2 - (leftEar.y + rightEar.y) / 2) / width,
  };
}

/** Good: shoulders about level, and not sunk compared with how this person usually sits. */
export function readPosture(shoulders: Shoulders | null, usualNeck: number): Posture | null {
  if (!shoulders) return null;
  return shoulders.slope < 0.36 && shoulders.neck > Math.max(0.3, usualNeck * 0.8) ? "good" : "poor";
}

/** One line of advice from the last few checks. */
export function hintFor(recent: BodyMetrics[]): string {
  const faces = recent.filter((m) => m.eyeContact !== null);
  if (faces.length < recent.length / 2) return "Move your face into the picture";
  if (faces.filter((m) => m.eyeContact).length < faces.length / 2) return "Look at the camera";
  const poor = recent.filter((m) => m.posture === "poor").length;
  return poor > recent.length / 2 ? "Sit up straight" : "Good, keep looking here";
}

/** A percentage of the answer, or why there is none */
export type Share = number | "not ready" | "too short" | "not in view";

export interface BodyReport {
  eyeContact: Share;
  posture: Share;
}

/** Adds up the checks made during one answer, by time, so slow phones count the same. */
export class BodyTally {
  private last: number | null = null;
  private total = 0;
  private eyes = { seen: 0, good: 0 };
  private back = { seen: 0, good: 0 };

  /** `now` is in milliseconds */
  add(m: BodyMetrics, now: number) {
    // A check stands for the time since the one before, but not for a long stop
    const time = this.last === null ? 0 : Math.min(now - this.last, 1000);
    this.last = now;
    this.total += time;
    if (m.eyeContact !== null) {
      this.eyes.seen += time;
      if (m.eyeContact) this.eyes.good += time;
    }
    if (m.posture !== null) {
      this.back.seen += time;
      if (m.posture === "good") this.back.good += time;
    }
  }

  report(): BodyReport {
    const share = ({ seen, good }: { seen: number; good: number }): Share => {
      if (this.last === null) return "not ready";
      if (this.total < 2000) return "too short";
      return seen < this.total / 2 ? "not in view" : Math.round((good / seen) * 100);
    };
    return { eyeContact: share(this.eyes), posture: share(this.back) };
  }
}
