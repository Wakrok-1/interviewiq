"use client";

import { useEffect, useRef, useState } from "react";
import { FaceLandmarker, PoseLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

interface FaceMetrics {
  eyeContact: boolean;
  posture: "good" | "poor" | "unknown";
}

interface Props {
  onMetrics: (metrics: FaceMetrics) => void;
  className?: string;
}

// Face landmark indices
const L_IRIS = 468;
const R_IRIS = 473;
const L_EYE_INNER = 133;
const L_EYE_OUTER = 33;
const R_EYE_INNER = 362;
const R_EYE_OUTER = 263;
const L_EYE_UPPER = 159;
const L_EYE_LOWER = 145;
const R_EYE_UPPER = 386;
const R_EYE_LOWER = 374;

// Pose landmark indices
const POSE_LEFT_SHOULDER = 11;
const POSE_RIGHT_SHOULDER = 12;
const POSE_LEFT_EAR = 7;
const POSE_RIGHT_EAR = 8;
const POSE_NOSE = 0;

// Module-level cache — persists across navigations, loads once
let cachedFace: FaceLandmarker | null = null;
let cachedPose: PoseLandmarker | null = null;
let loadingPromise: Promise<void> | null = null;

// Must match the installed package, otherwise a new release can break the camera
const VISION = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm";
const MODELS = "https://storage.googleapis.com/mediapipe-models";

async function loadModels(delegate: "GPU" | "CPU") {
  const vision = await FilesetResolver.forVisionTasks(VISION);
  [cachedFace, cachedPose] = await Promise.all([
    FaceLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: `${MODELS}/face_landmarker/face_landmarker/float16/1/face_landmarker.task`, delegate },
      runningMode: "VIDEO",
      numFaces: 1,
    }),
    PoseLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath: `${MODELS}/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`, delegate },
      runningMode: "VIDEO",
      numPoses: 1,
    }),
  ]);
}

function getModels(): Promise<void> {
  if (cachedFace && cachedPose) return Promise.resolve();
  loadingPromise ??= loadModels("GPU")
    .catch(() => loadModels("CPU"))
    .catch((error) => {
      loadingPromise = null; // so the next visit can try again
      throw error;
    });
  return loadingPromise;
}

// Ten checks a second are enough, and keep the phone cool
const CHECK_EVERY_MS = 100;
// Majority vote over the last checks, so a blink does not count
const SMOOTH_FRAMES = 6;
const eyeContactBuffer: boolean[] = [];
const postureBuffer: Array<"good" | "poor"> = [];

function smoothBool(buffer: boolean[], value: boolean): boolean {
  buffer.push(value);
  if (buffer.length > SMOOTH_FRAMES) buffer.shift();
  return buffer.filter(Boolean).length > buffer.length / 2;
}

function smoothPosture(buffer: Array<"good" | "poor">, value: "good" | "poor"): "good" | "poor" {
  buffer.push(value);
  if (buffer.length > SMOOTH_FRAMES) buffer.shift();
  return buffer.filter((v) => v === "good").length > buffer.length / 2 ? "good" : "poor";
}

