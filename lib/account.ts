import { deleteResult, loadResults, saveResult, type SavedInterview } from "./saved";
import { createClient } from "./supabase";

/**
 * Results live in the account when someone is signed in, and in this browser otherwise.
 * If the account cannot be reached, the browser keeps them, so nothing is lost.
 */
export type Place = "account" | "browser" | "nowhere";

async function signedIn() {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession(); // reads this browser, so it also works offline
  return data.session ? supabase : null;
}

interface Row {
  id: string;
  created_at: string;
  job: string;
  score: number;
  report: Pick<SavedInterview, "summary" | "turns">;
}

const toRow = ({ id, date, job, score, summary, turns }: SavedInterview): Row => ({
  id, created_at: date, job, score, report: { summary, turns },
});

export async function keepResult(result: SavedInterview): Promise<Place> {
  try {
    const supabase = await signedIn();
    if (supabase) {
      const { error } = await supabase.from("interviews").upsert(toRow(result));
      if (!error) return "account";
      console.error("Saving to the account failed", error.message);
    }
  } catch { /* keep it here instead */ }
  return saveResult(result) ? "browser" : "nowhere";
}

export interface AllResults {
  /** Newest first */
  results: SavedInterview[];
  signedIn: boolean;
  /** How many are only in this browser */
  onlyHere: number;
  accountFailed: boolean;
}

export async function loadAllResults(): Promise<AllResults> {
  const here = loadResults();
  try {
    const supabase = await signedIn();
    if (!supabase) return { results: here, signedIn: false, onlyHere: here.length, accountFailed: false };
    const { data, error } = await supabase
      .from("interviews")
      .select("id, created_at, job, score, report")
      .order("created_at", { ascending: false });
    if (error) throw error;
    const account = (data as Row[])
      .filter((r) => r.report?.summary && Array.isArray(r.report.turns))
      .map((r) => ({ id: r.id, date: r.created_at, job: r.job, score: r.score, ...r.report }));
    const extra = here.filter((r) => !account.some((a) => a.id === r.id));
    return {
      results: [...account, ...extra].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
      signedIn: true,
      onlyHere: extra.length,
      accountFailed: false,
    };
  } catch {
    return { results: here, signedIn: true, onlyHere: here.length, accountFailed: true };
  }
}

/** Moves what is in this browser to the account. Returns false when some could not be moved. */
export async function moveToAccount(): Promise<boolean> {
  try {
    const supabase = await signedIn();
    const here = loadResults();
    if (!supabase || here.length === 0) return !!supabase;
    const { error } = await supabase.from("interviews").upsert(here.map(toRow));
    if (error) return false;
    here.forEach((r) => deleteResult(r.id));
    return true;
  } catch {
    return false;
  }
}

/** Deletes it everywhere. Returns false when the account still has it. */
export async function removeResult(id: string): Promise<boolean> {
  try {
    const supabase = await signedIn();
    if (supabase) {
      const { error } = await supabase.from("interviews").delete().eq("id", id);
      // An older result may exist only in this browser, and then the account has nothing to delete
      if (error && !loadResults().some((r) => r.id === id)) return false;
    }
  } catch {
    if (!loadResults().some((r) => r.id === id)) return false;
  }
  deleteResult(id);
  return true;
}
