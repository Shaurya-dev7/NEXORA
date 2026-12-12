"use client";

import { PrivyProvider } from "@privy-io/react-auth";
import { WagmiProvider } from "@privy-io/wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { baseSepolia } from "viem/chains";
import { wagmiConfig } from "@/lib/wagmiConfig";
import { AuthSyncProvider } from "./AuthSyncProvider";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 10_000,
            retry: 1
          }
        }
      })
  );

  const privyAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "";

  return (
    <PrivyProvider
      appId={privyAppId}
      config={{
        loginMethods: ["github", "email", "wallet"],
        appearance: {
          theme: "light",
          accentColor: "#0f172a"
        },
        embeddedWallets: {
          createOnLogin: "users-without-wallets"
        },
        defaultChain: baseSepolia,
        supportedChains: [baseSepolia]
      }}
    >
      <QueryClientProvider client={queryClient}>
        <WagmiProvider config={wagmiConfig}>
          <AuthSyncProvider>{children}</AuthSyncProvider>
        </WagmiProvider>
      </QueryClientProvider>
    </PrivyProvider>
  );
}
