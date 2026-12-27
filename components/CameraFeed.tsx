"use client";

import { useEffect, useRef, useState } from "react";
import { FaceLandmarker, PoseLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { VideoOff } from "lucide-react";
import { eyeOpenness, headRegion, hintFor, looksAtCamera, median, readDistance, readPosture, readShoulders, type BodyMetrics, type Region } from "@/lib/body";

interface Props {
  onMetrics: (metrics: BodyMetrics) => void;
  /** One short line about the camera: a problem, or advice while practising */
  onNote: (note: string) => void;
  onOff: (off: boolean) => void;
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
const NO_CHECK = "Eye contact cannot be checked right now. Your answer still gets marked.";
// Advice looks at the last 1.5 seconds, so a blink changes nothing
const HINT_CHECKS = 15;
// Remembers about 30 seconds of eyelid and shoulder height, to know this person's normal
const NORMAL_CHECKS = 300;

export default function CameraFeed({ onMetrics, onNote, onOff, className }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const onMetricsRef = useRef(onMetrics);
  const onNoteRef = useRef(onNote);
  const onOffRef = useRef(onOff);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    onMetricsRef.current = onMetrics;
    onNoteRef.current = onNote;
    onOffRef.current = onOff;
  }, [onMetrics, onNote, onOff]);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let stopped = false;
    let frame = 0;
    let lastCheck = 0;
    const openness: number[] = [];
    const necks: number[] = [];
    const zoom = document.createElement("canvas");
    zoom.width = zoom.height = 384;
    const zoomed = zoom.getContext("2d");
    let region: Region | null = null;
    const recent: BodyMetrics[] = [];
    const note = (text: string) => onNoteRef.current(text);

    async function init() {
      // Show the camera first. The model is a big download and may fail on its own.
      try {
        const opened = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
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
        note("Getting the camera check ready. You can start already.");
      } catch (error) {
        if (stopped) return;
        const name = error instanceof Error ? error.name : "";
        setFailed(true);
        onOffRef.current(true);
        note(
          name === "NotAllowedError"
            ? "The camera is blocked. You can still practise without it."
            : name === "NotFoundError"
              ? "No camera was found. You can still practise without it."
              : "The camera did not start. You can still practise without it."
        );
        return;
      }

      try {
        await getModels();
        if (stopped) return;
        detect();
      } catch {
        if (!stopped) note(NO_CHECK);
      }
    }

    function detect() {
      if (stopped) return;
      frame = requestAnimationFrame(detect);
      const video = videoRef.current;
      const now = performance.now();
      if (!video || !cachedFace || !cachedPose || video.readyState < 2 || now - lastCheck < CHECK_EVERY_MS) return;
      lastCheck = now;
      // iPhones can pause the picture when the microphone starts
      if (video.paused) video.play().catch(() => {});

      let faceResult, poseResult;
      try {
        poseResult = cachedPose.detectForVideo(video, now);
        // Zoom in on the head, so sitting far away works too
        region = headRegion(poseResult.landmarks?.[0], video.videoWidth, video.videoHeight, region);
        if (region && zoomed) {
          zoomed.drawImage(video, region.x, region.y, region.side, region.side, 0, 0, zoom.width, zoom.height);
          faceResult = cachedFace.detectForVideo(zoom, now);
        } else {
          faceResult = cachedFace.detectForVideo(video, now);
        }
      } catch {
        cancelAnimationFrame(frame);
        note(NO_CHECK);
        onMetricsRef.current({ eyeContact: null, posture: null, distance: null });
        return;
      }

      const aspect = video.videoWidth / video.videoHeight;
      const face = faceResult.faceLandmarks?.[0];
      let eyeContact: boolean | null = null;
      if (face) {
        const open = eyeOpenness(face, region ? 1 : aspect);
        openness.push(open);
        if (openness.length > NORMAL_CHECKS) openness.shift();
        eyeContact = looksAtCamera(face, open, median(openness));
      }
      const shoulders = readShoulders(poseResult.landmarks?.[0], aspect);
      if (shoulders) {
        necks.push(shoulders.neck);
        if (necks.length > NORMAL_CHECKS) necks.shift();
      }
      const distance = face ? readDistance(face, region?.side ?? video.videoWidth, video.videoWidth, shoulders !== null) : null;
      // From far away the irises are a few pixels, so say nothing instead of guessing
      if (distance === "far") eyeContact = null;
      const metrics = { eyeContact, posture: readPosture(shoulders, median(necks)), distance };
      onMetricsRef.current(metrics);
      recent.push(metrics);
      if (recent.length > HINT_CHECKS) recent.shift();
      if (recent.length === HINT_CHECKS) note(hintFor(recent));
    }

    init();

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((t) => t.stop());
      // Don't close models — cached for reuse
    };
  }, []);

  return (
    <div className={`overflow-hidden bg-mist ${className}`}>
      <video
        ref={videoRef}
        className="absolute inset-0 h-full w-full object-cover object-[50%_25%] scale-x-[-1]"
        aria-label="Your camera"
        muted
        playsInline
      />
      {failed && (
        <div className="absolute inset-0 grid place-items-center bg-mist text-soft">
          <VideoOff size={28} aria-label="Camera off" />
        </div>
      )}
    </div>
  );
}
