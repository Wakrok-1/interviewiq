import Link from "next/link";

export default function SiteHeader() {
  return (
    <header className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-x-6 px-5 pt-3 sm:px-8 sm:pt-5">
      <Link href="/" className="inline-flex min-h-11 items-center text-lg font-semibold">
        InterviewIQ
      </Link>
      <nav className="flex gap-5 text-base">
        <Link href="/questions" className="link">Questions</Link>
        <Link href="/how-it-works" className="link">Scoring</Link>
      </nav>
    </header>
  );
}
