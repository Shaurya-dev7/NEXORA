"use client";

import type { ReactNode } from "react";
import { Footer } from "./Footer";
import { Navbar } from "./Navbar";
import { Providers } from "./Providers";

export function Web3Frame({ children }: { children: ReactNode }) {
  return (
    <Providers>
      <div className="bg-tech-grid flex min-h-screen flex-col">
        <Navbar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
        <Footer />
      </div>
    </Providers>
  );
}
