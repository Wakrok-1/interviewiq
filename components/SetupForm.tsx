import { useState } from "react";
import { MAX_JOB, MAX_TEXT, PLANS, type Length, type Setup } from "@/lib/interview";
import { readResume } from "@/lib/read-resume";

const LENGTHS: Record<Length, string> = {
  short: `Short: ${PLANS.short.length} answers, about 8 minutes`,
  full: `Full: ${PLANS.full.length} answers, about 12 minutes`,
};

interface Props {
  start: Setup;
  busy: boolean;
  error: string;
  onStart: (setup: Setup) => void;
}

export default function SetupForm({ start, busy, error, onStart }: Props) {
  const [setup, setSetup] = useState(start);
  const [fileNote, setFileNote] = useState("");
  const [fileError, setFileError] = useState("");
  const set = (change: Partial<Setup>) => setSetup((old) => ({ ...old, ...change }));

  async function pickFile(file: File | undefined) {
    if (!file) return;
    setFileError("");
    setFileNote("Reading your file...");
    const result = await readResume(file);
    setFileNote("");
    if ("error" in result) setFileError(result.error);
    else {
      set({ resume: result.text });
      setFileNote("Done. Check the text below.");
    }
  }

  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onStart(setup); }}
      className="mt-8 max-w-2xl space-y-7"
    >
      <label className="block">
        <span className="mb-1 block font-semibold">Which job is it?</span>
        <input
          type="text"
          required
          maxLength={MAX_JOB}
          value={setup.job}
          onChange={(e) => set({ job: e.target.value })}
          placeholder="Junior software engineer"
          className="field placeholder:text-soft"
        />
      </label>

      <label className="block">
        <span className="mb-1 block font-semibold">The job ad <span className="font-normal text-soft">(optional)</span></span>
        <span className="mb-2 block text-soft">Paste it, and the questions come from what they ask for.</span>
        <textarea
          rows={5}
          maxLength={MAX_TEXT}
          value={setup.ad}
          onChange={(e) => set({ ad: e.target.value })}
          className="field"
        />
      </label>

      <div>
        <label htmlFor="resume" className="mb-1 block font-semibold">
          Your resume <span className="font-normal text-soft">(optional)</span>
        </label>
        <p id="resume-note" className="mb-2 text-soft">
          Choose a PDF or paste the text. The file stays on your device. Your email and phone number are removed before
          the text is sent to the AI.
        </p>
        <label className="btn-outline mb-3 w-full sm:w-auto">
          Choose a file
          <input
            type="file"
            accept=".pdf,.txt,.md,application/pdf,text/plain"
            onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }}
            className="sr-only"
          />
        </label>
        <p role="status" className={fileNote ? "mb-2" : ""}>{fileNote}</p>
        {fileError && <p role="alert" className="mb-2 text-red">{fileError}</p>}
        <textarea
          id="resume"
          aria-describedby="resume-note"
          rows={5}
          maxLength={MAX_TEXT}
          value={setup.resume}
          onChange={(e) => set({ resume: e.target.value })}
          className="field"
        />
      </div>

      <fieldset>
        <legend className="mb-1 font-semibold">How long?</legend>
        {(Object.keys(LENGTHS) as Length[]).map((length) => (
          <label key={length} className="flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="radio"
              name="length"
              checked={setup.length === length}
              onChange={() => set({ length })}
              className="size-5 accent-red"
            />
            {LENGTHS[length]}
          </label>
        ))}
      </fieldset>

      {setup.focus && (
        <div className="border-y border-line py-4">
          <p><span className="font-semibold">From last time:</span> {setup.focus}</p>
          <p className="mt-1 text-soft">The interviewer gives you a chance to do this better.</p>
          <button type="button" onClick={() => set({ focus: "" })} className="link">Leave this out</button>
        </div>
      )}

      {error && <p role="alert" className="text-red">{error}</p>}
      <button type="submit" disabled={busy} className="btn btn-red w-full sm:w-auto">
        {busy ? "Reading about the job..." : "Start the interview"}
      </button>
    </form>
  );
}
