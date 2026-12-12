import { createConfig as createPrivyWagmiConfig } from "@privy-io/wagmi";
import { http } from "viem";
import { baseSepolia } from "viem/chains";
import { createConfig as createStandardWagmiConfig } from "wagmi";

const rpcUrl = process.env.NEXT_PUBLIC_BASE_RPC_URL ?? "https://sepolia.base.org";

export const wagmiConfig = createPrivyWagmiConfig({
  chains: [baseSepolia],
  transports: {
    [baseSepolia.id]: http(rpcUrl)
  },
  ssr: true
});

export const fallbackWagmiConfig = createStandardWagmiConfig({
  chains: [baseSepolia],
  transports: {
    [baseSepolia.id]: http(rpcUrl)
  },
  ssr: true
});
