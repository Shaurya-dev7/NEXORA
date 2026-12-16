"use client";

import { CheckCircle2, Cpu, Lock, ShieldCheck } from "lucide-react";
import { useState, type MouseEvent } from "react";

interface PipelineStage {
  id: "vault" | "sandbox" | "receipt";
  step: string;
  title: string;
  subtitle: string;
  metricLabel: string;
  metricValue: string;
  hashLabel: string;
  hashValue: string;
  badge: string;
}

const STAGES: PipelineStage[] = [
  {
    id: "vault",
    step: "01",
    title: "Immutable Escrow Custody",
    subtitle: "Client locks USDC on Base Sepolia & seals AES-256-GCM hidden assertions.",
    metricLabel: "Locked Principal",
    metricValue: "2,500.00 USDC",
    hashLabel: "hiddenTestsHash",
    hashValue: "0x8f4c...e91a",
    badge: "Base Sepolia #84532"
  },
  {
    id: "sandbox",
    step: "02",
    title: "Offline Ephemeral Referee",
    subtitle: "PR commit executes inside isolated container with outbound network blocked.",
    metricLabel: "Deterministic Score",
    metricValue: "9,250 / 10,000 bps",
    hashLabel: "sandboxNetwork",
    hashValue: "--network=none",
    badge: "Zero-LLM Execution"
  },
  {
    id: "receipt",
    step: "03",
    title: "EIP-712 Partial Settlement",
    subtitle: "Signed typed-data receipt unlocks exact integer payout & remainder refund.",
    metricLabel: "Net Payout / Fee",
    metricValue: "2,277.81 USDC / 1.5%",
    hashLabel: "ecdsaReceipt",
    hashValue: "0x41b9...7c02",
    badge: "Single-Use Nonce"
  }
];

export function Hero3DStage() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [tilt, setTilt] = useState({ rotateX: 0, rotateY: 0 });

  const active = STAGES[activeIndex]!;

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rotateX: Number((-py * 8).toFixed(2)),
      rotateY: Number((px * 10).toFixed(2))
    });
  };

  const resetTilt = () => setTilt({ rotateX: 0, rotateY: 0 });

  return (
    <div
      className="perspective-1200 relative"
      onMouseMove={handleMouseMove}
      onMouseLeave={resetTilt}
    >
      {/* Ambient blue aura behind the 3D stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-blue-600/25 via-sky-400/15 to-indigo-600/20 blur-2xl dark:from-blue-600/35 dark:via-sky-500/20 dark:to-blue-900/30"
      />

      <div
        style={{
          transform: `rotateX(${tilt.rotateX}deg) rotateY(${tilt.rotateY}deg)`
        }}
        className="preserve-3d relative overflow-hidden rounded-2xl border border-blue-400/35 bg-gradient-to-br from-slate-950 via-obsidian-900 to-blue-950/95 p-6 text-white shadow-2xl shadow-blue-900/30 transition-transform duration-200 ease-out dark:border-blue-500/35 dark:from-obsidian-950 dark:via-obsidian-900 dark:to-blue-950/80"
      >
        {/* Top shimmer beam */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/80 to-transparent"
        />

        {/* Header bar with live telemetry */}
        <div className="flex items-center justify-between gap-2 border-b border-blue-500/20 pb-4">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse-node rounded-full bg-sky-400 shadow-[0_0_12px_rgba(56,189,248,0.9)]" />
            <span className="font-mono-hash text-xs font-medium uppercase tracking-[0.16em] text-sky-300">
              Nexora Protocol Kernel
            </span>
          </div>
          <span className="rounded-full border border-blue-400/30 bg-blue-500/15 px-2.5 py-0.5 text-[11px] font-medium text-blue-200">
            {active.badge}
          </span>
        </div>

        {/* Interactive 3D Isometric Vault Cube + Telemetry readout */}
        <div className="mt-6 grid items-center gap-6 sm:grid-cols-[136px_1fr]">
          <div className="flex items-center justify-center py-2">
            <div className="perspective-1200 relative flex h-28 w-28 items-center justify-center">
              <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full border border-dashed border-sky-400/35 animate-spin [animation-duration:18s]"
              />
              <div
                aria-hidden="true"
                className="preserve-3d relative h-16 w-16 animate-float-slow"
                style={{
                  transform: "rotateX(-22deg) rotateY(34deg)"
                }}
              >
                {/* Front face */}
                <div
                  className="absolute inset-0 flex items-center justify-center rounded-md border border-sky-300/60 bg-blue-600/35 backdrop-blur-sm"
                  style={{ transform: "translateZ(32px)" }}
                >
                  {active.id === "vault" && <Lock className="h-6 w-6 text-sky-200" />}
                  {active.id === "sandbox" && <Cpu className="h-6 w-6 text-sky-200" />}
                  {active.id === "receipt" && <ShieldCheck className="h-6 w-6 text-sky-200" />}
                </div>
                {/* Back face */}
                <div
                  className="absolute inset-0 rounded-md border border-blue-500/40 bg-blue-900/40"
                  style={{ transform: "rotateY(180deg) translateZ(32px)" }}
                />
                {/* Right face */}
                <div
                  className="absolute inset-0 rounded-md border border-blue-400/45 bg-blue-700/35"
                  style={{ transform: "rotateY(90deg) translateZ(32px)" }}
                />
                {/* Left face */}
                <div
                  className="absolute inset-0 rounded-md border border-blue-400/45 bg-blue-800/35"
                  style={{ transform: "rotateY(-90deg) translateZ(32px)" }}
                />
                {/* Top face */}
                <div
                  className="absolute inset-0 rounded-md border border-sky-300/60 bg-sky-500/30"
                  style={{ transform: "rotateX(90deg) translateZ(32px)" }}
                />
                {/* Bottom face */}
                <div
                  className="absolute inset-0 rounded-md border border-blue-600/40 bg-obsidian-950/80"
                  style={{ transform: "rotateX(-90deg) translateZ(32px)" }}
                />
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="font-mono-hash text-xs font-semibold text-sky-400">
                STAGE {active.step}
              </span>
              <span className="h-px flex-1 bg-blue-500/25" />
            </div>
            <h2 className="text-lg font-bold tracking-tight text-white">{active.title}</h2>
            <p className="text-xs leading-relaxed text-slate-300">{active.subtitle}</p>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-lg border border-blue-500/25 bg-black/40 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {active.metricLabel}
                </p>
                <p className="font-mono-hash mt-0.5 text-xs font-semibold text-sky-300">
                  {active.metricValue}
                </p>
              </div>
              <div className="rounded-lg border border-blue-500/25 bg-black/40 p-2.5">
                <p className="text-[10px] uppercase tracking-wider text-slate-400">
                  {active.hashLabel}
                </p>
                <p className="font-mono-hash mt-0.5 text-xs font-semibold text-blue-200">
                  {active.hashValue}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Stage Switcher Pills */}
        <div className="mt-6 grid grid-cols-3 gap-2 border-t border-blue-500/20 pt-4">
          {STAGES.map((stage, idx) => {
            const selected = idx === activeIndex;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={`flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-all ${
                  selected
                    ? "border-sky-400/70 bg-blue-600/35 text-white shadow-sm shadow-blue-500/30"
                    : "border-blue-500/20 bg-white/5 text-slate-300 hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-white"
                }`}
              >
                <CheckCircle2
                  className={`h-3.5 w-3.5 shrink-0 ${
                    selected ? "text-sky-300" : "text-slate-500"
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{stage.step} &middot; {stage.id}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
