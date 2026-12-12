import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Navbar } from "@/components/layout/Navbar";
import { isValidPrivyAppId, Providers } from "@/components/layout/Providers";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard"
}));

describe("Providers unconfigured Privy App ID fallback", () => {
  const originalAppId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;

  afterEach(() => {
    process.env.NEXT_PUBLIC_PRIVY_APP_ID = originalAppId;
  });

  it("rejects placeholder and malformed Privy App IDs", () => {
    expect(isValidPrivyAppId(undefined)).toBe(false);
    expect(isValidPrivyAppId("")).toBe(false);
    expect(isValidPrivyAppId("cl-placeholder-privy-app-id")).toBe(false);
    expect(isValidPrivyAppId("cmxhvojkc01b70hl8uwccd7h4")).toBe(true);
  });

  it("renders unauthenticated shell without throwing when NEXT_PUBLIC_PRIVY_APP_ID is a CI placeholder", () => {
    process.env.NEXT_PUBLIC_PRIVY_APP_ID = "cl-placeholder-privy-app-id";

    render(
      <Providers>
        <Navbar />
      </Providers>
    );

    expect(
      screen.getByRole("button", { name: /Sign in with GitHub \/ Wallet/i })
    ).toBeInTheDocument();
  });
});
