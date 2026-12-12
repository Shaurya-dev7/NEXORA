import { erc20Abi } from "viem";
import { nexoraEscrowAbi } from "./nexoraEscrowAbi";

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

export const NEXT_PUBLIC_CHAIN_ID = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? "84532");

export const ESCROW_CONTRACT_ADDRESS = (
  process.env.NEXT_PUBLIC_ESCROW_CONTRACT_ADDRESS ?? ZERO_ADDRESS
) as `0x${string}`;

export const USDC_CONTRACT_ADDRESS = (
  process.env.NEXT_PUBLIC_USDC_CONTRACT_ADDRESS ?? "0x036CbD53842c5426634e7929541eC2318f3dCF7e"
) as `0x${string}`;

export function isEscrowContractConfigured(): boolean {
  return (
    /^0x[0-9a-fA-F]{40}$/.test(ESCROW_CONTRACT_ADDRESS) &&
    ESCROW_CONTRACT_ADDRESS.toLowerCase() !== ZERO_ADDRESS
  );
}

export { erc20Abi, nexoraEscrowAbi };