export default function CameraFeed({ onMetrics, className }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onMetricsRef = useRef(onMetrics);
  const [camera, setCamera] = useState<"starting" | "on" | "blocked" | "missing" | "error">("starting");
  const [model, setModel] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => { onMetricsRef.current = onMetrics; }, [onMetrics]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let frame = 0;
    let lastCheck = 0;

    async function init() {
      // Show the camera first. The model is a big download and may fail on its own.
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 640, height: 480 },
          audio: false,
        });
        const video = videoRef.current;
        if (stopped || !video) {
          opened.getTracks().forEach((t) => t.stop());
          return;
        }
        stream = opened;
        video.srcObject = opened;
        await video.play().catch(() => { /* the browser starts it on the next tap */ });
        if (stopped) return;
        setCamera("on");
      } catch (error) {
        if (stopped) return;
        const name = error instanceof Error ? error.name : "";
        setCamera(name === "NotAllowedError" ? "blocked" : name === "NotFoundError" ? "missing" : "error");
        return;
      }

      try {
        await getModels();
        if (stopped) return;
        setModel("ready");
        detect();
      } catch {
        if (!stopped) setModel("failed");
      }
    }

    function detect() {
      if (stopped) return;
      frame = requestAnimationFrame(detect);
      const video = videoRef.current;
      const now = performance.now();
      if (!video || !cachedFace || !cachedPose || video.readyState < 2 || now - lastCheck < CHECK_EVERY_MS) return;
      lastCheck = now;

      let faceResult, poseResult;
      try {
        faceResult = cachedFace.detectForVideo(video, now);
        poseResult = cachedPose.detectForVideo(video, now);
      } catch {
        cancelAnimationFrame(frame);
        setModel("failed");
        onMetricsRef.current({ eyeContact: false, posture: "unknown" });
        return;
      }

      // --- Eye contact ---
      let rawEyeContact = false;
      if (faceResult.faceLandmarks?.length) {
        const lm = faceResult.faceLandmarks[0];

        // Eye Aspect Ratio — checks if eyes are actually open
        const leftEAR = Math.abs(lm[L_EYE_UPPER].y - lm[L_EYE_LOWER].y) /
          (Math.abs(lm[L_EYE_INNER].x - lm[L_EYE_OUTER].x) + 1e-6);
        const rightEAR = Math.abs(lm[R_EYE_UPPER].y - lm[R_EYE_LOWER].y) /
          (Math.abs(lm[R_EYE_INNER].x - lm[R_EYE_OUTER].x) + 1e-6);
        const eyesOpen = leftEAR > 0.02 && rightEAR > 0.02;

        // Iris horizontal centering
        const leftRatio = (lm[L_IRIS].x - lm[L_EYE_OUTER].x) /
          (lm[L_EYE_INNER].x - lm[L_EYE_OUTER].x + 1e-6);
        const rightRatio = (lm[R_IRIS].x - lm[R_EYE_OUTER].x) /
          (lm[R_EYE_INNER].x - lm[R_EYE_OUTER].x + 1e-6);
        const iriscentred = leftRatio > 0.25 && leftRatio < 0.75 &&
          rightRatio > 0.25 && rightRatio < 0.75;

        rawEyeContact = eyesOpen && iriscentred;
      }

      // --- Posture (body-based via PoseLandmarker) ---
      let rawPosture: "good" | "poor" = "poor";
      if (poseResult.landmarks?.length) {
        const lm = poseResult.landmarks[0];
        const ls = lm[POSE_LEFT_SHOULDER];
        const rs = lm[POSE_RIGHT_SHOULDER];
        const le = lm[POSE_LEFT_EAR];
        const re = lm[POSE_RIGHT_EAR];
        const nose = lm[POSE_NOSE];

        // Check visibility — if landmarks aren't visible, posture is unknown
        const shouldersVisible = (ls.visibility ?? 0) > 0.5 && (rs.visibility ?? 0) > 0.5;

        if (shouldersVisible) {
          // 1. Shoulders should be roughly level (not heavily tilted)
          const shoulderTilt = Math.abs(ls.y - rs.y);

          // 2. Shoulders should not be raised too high (toward ears)
          const earMidY = (le.y + re.y) / 2;
          const shoulderMidY = (ls.y + rs.y) / 2;
          const shouldersRaised = shoulderMidY < earMidY + 0.08; // shoulders too close to ears

          // 3. Head should not be pitched too far down (nose much lower than ears)
          const noseDrop = nose.y - earMidY;
          const headDown = noseDrop > 0.12;

          // 4. Shoulders should be wide enough (not hunched/rounded forward)
          const shoulderWidth = Math.abs(ls.x - rs.x);
          const tooNarrow = shoulderWidth < 0.2;

          rawPosture = shoulderTilt < 0.08 && !shouldersRaised && !headDown && !tooNarrow
            ? "good"
            : "poor";
        } else {
          // Fallback to face-only if pose not visible
          if (faceResult.faceLandmarks?.length) {
            const lm = faceResult.faceLandmarks[0];
            const earSpan = Math.abs(lm[234].x - lm[454].x);
            const earMidY = (lm[234].y + lm[454].y) / 2;
            const noseDrop = lm[1].y - earMidY;
            rawPosture = earSpan > 0.15 && noseDrop < 0.15 ? "good" : "poor";
          }
        }
      } else if (faceResult.faceLandmarks?.length) {
        // No pose detected — face fallback
        const lm = faceResult.faceLandmarks[0];
        const earSpan = Math.abs(lm[234].x - lm[454].x);
        const earMidY = (lm[234].y + lm[454].y) / 2;
        const noseDrop = lm[1].y - earMidY;
        rawPosture = earSpan > 0.15 && noseDrop < 0.15 ? "good" : "poor";
      }

      if (!faceResult.faceLandmarks?.length && !poseResult.landmarks?.length) {
        onMetricsRef.current({ eyeContact: false, posture: "unknown" });
        return;
      }

      onMetricsRef.current({
        eyeContact: smoothBool(eyeContactBuffer, rawEyeContact),
        posture: smoothPosture(postureBuffer, rawPosture),
      });
    }

    init();

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      // Don't close models — cached for reuse
    };
  }, []);

  const problem = {
    blocked: ["The camera is blocked", "Allow it in your browser settings. You can still practise without it."],
    missing: ["No camera was found", "You can still practise without it."],
    error: ["The camera did not start", "Another app may be using it. You can still practise without it."],
  };

  return (
    <div className={className ?? "relative rounded-xl overflow-hidden bg-gray-900 aspect-video w-full"}>
      <video
        ref={videoRef}
        className="w-full h-full object-cover scale-x-[-1]"
        aria-label="Your camera"
        muted
        playsInline
      />

      {camera === "starting" && (
        <div className="absolute inset-0 flex items-center justify-center bg-gray-900">
          <p className="text-sm text-gray-300">Starting your camera...</p>
        </div>
      )}

      {camera !== "starting" && camera !== "on" && (
        <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-gray-900 px-6 text-center">
          <p className="text-sm font-semibold text-white">{problem[camera][0]}</p>
          <p className="text-sm text-gray-300">{problem[camera][1]}</p>
        </div>
      )}

      {camera === "on" && model !== "ready" && (
        <p role="status" className="absolute inset-x-0 bottom-0 bg-gray-950/85 px-4 py-2 text-sm text-gray-200">
          {model === "loading"
            ? "Loading the eye contact and posture check. You can start already."
            : "Eye contact and posture cannot be checked right now. Your answer still gets feedback."}
        </p>
      )}
    </div>
  );
}
