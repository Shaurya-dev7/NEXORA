import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CreateEscrowForm } from "@/components/escrow/CreateEscrowForm";
import { MAX_HIDDEN_ARCHIVE_BYTES } from "@/lib/format";

vi.mock("@/hooks/useAppAuth", () => ({
  useAppAuth: () => ({
    ready: true,
    authenticated: true,
    user: null,
    login: vi.fn(),
    logout: vi.fn(),
    getAccessToken: vi.fn(async () => "mock-jwt"),
    privyConfigured: true,
    authUnavailableMessage: null
  })
}));

vi.mock("@/hooks/useEscrowFunding", () => ({
  useEscrowFunding: () => ({
    step: "idle",
    approveTxHash: null,
    fundTxHash: null,
    errorMessage: null,
    currentAllowance: 0n,
    executeFunding: vi.fn(),
    reset: vi.fn()
  })
}));

describe("CreateEscrowForm client-side bounds", () => {
  it("rejects hidden test archives larger than 10 MB", async () => {
    render(<CreateEscrowForm />);

    const input = screen.getByLabelText(/Hidden Test Archive/i) as HTMLInputElement;
    const oversizedFile = new File(["x"], "huge-tests.tar.gz", { type: "application/gzip" });
    Object.defineProperty(oversizedFile, "size", { value: MAX_HIDDEN_ARCHIVE_BYTES + 1 });

    fireEvent.change(input, { target: { files: [oversizedFile] } });
    expect(await screen.findByRole("alert")).toHaveTextContent("exceeds the 10 MB maximum");
  });

  it("enforces 24h-168h challenge window bounds on submit", async () => {
    render(<CreateEscrowForm />);

    fireEvent.change(screen.getByLabelText(/Developer Base Wallet Address/i), {
      target: { value: "0xcccccccccccccccccccccccccccccccccccccccc" }
    });
    fireEvent.change(screen.getByLabelText(/Milestone Title/i), {
      target: { value: "Build API" }
    });
    fireEvent.change(screen.getByLabelText(/Challenge Window/i), {
      target: { value: "12" }
    });

    fireEvent.click(screen.getByRole("button", { name: /Create Draft & Encrypt Vault/i }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "between 24 hours and 168 hours"
    );
  });
});
