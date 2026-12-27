/** The overall score, circled by hand */
export default function PenScore({ score }: { score: number }) {
  return (
    <p className="relative grid h-[96px] w-[116px] shrink-0 place-items-center text-red">
      <svg aria-hidden viewBox="0 0 104 88" preserveAspectRatio="none" className="absolute inset-0 h-full w-full">
        <path
          d="M71 9C44 1 11 15 6 41C1 68 29 84 57 81C86 78 103 58 97 35C92 16 67 6 38 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-pen text-[3.4rem] leading-none">
        {score}
        <span className="text-[1.6rem]">/100</span>
      </span>
    </p>
  );
}
