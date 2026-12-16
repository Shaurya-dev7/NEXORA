export function Skeleton({ className = "h-5 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-blue-100/80 dark:bg-obsidian-700/80 ${className}`}
    />
  );
}
