import { NextRequest, NextResponse } from "next/server";
import { apiError, groqError, guard } from "@/lib/api-guard";
import { audioFileName, MAX_AUDIO_BYTES } from "@/lib/audio";

export const maxDuration = 60;

const CONTEXT =
  "Answer about work experience, software development, IT, third-party tools, APIs, frameworks, company policies.";

// Keeps repetitions and fillers, and gives word times for finding pauses
const VERBATIM_PROMPT =
  "Transcribe exactly as spoken. Preserve all word repetitions, stutters, false starts, and filler sounds like um, uh, umm, uhh. Do not remove or clean up any repeated words. Example: 'I I I was um um going to the the store'";

function whisper(key: string, audio: Blob, fileName: string, options: Record<string, string | string[]>) {
  const form = new FormData();
  form.append("file", audio, fileName);
  form.append("model", "whisper-large-v3");
  form.append("language", "en");
  for (const [name, value] of Object.entries(options)) {
    for (const one of [value].flat()) form.append(name, one);
  }
  return fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
    signal: AbortSignal.timeout(45_000),
  });
}

export async function POST(req: NextRequest) {
  const refused = guard(req, "transcribe");
  if (refused) return refused;

  const key = process.env.GROQ_API_KEY;
  if (!key) {
    console.error("GROQ_API_KEY is not set");
    return apiError("The AI is not set up on this site yet.", 503);
  }

  // Check the announced size first, so a huge upload is not read into memory
  if (Number(req.headers.get("content-length") ?? 0) > MAX_AUDIO_BYTES + 10_000) {
    return apiError("The recording is too big. Keep your answer under 5 minutes.", 413);
  }

  const formData = await req.formData().catch(() => null);
  const audio = formData?.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return apiError("The recording is empty.", 400);
  if (audio.size > MAX_AUDIO_BYTES) {
    return apiError("The recording is too big. Keep your answer under 5 minutes.", 413);
  }
  const fileName = audioFileName(audio.type);
  if (!fileName) return apiError("This recording format is not supported.", 415);

  const asked = formData?.get("question");
  const question = typeof asked === "string" ? asked.slice(0, 500) : "";

  try {
    const [cleanRes, verbatimRes] = await Promise.all([
      whisper(key, audio, fileName, {
        prompt: question ? `Interview question: "${question}". ${CONTEXT}` : CONTEXT,
      }),
      whisper(key, audio, fileName, {
        response_format: "verbose_json",
        "timestamp_granularities[]": ["word", "segment"],
        prompt: VERBATIM_PROMPT,
        temperature: "0",
      }).catch(() => null), // only used for fluency, the answer works without it
    ]);
    if (!cleanRes.ok) return groqError(cleanRes, "transcription");

    const clean = await cleanRes.json();
    const verbatim = verbatimRes?.ok ? await verbatimRes.json().catch(() => null) : null;
    // Whisper writes things like "Thank you." for silence, but it also says how sure it is
    const segments: { no_speech_prob?: number }[] = Array.isArray(verbatim?.segments) ? verbatim.segments : [];
    const silent = segments.length > 0 && segments.every((s) => (s.no_speech_prob ?? 0) > 0.6);
    return NextResponse.json({
      transcript: !silent && typeof clean.text === "string" ? clean.text.trim() : "",
      verbatim: typeof verbatim?.text === "string" ? verbatim.text.trim() : "",
      words: Array.isArray(verbatim?.words) ? verbatim.words : [],
    });
  } catch (error) {
    console.error("Transcription request failed", error);
    return apiError("The transcription took too long. Try again.", 504);
  }
}
