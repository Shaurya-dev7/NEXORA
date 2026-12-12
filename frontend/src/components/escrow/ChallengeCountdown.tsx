"use client";

import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { formatCountdown } from "@/lib/format";

export function ChallengeCountdown({
  label,
  target,
  tone = "amber"
}: {
  label: string;
  target: string | number;
  tone?: "amber" | "rose" | "blue" | "slate";
}) {
  const [remaining, setRemaining] = useState<string>(() => formatCountdown(target));

  useEffect(() => {
    setRemaining(formatCountdown(target));
    const timer = setInterval(() => {
      setRemaining(formatCountdown(target));
    }, 1000);
    return () => clearInterval(timer);
  }, [target]);

  const expired = remaining === "Expired";

  return (
    <Badge tone={expired ? "slate" : tone} className="font-mono-hash">
      <Clock className="h-3 w-3" aria-hidden="true" />
      <span>
        {label}: {remaining}
      </span>
    </Badge>
  );
}
