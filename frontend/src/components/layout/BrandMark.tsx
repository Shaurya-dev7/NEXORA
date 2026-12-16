import Link from "next/link";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="group inline-flex items-center gap-2.5 font-semibold tracking-tight text-slate-950 transition-colors dark:text-white"
    >
      <span className="relative inline-flex h-8 w-8 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-blue-600 via-blue-700 to-slate-950 p-1 shadow-md shadow-blue-600/25 ring-1 ring-blue-400/40 transition-transform duration-300 group-hover:scale-105 group-hover:[transform:perspective(400px)_rotateY(12deg)] dark:from-blue-500 dark:via-blue-600 dark:to-obsidian-950 dark:shadow-blue-500/30">
        <svg
          viewBox="0 0 32 32"
          fill="none"
          aria-hidden="true"
          className="h-full w-full drop-shadow-sm"
        >
          <path
            d="M16 3L27.5 9.5V22.5L16 29L4.5 22.5V9.5L16 3Z"
            className="stroke-blue-200/90"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M16 3V16M16 16L27.5 9.5M16 16L4.5 9.5M16 16V29"
            className="stroke-sky-300/80"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle cx="16" cy="16" r="2.5" className="fill-white" />
        </svg>
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-sm font-bold tracking-[0.12em]">NEXORA</span>
        <span className="text-[9px] font-medium uppercase tracking-[0.2em] text-blue-700 dark:text-sky-400">
          Protocol v1.0
        </span>
      </span>
    </Link>
  );
}
