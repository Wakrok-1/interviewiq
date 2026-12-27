/** Vercel refuses request bodies above 4.5 MB, so stay a little under it. */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
/** Longest answer. At 64 kbit/s this is about 2.4 MB. */
export const MAX_ANSWER_SECONDS = 5 * 60;

/** Whisper reads the format from the file name, and iPhones record mp4, not webm. */
export function audioFileName(type: string): string | null {
  const mime = type.split(";")[0].trim().toLowerCase();
  const ext: Record<string, string> = {
    "audio/webm": "webm",
    "video/webm": "webm",
    "audio/mp4": "mp4",
    "video/mp4": "mp4",
    "audio/x-m4a": "m4a",
    "audio/ogg": "ogg",
    "audio/mpeg": "mp3",
    "audio/wav": "wav",
  };
  return ext[mime] ? `answer.${ext[mime]}` : null;
}
