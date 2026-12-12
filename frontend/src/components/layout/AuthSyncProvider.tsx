"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from "react";
import { useAccount } from "wagmi";
import { useAppAuth } from "@/hooks/useAppAuth";
import { nexoraApi, type UserDto } from "@/lib/api";

export interface AuthSyncContextValue {
  syncedUser: UserDto | null;
  isSyncing: boolean;
  isSynced: boolean;
  syncError: string | null;
  retrySync: () => Promise<void>;
  invalidateEscrows: () => Promise<void>;
}

const AuthSyncContext = createContext<AuthSyncContextValue>({
  syncedUser: null,
  isSyncing: false,
  isSynced: false,
  syncError: null,
  retrySync: async () => {},
  invalidateEscrows: async () => {}
});

export function AuthSyncProvider({ children }: { children: ReactNode }) {
  const { ready, authenticated, user, getAccessToken } = useAppAuth();
  const { address } = useAccount();
  const queryClient = useQueryClient();

  const [syncedUser, setSyncedUser] = useState<UserDto | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncGeneration, setSyncGeneration] = useState(0);

  const lastSyncKeyRef = useRef<string | null>(null);

  const retrySync = useCallback(async () => {
    lastSyncKeyRef.current = null;
    setSyncError(null);
    setSyncGeneration((n) => n + 1);
  }, []);

  const invalidateEscrows = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["escrows"] }),
      queryClient.invalidateQueries({ queryKey: ["escrow"] }),
      queryClient.invalidateQueries({ queryKey: ["arbiter-queue"] })
    ]);
  }, [queryClient]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    if (!authenticated || !user) {
      lastSyncKeyRef.current = null;
      setSyncedUser(null);
      setIsSyncing(false);
      setSyncError(null);
      return;
    }

    const walletAddress = (address ?? user.wallet?.address)?.toLowerCase();
    const githubUsername = user.github?.username ?? undefined;
    const githubId = user.github?.subject ?? undefined;
    const email = user.email?.address ?? undefined;
    const syncKey = `${user.id}|${walletAddress ?? ""}|${githubUsername ?? ""}`;

    if (lastSyncKeyRef.current === syncKey) {
      return;
    }

    let cancelled = false;
    setIsSyncing(true);
    setSyncError(null);

    (async () => {
      try {
        const token = await getAccessToken();
        if (!token) {
          throw new Error("Privy access token unavailable. Please retry sign-in.");
        }
        const res = await nexoraApi.syncAuth(token, {
          githubId,
          githubUsername,
          email,
          walletAddress
        });
        if (cancelled) return;

        lastSyncKeyRef.current = syncKey;
        setSyncedUser(res.user);
        setSyncError(null);

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["escrows"] }),
          queryClient.invalidateQueries({ queryKey: ["escrow"] }),
          queryClient.invalidateQueries({ queryKey: ["arbiter-queue"] })
        ]);
      } catch (err) {
        if (!cancelled) {
          lastSyncKeyRef.current = null;
          setSyncedUser(null);
          setSyncError(err instanceof Error ? err.message : "Failed to sync user profile.");
        }
      } finally {
        if (!cancelled) {
          setIsSyncing(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ready, authenticated, user, address, getAccessToken, queryClient, syncGeneration]);

  const isSynced = Boolean(ready && authenticated && syncedUser && !syncError);

  return (
    <AuthSyncContext.Provider
      value={{
        syncedUser,
        isSyncing,
        isSynced,
        syncError,
        retrySync,
        invalidateEscrows
      }}
    >
      {children}
    </AuthSyncContext.Provider>
  );
}

export function useAuthSync(): AuthSyncContextValue {
  return useContext(AuthSyncContext);
}
