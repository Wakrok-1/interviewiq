"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import InterviewReport from "@/components/InterviewReport";
import SiteHeader from "@/components/SiteHeader";
import { deleteResult, loadResults, type SavedInterview } from "@/lib/saved";

const day = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });

export default function ResultsPage() {
  const [results, setResults] = useState<SavedInterview[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    // Read after loading, because the server cannot see this browser's storage
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setResults(loadResults());
  }, []);

  const open = results?.find((r) => r.id === openId);

  function show(id: string | null) {
    setOpenId(id);
    window.scrollTo({ top: 0 });
  }
  function remove(result: SavedInterview) {
    if (!window.confirm(`Delete the interview for "${result.job}"?`)) return;
    deleteResult(result.id);
    setResults(loadResults());
    show(null);
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-5 pb-16 pt-6 sm:px-8 sm:pt-12">
        {open ? (
          <>
            <button onClick={() => show(null)} className="link mb-3">All results</button>
            <InterviewReport title={open.job} date={day(open.date)} score={open.score} summary={open.summary} turns={open.turns}>
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-6">
                <Link href="/interview/full" className="btn btn-ink">Interview again</Link>
                <button onClick={() => remove(open)} className="link justify-center text-red">Delete this result</button>
              </div>
            </InterviewReport>
          </>
        ) : (
          <div className="max-w-2xl">
            <h1 className="text-[2.1rem] font-semibold leading-tight tracking-[-0.01em] sm:text-[2.6rem]">Your results</h1>
            <p className="mt-2 text-lg">Your last 15 interviews. They are kept in this browser only.</p>
            {results?.length === 0 && (
              <div className="mt-8 border-t border-ink pt-5">
                <p>No interviews yet. After your first one, you see here what to work on.</p>
                <Link href="/interview/full" className="btn btn-red mt-4">Start an interview</Link>
              </div>
            )}
            <ul className="mt-6">
              {results?.map((r) => (
                <li key={r.id} className="border-t border-line">
                  <button onClick={() => show(r.id)} className="flex w-full items-baseline justify-between gap-5 py-4 text-left">
                    <span className="min-w-0 [overflow-wrap:anywhere]">
                      <span className="block text-lg font-semibold underline decoration-line underline-offset-4">{r.job}</span>
                      <span className="block text-soft">{day(r.date)}</span>
                      {r.summary.weaknesses[0] && <span className="mt-1 block">Work on: {r.summary.weaknesses[0].text}</span>}
                    </span>
                    <span className="shrink-0 text-lg"><b className="font-semibold">{r.score}</b><span className="text-soft">/100</span></span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </main>
    </>
  );
}
