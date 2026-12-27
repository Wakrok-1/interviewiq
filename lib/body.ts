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
 * Looking at the camera: head not turned away, irises near the middle, and eyelids not
 * lowered. Lowered is judged against `usualOpenness`, the person's own normal, because
 * eye shapes differ.
 */
export function looksAtCamera(face: Point[], openness: number, usualOpenness: number): boolean {
  const headForward = between(across(face[NOSE_TIP], face[FACE_EDGES[0]], face[FACE_EDGES[1]]), 0.32, 0.68);
  const irisCentred = [LEFT, RIGHT].every((e) => between(across(face[e.iris], face[e.outer], face[e.inner]), 0.25, 0.75));
  return headForward && irisCentred && openness > usualOpenness * 0.6;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function readPosture(pose: Point[] | undefined, face: Point[] | undefined): Posture | null {
  if (pose) {
    const [nose, leftEar, rightEar, left, right] = [pose[0], pose[7], pose[8], pose[11], pose[12]];
    if ((left.visibility ?? 0) > 0.5 && (right.visibility ?? 0) > 0.5) {
      const ears = (leftEar.y + rightEar.y) / 2;
      const shoulders = (left.y + right.y) / 2;
      const level = Math.abs(left.y - right.y) < 0.08;
      const relaxed = shoulders >= ears + 0.08;
      const headUp = nose.y - ears <= 0.12;
      const open = Math.abs(left.x - right.x) >= 0.2;
      return level && relaxed && headUp && open ? "good" : "poor";
    }
  }
  if (!face) return null;
  // Shoulders not in the picture: go by the head only
  const [a, b] = FACE_EDGES.map((i) => face[i]);
  return Math.abs(a.x - b.x) > 0.15 && face[NOSE_TIP].y - (a.y + b.y) / 2 < 0.15 ? "good" : "poor";
}

/** One line of advice from the last few checks. */
export function hintFor(recent: BodyMetrics[]): string {
  const faces = recent.filter((m) => m.eyeContact !== null);
  if (faces.length < recent.length / 2) return "Move your face into the picture";
  if (faces.filter((m) => m.eyeContact).length < faces.length / 2) return "Look at the camera";
  const poor = recent.filter((m) => m.posture === "poor").length;
  return poor > recent.length / 2 ? "Sit up straight" : "Good, keep looking here";
}

export interface BodyReport {
  /** Percent of the answer, or null when it was seen too little to say */
  eyeContact: number | null;
  posture: number | null;
}

/** Counts the checks made during one answer. */
export class BodyTally {
  private checks = 0;
  private eyes = { seen: 0, good: 0 };
  private back = { seen: 0, good: 0 };

  add(m: BodyMetrics) {
    this.checks++;
    if (m.eyeContact !== null) {
      this.eyes.seen++;
      if (m.eyeContact) this.eyes.good++;
    }
    if (m.posture !== null) {
      this.back.seen++;
      if (m.posture === "good") this.back.good++;
    }
  }

  report(): BodyReport {
    // At least 3 seconds of checks, and visible for half of them
    const share = ({ seen, good }: { seen: number; good: number }) =>
      seen >= 30 && seen >= this.checks / 2 ? Math.round((good / seen) * 100) : null;
    return { eyeContact: share(this.eyes), posture: share(this.back) };
  }
}
