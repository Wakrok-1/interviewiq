"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase";
import type { User } from "@supabase/supabase-js";

export default function QuestionsPage() {
  const [user, setUser] = useState<User | null>(null);
  const [questions, setQuestions] = useState<{ id: string; question: string }[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const supabase = createClient();

  async function loadQuestions() {
    setLoading(true);
    const { data, error: err } = await supabase
      .from("custom_questions")
      .select("id, question")
      .order("created_at", { ascending: true });
    if (err) setError("Your questions did not load. Refresh the page to try again.");
    else setQuestions(data);
    setLoading(false);
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user);
      if (data.user) loadQuestions();
      else setLoading(false);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) loadQuestions();
      else { setQuestions([]); setLoading(false); }
    });

    return () => subscription.unsubscribe();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signOut() {
    await supabase.auth.signOut();
  }

  async function addQuestion(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) { setError("Question cannot be empty."); return; }
    if (trimmed.length > 500) { setError("Keep the question under 500 characters."); return; }
    if (trimmed.length < 10) { setError("Question is too short."); return; }
    if (questions.some((q) => q.question === trimmed)) { setError("This question already exists."); return; }

    const { data, error: err } = await supabase
      .from("custom_questions")
      .insert({ question: trimmed, user_id: user!.id })
      .select("id, question")
      .single();

    if (err) { setError("Failed to save. Try again."); return; }
    setQuestions((prev) => [...prev, data]);
    setInput("");
    setError("");
  }

  async function deleteQuestion(id: string, text: string) {
    if (!window.confirm(`Delete "${text}"?`)) return;
    const { error: err } = await supabase.from("custom_questions").delete().eq("id", id);
    if (err) { setError("The question was not deleted. Try again."); return; }
    setError("");
    setQuestions((prev) => prev.filter((q) => q.id !== id));
  }

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-5 pb-16 pt-8 sm:px-8 sm:pt-14">
        <h1 className="text-[2.1rem] font-semibold leading-tight tracking-[-0.01em] sm:text-[2.6rem]">Your questions</h1>
        <p className="mt-2 text-lg">Add the questions you are worried about. They come up while you practise.</p>

        {!user && !loading && (
          <div className="mt-8 border-t border-ink pt-6">
            <p>Sign in to save questions. They follow you to every device.</p>
            <Link href="/auth" className="btn btn-ink mt-4">Sign in</Link>
          </div>
        )}

        {user && (
          <>
            <form onSubmit={addQuestion} className="mt-8">
              <label htmlFor="question" className="mb-1 block font-semibold">New question</label>
              <div className="flex flex-col gap-3 sm:flex-row">
                <input
                  id="question"
                  type="text"
                  value={input}
                  onChange={(e) => { setInput(e.target.value); setError(""); }}
                  placeholder="How do you handle tight deadlines?"
                  className="field placeholder:text-soft"
                />
                <button type="submit" className="btn btn-ink shrink-0">Add question</button>
              </div>
            </form>
            {error && <p role="alert" className="mt-3 text-red">{error}</p>}

            {loading ? (
              <p className="mt-8 text-soft">Loading your questions...</p>
            ) : questions.length === 0 ? (
              !error && <p className="mt-8 border-t border-line pt-5">No questions yet. Add your first one above.</p>
            ) : (
              <ul className="mt-8">
                {questions.map((q) => (
                  <li key={q.id} className="flex items-baseline justify-between gap-5 border-t border-line py-2">
                    <p className="min-w-0 text-lg [overflow-wrap:anywhere]">{q.question}</p>
                    <button onClick={() => deleteQuestion(q.id, q.question)} className="link shrink-0 text-red">
                      Delete<span className="sr-only"> {q.question}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <p className="mt-10 flex flex-wrap items-center gap-x-4 border-t border-ink pt-3 text-soft">
              <span className="min-w-0 [overflow-wrap:anywhere]">Signed in as {user.email}</span>
              <button onClick={signOut} className="link">Sign out</button>
            </p>
          </>
        )}
      </main>
    </>
  );
}
