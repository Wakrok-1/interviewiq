"use client";

import { useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase";
import { useRouter } from "next/navigation";

type Mode = "signin" | "signup";

const LOGIN_FAILED = "The login did not finish. Try again.";

export default function AuthForm({ loginFailed, next }: { loginFailed: boolean; next: string }) {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(loginFailed ? LOGIN_FAILED : "");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setLoading(true);

    if (mode === "signup") {
      const { error: err } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (err) setError(err.message);
      else setMessage("Check your email for a confirmation link.");
    } else {
      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) setError(err.message);
      else router.push(next);
    }
    setLoading(false);
  }

  async function signInWithGoogle() {
    setError("");
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (err) setError(LOGIN_FAILED);
  }

  const signingIn = mode === "signin";

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-md px-5 pb-16 pt-10 sm:pt-16">
        <h1 className="text-[2.1rem] font-semibold leading-tight tracking-[-0.01em]">
          {signingIn ? "Sign in" : "Create an account"}
        </h1>
        <p className="mt-2 text-soft">You only need an account to save your own questions, and to see your results on every device.</p>

        <button
          onClick={signInWithGoogle}
          className="mt-8 flex min-h-[3.375rem] w-full items-center justify-center gap-3 rounded-[3px] border border-ink font-semibold transition-colors hover:bg-mist"
        >
          <svg aria-hidden className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"/>
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
            </svg>
          Continue with Google
        </button>
        <p className="my-5 text-center text-soft">or use your email</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="mb-1 block font-semibold">Email</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="field"
            />
          </label>
          <label className="block">
            <span className="mb-1 block font-semibold">Password</span>
            <input
              type="password"
              autoComplete={signingIn ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
              className="field"
            />
            {!signingIn && <span className="mt-1 block text-soft">At least 6 characters</span>}
          </label>

          {error && <p role="alert" className="text-red">{error}</p>}
          {message && <p role="status">{message}</p>}

          <button type="submit" disabled={loading} className="btn btn-ink w-full">
            {loading ? "One moment" : signingIn ? "Sign in" : "Create account"}
          </button>
        </form>

        <p className="mt-4 flex flex-wrap items-center gap-x-2">
          {signingIn ? "No account yet?" : "Already have an account?"}
          <button
            onClick={() => { setMode(signingIn ? "signup" : "signin"); setError(""); setMessage(""); }}
            className="link"
          >
            {signingIn ? "Create one" : "Sign in"}
          </button>
        </p>
      </main>
    </>
  );
}
