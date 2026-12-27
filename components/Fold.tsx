import type { ReactNode } from "react";

interface Props {
  title: ReactNode;
  /** The short answer, so most people do not have to open it */
  aside?: ReactNode;
  children: ReactNode;
}

/** One line that opens to show the details */
export default function Fold({ title, aside, children }: Props) {
  return (
    <details className="group border-y border-line [&+&]:border-t-0">
      <summary className="flex min-h-14 cursor-pointer list-none items-baseline gap-4 py-3.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 font-semibold underline decoration-soft decoration-1 underline-offset-4 group-open:no-underline">
          {title}
        </span>
        {aside && <span className="shrink-0">{aside}</span>}
        <span aria-hidden className="w-3 shrink-0 text-center text-xl leading-6">
          <span className="group-open:hidden">+</span><span className="hidden group-open:inline">−</span>
        </span>
      </summary>
      <div className="pb-6 pt-1">{children}</div>
    </details>
  );
}
