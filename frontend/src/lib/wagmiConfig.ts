import { createConfig } from "@privy-io/wagmi";
import { http } from "viem";
import { baseSepolia } from "viem/chains";

const rpcUrl = process.env.NEXT_PUBLIC_BASE_RPC_URL ?? "https://sepolia.base.org";

export const wagmiConfig = createConfig({
  chains: [baseSepolia],
  transports: {
    [baseSepolia.id]: http(rpcUrl)
  },
  ssr: true
});
