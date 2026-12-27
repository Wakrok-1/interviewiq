"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { MAX_ANSWER_SECONDS } from "@/lib/audio";

export interface StutterData {
  stutterCount: number;   // from Web Speech vs Whisper diff
  stutterExamples: string[];
  pauseCount: number;     // hesitation pauses (0.4–1.2s mid-sentence)
  blockCount: number;     // full blocks (>1.2s mid-sentence)
  pauseExamples: string[];
  fluencyScore: number;   // 0–100
}

interface WhisperWord {
  word: string;
  start: number;
  end: number;
}

/** "failed" means the recording exists but could not be sent yet. */
export type RecorderStatus = "idle" | "starting" | "recording" | "transcribing" | "failed";

interface Props {
  onStart: () => void;
  onTranscript: (text: string) => void;
  onFinalTranscript: (text: string) => void;
  onStatusChange: (status: RecorderStatus) => void;
  onStutterData: (data: StutterData) => void;
  hasAnswer: boolean;
  question?: string;
}

// The parts of the browser's speech recognition that are used here
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
  abort(): void;
}

declare global {
  interface Window {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  }
}

// --- Method 1: Web Speech vs Whisper diff ---
// Words appearing more in raw Web Speech than in Whisper clean = likely stuttered
function diffStutters(rawText: string, cleanText: string): { count: number; examples: string[] } {
  const normalize = (t: string) =>
    t.toLowerCase().replace(/[^a-z\s]/g, "").split(/\s+/).filter(Boolean);

  const rawWords = normalize(rawText);
  const cleanWords = normalize(cleanText);

  const rawCounts = new Map<string, number>();
  const cleanCounts = new Map<string, number>();
  for (const w of rawWords) rawCounts.set(w, (rawCounts.get(w) || 0) + 1);
  for (const w of cleanWords) cleanCounts.set(w, (cleanCounts.get(w) || 0) + 1);

  const examples: string[] = [];
  let count = 0;
  for (const [word, rawCount] of rawCounts) {
    const cleanCount = cleanCounts.get(word) || 0;
    const diff = rawCount - cleanCount;
    if (diff >= 1) {
      count += diff;
      examples.push(`"${word}" ×${diff}`);
    }
  }
  return { count, examples: examples.slice(0, 5) };
}

// --- Method 2: Pause detection from Whisper word timestamps ---
// Smart cases: skip sentence-ending pauses, comma pauses, and first-word gap
function detectPauses(words: WhisperWord[]): { pauseCount: number; blockCount: number; examples: string[] } {
  const HESITATION_MIN = 0.4;
  const BLOCK_MIN = 1.2;
  const SENTENCE_ENDERS = /[.!?]$/;
  const COMMA = /,$/;

  let pauseCount = 0;
  let blockCount = 0;
  const examples: string[] = [];

  for (let i = 0; i < words.length - 1; i++) {
    const gap = words[i + 1].start - words[i].end;
    const afterWord = words[i].word.trim();

    // Skip: too short (natural breath)
    if (gap < HESITATION_MIN) continue;

    // Skip: pause after sentence-ending punctuation (thinking between sentences = normal)
    if (SENTENCE_ENDERS.test(afterWord)) continue;

    // Skip: short pause after comma (natural rhythm)
    if (COMMA.test(afterWord) && gap < 1.5) continue;

    // Skip: very first gap in the answer (thinking before starting = fine)
    if (i === 0) continue;

    const nextWord = words[i + 1].word.trim();
    if (gap >= BLOCK_MIN) {
      blockCount++;
      examples.push(`${gap.toFixed(1)}s block before "${nextWord}"`);
    } else {
      pauseCount++;
      examples.push(`${gap.toFixed(1)}s pause before "${nextWord}"`);
    }
  }

  return { pauseCount, blockCount, examples: examples.slice(0, 5) };
}

// --- Combine both signals into a fluency score ---
function buildStutterData(
  diffResult: { count: number; examples: string[] },
  pauseResult: { pauseCount: number; blockCount: number; examples: string[] },
  totalWords: number
): StutterData {
  const stutterRate = totalWords > 0 ? diffResult.count / totalWords : 0;
  const pausePenalty = pauseResult.pauseCount * 3 + pauseResult.blockCount * 8;
  const fluencyScore = Math.max(0, Math.round(100 - stutterRate * 300 - pausePenalty));

  return {
    stutterCount: diffResult.count,
    stutterExamples: diffResult.examples,
    pauseCount: pauseResult.pauseCount,
    blockCount: pauseResult.blockCount,
    pauseExamples: pauseResult.examples,
    fluencyScore,
  };
}

