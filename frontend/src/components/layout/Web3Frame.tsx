"use client";

import type { ReactNode } from "react";
import { Navbar } from "./Navbar";
import { Providers } from "./Providers";

export function Web3Frame({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </Providers>
  );
}
