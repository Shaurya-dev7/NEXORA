import { AlertCircle } from "lucide-react";

export function ErrorAlert({
  title = "Action could not be completed",
  message
}: {
  title?: string;
  message: string;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-200"
    >
      <AlertCircle
        className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400"
        aria-hidden="true"
      />
      <div>
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 text-rose-800 dark:text-rose-200/90">{message}</p>
      </div>
    </div>
  );
}
