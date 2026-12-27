import type { Setup, Summary, Turn } from "./interview";

export interface SavedInterview {
  id: string;
  date: string;
  job: string;
  score: number;
  summary: Summary;
  turns: Turn[];
}

export interface Draft {
  setup: Setup;
  turns: Turn[];
  question: string;
}

const RESULTS = "iq-results";
const DRAFT = "iq-draft";
const ASKED = "iq-asked";
const KEEP = 15;
const UUID = /^[0-9a-f-]{36}$/i;

// Storage can be full, switched off or hold something old, so nothing here may break the page
function read<T>(store: () => Storage, key: string): T | null {
  try {
    return JSON.parse(store().getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(store: () => Storage, key: string, value: unknown): boolean {
  try {
    if (value === null) store().removeItem(key);
    else store().setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
const local = () => window.localStorage;
const session = () => window.sessionStorage;

/** Newest first. Only what is in this browser. */
export function loadResults(): SavedInterview[] {
  const list = read<SavedInterview[]>(local, RESULTS);
  return Array.isArray(list) ? list.filter((r) => UUID.test(r?.id) && r.summary && Array.isArray(r.turns)) : [];
}
export const saveResult = (result: SavedInterview) =>
  write(local, RESULTS, [result, ...loadResults().filter((r) => r.id !== result.id)].slice(0, KEEP));
export const deleteResult = (id: string) => write(local, RESULTS, loadResults().filter((r) => r.id !== id));

/** The interview in progress, so a refresh does not lose it. Gone when the tab closes. */
export const loadDraft = () => {
  const draft = read<Draft>(session, DRAFT);
  return draft?.setup && draft.question && Array.isArray(draft.turns) ? draft : null;
};
export const saveDraft = (draft: Draft | null) => write(session, DRAFT, draft);

/** Random questions this person already had, so they do not come back too soon. Newest last. */
export function loadAsked(): string[] {
  const list = read<string[]>(local, ASKED);
  return Array.isArray(list) ? list.filter((q) => typeof q === "string") : [];
}
/** Notes that `question` was asked, and starts a new round when the whole `pool` is done. */
export function noteAsked(question: string, pool: string[]) {
  const asked = loadAsked().filter((q) => q !== question);
  const done = pool.every((q) => q === question || asked.includes(q));
  write(local, ASKED, done ? [question] : [...asked, question].slice(-200));
}
