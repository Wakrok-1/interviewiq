import { MAX_TEXT } from "./interview";

const MAX_BYTES = 5 * 1024 * 1024;

/** Reads the text of a PDF or text file here in the browser. The file itself is never uploaded. */
export async function readResume(file: File): Promise<{ text: string } | { error: string }> {
  if (file.size > MAX_BYTES) return { error: "The file is too big. Use one under 5 MB." };
  const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (!pdf && !file.type.startsWith("text/") && !/\.(txt|md)$/i.test(file.name)) {
    return { error: "Use a PDF or a text file, or paste the text." };
  }
  try {
    const text = (pdf ? await pdfText(file) : await file.text()).trim();
    if (text.length < 40) {
      return { error: "No text was found in this file. It may be a scan. Paste the text instead." };
    }
    return { text: text.slice(0, MAX_TEXT) };
  } catch {
    return { error: "This file could not be read. Paste the text instead." };
  }
}

async function pdfText(file: File): Promise<string> {
  // Loaded only when someone picks a PDF
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
  const doc = await task.promise;
  let text = "";
  for (let n = 1; n <= Math.min(doc.numPages, 5) && text.length < MAX_TEXT; n++) {
    const content = await (await doc.getPage(n)).getTextContent();
    text += content.items.map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : "") : "")).join("") + "\n";
  }
  await task.destroy();
  return text;
}
