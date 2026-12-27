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
  distance: Distance | null;
}

export type Distance = "far" | "close" | "fine";

// Face landmark numbers
const LEFT = { iris: 468, inner: 133, outer: 33, upper: 159, lower: 145 };
const RIGHT = { iris: 473, inner: 362, outer: 263, upper: 386, lower: 374 };
const NOSE_TIP = 1;
const CHIN = 152;
const FACE_EDGES = [234, 454];

const between = (n: number, low: number, high: number) => n > low && n < high;
const across = (point: Point, from: Point, to: Point) => (point.x - from.x) / (to.x - from.x || 1e-6);

/** A square of the picture, in pixels */
export interface Region {
  x: number;
  y: number;
  side: number;
}

/**
 * The square around the head, found with the body model. The face model misses faces that are
 * small in the picture, so it gets this zoomed part instead of the whole room. Stays where it
 * was for small movements, because the face model follows a steady picture better.
 */
export function headRegion(pose: Point[] | undefined, width: number, height: number, old: Region | null): Region | null {
  if (!pose || (pose[0].visibility ?? 0) < 0.5) return null;
  const across = Math.hypot((pose[11].x - pose[12].x) * width, (pose[11].y - pose[12].y) * height);
  const ears = Math.hypot((pose[7].x - pose[8].x) * width, (pose[7].y - pose[8].y) * height);
  const side = Math.min(width, height, Math.max(across * 1.3, ears * 2.5, 120));
  const [x, y] = [pose[0].x * width, pose[0].y * height];
  if (old) {
    const moved = Math.hypot(x - (old.x + old.side / 2), y - (old.y + old.side / 2));
    if (moved < old.side * 0.12 && Math.abs(side - old.side) < old.side * 0.2) return old;
  }
  const inside = (middle: number, size: number) => Math.min(Math.max(middle - side / 2, 0), size - side);
  return { x: inside(x, width), y: inside(y, height), side };
}

// Below this many pixels across the face, the irises start to drift. Measured with the real model.
const FAR_PIXELS = 50;

/**
 * Whether the person sits too far or too close to judge. `width` is the width of the picture
 * that `face` was read from, in camera pixels, and `room` the width of the whole picture.
 * Close is only a problem once the shoulders have left the picture.
 */
export function readDistance(face: Point[], width: number, room: number, shouldersSeen: boolean): Distance {
  const share = Math.abs(face[FACE_EDGES[1]].x - face[FACE_EDGES[0]].x);
  if (share * width < FAR_PIXELS) return "far";
  return (share * width) / room > 0.45 && !shouldersSeen ? "close" : "fine";
}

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
  const most = (distance: Distance) => recent.filter((m) => m.distance === distance).length > recent.length / 2;
  if (most("far")) return "Come a little closer";
  if (most("close")) return "Move back a little, so your shoulders are in the picture";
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
