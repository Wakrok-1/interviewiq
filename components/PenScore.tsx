/** The overall score, circled by hand */
export default function PenScore({ score }: { score: number }) {
  return (
    <p className="relative grid h-[88px] w-[104px] shrink-0 place-items-center font-pen text-[4.1rem] leading-none text-red">
      <svg aria-hidden viewBox="0 0 104 88" className="pen-draw absolute inset-0">
        <path
          d="M71 9C44 1 11 15 6 41C1 68 29 84 57 81C86 78 103 58 97 35C92 16 67 6 38 12"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
      <span>
        {score}
        <span className="sr-only"> out of 100</span>
      </span>
    </p>
  );
}
