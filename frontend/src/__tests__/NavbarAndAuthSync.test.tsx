import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthSyncProvider } from "@/components/layout/AuthSyncProvider";
import { Navbar } from "@/components/layout/Navbar";
import { useAuthSync } from "@/hooks/useAuthSync";
import { useEscrowsList } from "@/hooks/useEscrows";
import { nexoraApi, type UserDto } from "@/lib/api";

const FULL_WALLET = "0xfA7B1234567890abcdef1234567890abcdef69c5";

const wagmiMockState = {
  address: FULL_WALLET as `0x${string}`,
  chainId: 84532,
  isConnected: true,
  switchChain: vi.fn()
};

const privyMockState = {
  ready: true,
  authenticated: true,
  login: vi.fn(),
  logout: vi.fn(),
  getAccessToken: vi.fn(async () => "mock-jwt"),
  user: {
    id: "did:privy:test-user",
    github: { username: "shaurya-dev7", subject: "12345" },
    wallet: { address: FULL_WALLET }
  }
};

vi.mock("@privy-io/react-auth", () => ({
  usePrivy: () => privyMockState
}));

vi.mock("wagmi", () => ({
  useAccount: () => ({
    address: wagmiMockState.address,
    chainId: wagmiMockState.chainId,
    isConnected: wagmiMockState.isConnected
  }),
  useSwitchChain: () => ({
    switchChain: wagmiMockState.switchChain,
    isPending: false
  })
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard"
}));

function RaceProbe() {
  const { isSyncing, isSynced, syncError, retrySync } = useAuthSync();
  const escrowsQuery = useEscrowsList();

  return (
    <div>
      <span data-testid="sync-state">
        {syncError ? "error" : isSynced ? "synced" : isSyncing ? "syncing" : "idle"}
      </span>
      <span data-testid="escrows-count">{escrowsQuery.data?.length ?? 0}</span>
      {syncError && (
        <button type="button" onClick={() => void retrySync()}>
          Retry Sync
        </button>
      )}
    </div>
  );
}

describe("Navbar wallet pill, network switcher, and AuthSync race guard", () => {
  const syncedUserFixture: UserDto = {
    id: "u-1",
    privyDid: "did:privy:test-user",
    githubId: "12345",
    githubUsername: "shaurya-dev7",
    email: null,
    walletAddress: FULL_WALLET.toLowerCase(),
    role: "USER",
    createdAt: "2026-12-11T00:00:00Z"
  };

  beforeEach(() => {
    vi.restoreAllMocks();
    wagmiMockState.chainId = 84532;
    wagmiMockState.isConnected = true;
    wagmiMockState.switchChain.mockReset();
  });

  it("makes the wallet address pill copyable and exposes an external BaseScan link", async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true
    });

    vi.spyOn(nexoraApi, "syncAuth").mockResolvedValue({ user: syncedUserFixture });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <AuthSyncProvider>
          <Navbar />
        </AuthSyncProvider>
      </QueryClientProvider>
    );

    const copyBtn = await screen.findByRole("button", {
      name: new RegExp(`Copy wallet address ${FULL_WALLET}`, "i")
    });
    expect(copyBtn).toHaveTextContent("0xfA7B...69c5");

    fireEvent.click(copyBtn);
    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(FULL_WALLET);
    });
    expect(await screen.findByRole("button", { name: /Wallet address copied/i })).toHaveTextContent(
      "Copied!"
    );

    const explorerLink = screen.getByRole("link", {
      name: new RegExp(`View ${FULL_WALLET} on BaseScan`, "i")
    });
    expect(explorerLink).toHaveAttribute(
      "href",
      `https://sepolia.basescan.org/address/${FULL_WALLET}`
    );
  });

  it("renders a clickable network switch button when connected to the wrong chain", async () => {
    wagmiMockState.chainId = 1;
    vi.spyOn(nexoraApi, "syncAuth").mockResolvedValue({ user: syncedUserFixture });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <AuthSyncProvider>
          <Navbar />
        </AuthSyncProvider>
      </QueryClientProvider>
    );

    const switchBtn = await screen.findByRole("button", {
      name: /Switch network to Base Sepolia/i
    });
    fireEvent.click(switchBtn);
    expect(wagmiMockState.switchChain).toHaveBeenCalledWith({ chainId: 84532 });
  });

  it("prevents GET /escrows before POST /auth/sync resolves and supports Retry Sync on failure", async () => {
    const callOrder: string[] = [];
    let attempt = 0;

    vi.spyOn(nexoraApi, "syncAuth").mockImplementation(async () => {
      attempt += 1;
      callOrder.push(`syncAuth#${attempt}`);
      if (attempt === 1) {
        throw new Error("Temporary DB connection blip");
      }
      return { user: syncedUserFixture };
    });

    const listSpy = vi.spyOn(nexoraApi, "listEscrows").mockImplementation(async () => {
      callOrder.push("listEscrows");
      return { escrows: [] };
    });

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <AuthSyncProvider>
          <RaceProbe />
        </AuthSyncProvider>
      </QueryClientProvider>
    );

    expect(await screen.findByTestId("sync-state")).toHaveTextContent("error");
    expect(listSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /Retry Sync/i }));
    await waitFor(() => {
      expect(screen.getByTestId("sync-state")).toHaveTextContent("synced");
      expect(listSpy).toHaveBeenCalledTimes(1);
    });

    expect(callOrder).toEqual(["syncAuth#1", "syncAuth#2", "listEscrows"]);
  });
});