function clock(total: number) {
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function microphoneMessage(error: unknown): string {
  const name = error instanceof Error ? error.name : "";
  if (name === "NotAllowedError") {
    return "The microphone is blocked. Allow it in your browser settings, then try again.";
  }
  if (name === "NotFoundError") return "No microphone was found. Connect one, then try again.";
  if (name === "NotReadableError") return "Another app is using the microphone. Close it, then try again.";
  return "This browser cannot record sound. Try the newest Chrome, Safari, Edge or Firefox.";
}

export default function SpeechRecorder({
  onStart,
  onTranscript,
  onFinalTranscript,
  onStatusChange,
  onStutterData,
  hasAnswer,
  question,
}: Props) {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [captions, setCaptions] = useState(true);
  const [interim, setInterim] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");

  const recorderRef = useRef<MediaRecorder | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recordingRef = useRef(false);
  const audioRef = useRef<Blob | null>(null); // kept so a failed upload can be sent again
  const rawChunksRef = useRef<string[]>([]);
  const requestRef = useRef<AbortController | null>(null);
  const aliveRef = useRef(true);

  function changeStatus(next: RecorderStatus) {
    setStatus(next);
    onStatusChange(next);
  }

  // Leaving the page must switch the microphone off
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      recordingRef.current = false;
      recognitionRef.current?.abort();
      requestRef.current?.abort();
      const recorder = recorderRef.current;
      if (recorder) {
        recorder.onstop = null;
        if (recorder.state !== "inactive") recorder.stop();
        recorder.stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Clock, which also stops the recording at the longest allowed answer
  useEffect(() => {
    if (status !== "recording") return;
    const startedAt = Date.now();
    const timer = setInterval(() => {
      const passed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(passed);
      if (passed >= MAX_ANSWER_SECONDS && recorderRef.current?.state === "recording") {
        recorderRef.current.stop();
      }
    }, 500);
    return () => clearInterval(timer);
  }, [status]);

  // Live captions are a bonus. Firefox has none, and recording works without them.
  function startCaptions() {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    setCaptions(!!Recognition);
    if (!Recognition) return;

    const rec = new Recognition();
    rec.continuous = false;
    rec.interimResults = true;
    rec.lang = "en-US";
    rec.onresult = (e) => {
      let finalText = "";
      let interimText = "";
      for (let i = 0; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += text;
        else interimText += text;
      }
      if (finalText) {
        rawChunksRef.current.push(finalText);
        onTranscript(finalText);
        setInterim("");
      } else {
        setInterim(interimText);
      }
    };
    let blocked = false;
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        blocked = true;
        setCaptions(false);
      }
    };
    rec.onend = () => {
      if (!aliveRef.current) return;
      setInterim("");
      if (recordingRef.current && !blocked) {
        setTimeout(() => { if (recordingRef.current) startCaptions(); }, 100);
      }
    };
    recognitionRef.current = rec;
    try { rec.start(); } catch { setCaptions(false); }
  }

  async function start() {
    setErrorMsg("");
    changeStatus("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!aliveRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const recorder = new MediaRecorder(stream, { audioBitsPerSecond: 64_000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
      recorder.onstop = () => {
        recordingRef.current = false;
        recognitionRef.current?.stop();
        stream.getTracks().forEach((t) => t.stop());
        setInterim("");
        audioRef.current = new Blob(chunks, { type: recorder.mimeType || chunks[0]?.type || "audio/webm" });
        transcribe();
      };
      recorderRef.current = recorder;
      rawChunksRef.current = [];
      setSeconds(0);
      onStart();
      recorder.start();
      recordingRef.current = true;
      changeStatus("recording");
      startCaptions();
    } catch (error) {
      if (!aliveRef.current) return;
      changeStatus("idle");
      setErrorMsg(microphoneMessage(error));
    }
  }

  async function transcribe() {
    const audio = audioRef.current;
    if (!audio) return;
    setErrorMsg("");
    changeStatus("transcribing");
    const request = new AbortController();
    requestRef.current = request;
    try {
      const form = new FormData();
      form.append("audio", audio, "answer");
      if (question) form.append("question", question);
      const res = await fetch("/api/transcribe", { method: "POST", body: form, signal: request.signal });
      const data = await res.json().catch(() => null);
      if (!res.ok || typeof data?.transcript !== "string") {
        throw new Error(data?.error ?? "Your answer could not be written down.");
      }
      audioRef.current = null;
      changeStatus("idle");
      if (!data.transcript) {
        setErrorMsg("No speech was heard. Check your microphone and record again.");
        return;
      }
      onFinalTranscript(data.transcript);

      const words: WhisperWord[] = data.words ?? [];
      const rawText = rawChunksRef.current.join(" ");
      onStutterData(buildStutterData(
        rawText.trim() ? diffStutters(rawText, data.transcript) : { count: 0, examples: [] },
        detectPauses(words),
        data.transcript.split(/\s+/).filter(Boolean).length
      ));
    } catch (error) {
      if (request.signal.aborted) return;
      changeStatus("failed");
      setErrorMsg(
        error instanceof TypeError
          ? "No connection. Your recording is still here."
          : `${(error as Error).message} Your recording is still here.`
      );
    }
  }

  const recording = status === "recording";
  const busy = status === "starting" || status === "transcribing";

  return (
    <div className="flex flex-col items-center gap-3">
      <button
        onClick={() => (recording ? recorderRef.current?.stop() : start())}
        disabled={busy}
        className={`flex items-center gap-2 px-6 py-3 rounded-full font-semibold text-sm transition-colors disabled:opacity-60 text-white ${
          recording ? "bg-red-700 hover:bg-red-800" : "bg-blue-600 hover:bg-blue-700"
        }`}
      >
        {recording ? <Square size={16} aria-hidden /> : <Mic size={16} aria-hidden />}
        {recording
          ? "Stop recording"
          : status === "transcribing"
            ? "Writing down your answer..."
            : status === "starting"
              ? "Starting microphone..."
              : hasAnswer
                ? "Record again"
                : "Start recording"}
      </button>

      {recording && (
        <p className="text-sm text-gray-300 tabular-nums">
          {clock(seconds)} of {clock(MAX_ANSWER_SECONDS)}
          {!captions && ". Your words appear when you stop."}
        </p>
      )}

      <div role="alert" className="text-center">
        {errorMsg && <p className="text-red-300 text-sm max-w-sm">{errorMsg}</p>}
      </div>
      {status === "failed" && (
        <button
          onClick={transcribe}
          className="px-5 py-2.5 rounded-lg text-sm font-semibold border border-gray-600 hover:border-gray-400 transition-colors"
        >
          Send the recording again
        </button>
      )}

      {interim && (
        <p className="text-gray-300 text-sm italic text-center max-w-md">&ldquo;{interim}&rdquo;</p>
      )}
    </div>
  );
}
