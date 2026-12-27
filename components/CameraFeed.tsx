"use client";

import { useEffect, useRef, useState } from "react";
import { FaceLandmarker, PoseLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { eyeOpenness, looksAtCamera, median, readPosture, type BodyMetrics } from "@/lib/body";

interface Props {
  onMetrics: (metrics: BodyMetrics) => void;
  className?: string;
}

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
// Remembers about 30 seconds of eyelid height, to know this person's normal
const OPENNESS_CHECKS = 300;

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
    const openness: number[] = [];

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
        onMetricsRef.current({ eyeContact: null, posture: null });
        return;
      }

      const face = faceResult.faceLandmarks?.[0];
      let eyeContact: boolean | null = null;
      if (face) {
        const open = eyeOpenness(face, video.videoWidth / video.videoHeight);
        openness.push(open);
        if (openness.length > OPENNESS_CHECKS) openness.shift();
        eyeContact = looksAtCamera(face, open, median(openness));
      }
      onMetricsRef.current({ eyeContact, posture: readPosture(poseResult.landmarks?.[0], face) });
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
