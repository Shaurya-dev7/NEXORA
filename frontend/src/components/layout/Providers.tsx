"use client";

import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { WagmiProvider as PrivyWagmiProvider } from "@privy-io/wagmi";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Component, useMemo, useState, type ErrorInfo, type ReactNode } from "react";
import { baseSepolia } from "viem/chains";
import { WagmiProvider as StandardWagmiProvider } from "wagmi";
import { fallbackWagmiConfig, wagmiConfig } from "@/lib/wagmiConfig";
import { AppAuthContext, type AppAuthState } from "./AppAuthContext";
import { AuthSyncProvider } from "./AuthSyncProvider";

export function isValidPrivyAppId(appId: string | undefined): appId is string {
  if (!appId) return false;
  const trimmed = appId.trim();
  if (!trimmed || /placeholder|example|dummy/i.test(trimmed)) {
    return false;
  }
  return /^c[a-z0-9]{20,35}$/.test(trimmed);
}

interface PrivyErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface PrivyErrorBoundaryState {
  hasError: boolean;
}

class PrivyErrorBoundary extends Component<PrivyErrorBoundaryProps, PrivyErrorBoundaryState> {
  state: PrivyErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): PrivyErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Graceful fallback to unauthenticated guardrail shell when Privy fails to initialize.
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function PrivyAuthBridge({ children }: { children: ReactNode }) {
  const privy = usePrivy();
  const value = useMemo<AppAuthState>(
    () => ({
      ready: privy.ready,
      authenticated: privy.authenticated,
      user: privy.user ?? null,
      login: privy.login,
      logout: privy.logout,
      getAccessToken: privy.getAccessToken,
      privyConfigured: true,
      authUnavailableMessage: null
    }),
    [privy.ready, privy.authenticated, privy.user, privy.login, privy.logout, privy.getAccessToken]
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

function FallbackWeb3Providers({
  queryClient,
  children
}: {
  queryClient: QueryClient;
  children: ReactNode;
}) {
  const [notice, setNotice] = useState<string | null>(null);

  const authValue = useMemo<AppAuthState>(
    () => ({
      ready: true,
      authenticated: false,
      user: null,
      login: () => {
        setNotice(
          "Privy authentication is unavailable until NEXT_PUBLIC_PRIVY_APP_ID is configured."
        );
      },
      logout: async () => {},
      getAccessToken: async () => null,
      privyConfigured: false,
      authUnavailableMessage: notice
    }),
    [notice]
  );

  return (
    <QueryClientProvider client={queryClient}>
      <StandardWagmiProvider config={fallbackWagmiConfig}>
        <AppAuthContext.Provider value={authValue}>
          <AuthSyncProvider>{children}</AuthSyncProvider>
        </AppAuthContext.Provider>
      </StandardWagmiProvider>
    </QueryClientProvider>
  );
}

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

  const privyAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const fallbackTree = (
    <FallbackWeb3Providers queryClient={queryClient}>{children}</FallbackWeb3Providers>
  );

  if (!isValidPrivyAppId(privyAppId)) {
    return fallbackTree;
  }

  return (
    <PrivyErrorBoundary fallback={fallbackTree}>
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
          <PrivyWagmiProvider config={wagmiConfig}>
            <PrivyAuthBridge>
              <AuthSyncProvider>{children}</AuthSyncProvider>
            </PrivyAuthBridge>
          </PrivyWagmiProvider>
        </QueryClientProvider>
      </PrivyProvider>
    </PrivyErrorBoundary>
  );
}
