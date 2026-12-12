"use client";

import { waitForTransactionReceipt } from "@wagmi/core";
import { useCallback, useState } from "react";
import { baseSepolia } from "viem/chains";
import { useAccount, useReadContract, useSwitchChain, useWriteContract } from "wagmi";
import {
  erc20Abi,
  ESCROW_CONTRACT_ADDRESS,
  isEscrowContractConfigured,
  nexoraEscrowAbi,
  USDC_CONTRACT_ADDRESS
} from "@/lib/contracts";
import { translateEvmError } from "@/lib/evmErrors";
import { wagmiConfig } from "@/lib/wagmiConfig";

export type FundingStepState =
  | "idle"
  | "approving"
  | "waiting_approval"
  | "funding"
  | "waiting_funding"
  | "success"
  | "error";

export interface FundMilestoneParams {
  developerWallet: `0x${string}`;
  amountUsdcUnits: bigint;
  minFloorBps: number;
  challengeWindowSec: number;
  deadlineUnixSec: number;
  specHash: `0x${string}`;
  publicTestsHash: `0x${string}`;
  hiddenTestsHash: `0x${string}`;
}

export function useEscrowFunding() {
  const { address, chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const [step, setStep] = useState<FundingStepState>("idle");
  const [approveTxHash, setApproveTxHash] = useState<`0x${string}` | null>(null);
  const [fundTxHash, setFundTxHash] = useState<`0x${string}` | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const allowanceQuery = useReadContract({
    address: USDC_CONTRACT_ADDRESS,
    abi: erc20Abi,
    functionName: "allowance",
    args: address ? [address, ESCROW_CONTRACT_ADDRESS] : undefined,
    query: {
      enabled: Boolean(address) && isEscrowContractConfigured()
    }
  });

  const reset = useCallback(() => {
    setStep("idle");
    setApproveTxHash(null);
    setFundTxHash(null);
    setErrorMessage(null);
  }, []);

  const executeFunding = useCallback(
    async (params: FundMilestoneParams): Promise<`0x${string}` | null> => {
      setErrorMessage(null);

      if (!isEscrowContractConfigured()) {
        setStep("error");
        setErrorMessage(
          "Escrow contract address is not deployed on Base Sepolia yet. Set NEXT_PUBLIC_ESCROW_CONTRACT_ADDRESS after contract deployment."
        );
        return null;
      }

      if (!address) {
        setStep("error");
        setErrorMessage("Connect your Base Sepolia wallet before funding.");
        return null;
      }

      try {
        if (chainId && chainId !== baseSepolia.id) {
          await switchChainAsync({ chainId: baseSepolia.id });
        }

        const currentAllowance = allowanceQuery.data ?? 0n;
        if (currentAllowance < params.amountUsdcUnits) {
          setStep("approving");
          const approveHash = await writeContractAsync({
            address: USDC_CONTRACT_ADDRESS,
            abi: erc20Abi,
            functionName: "approve",
            args: [ESCROW_CONTRACT_ADDRESS, params.amountUsdcUnits]
          });
          setApproveTxHash(approveHash);
          setStep("waiting_approval");
          await waitForTransactionReceipt(wagmiConfig, { hash: approveHash });
          await allowanceQuery.refetch();
        }

        setStep("funding");
        const txHash = await writeContractAsync({
          address: ESCROW_CONTRACT_ADDRESS,
          abi: nexoraEscrowAbi,
          functionName: "createAndFundMilestone",
          args: [
            params.developerWallet,
            params.amountUsdcUnits,
            BigInt(params.minFloorBps),
            BigInt(params.challengeWindowSec),
            BigInt(params.deadlineUnixSec),
            params.specHash,
            params.publicTestsHash,
            params.hiddenTestsHash
          ]
        });
        setFundTxHash(txHash);
        setStep("waiting_funding");
        await waitForTransactionReceipt(wagmiConfig, { hash: txHash });
        setStep("success");
        return txHash;
      } catch (err) {
        setStep("error");
        setErrorMessage(translateEvmError(err));
        return null;
      }
    },
    [address, allowanceQuery, chainId, switchChainAsync, writeContractAsync]
  );

  return {
    step,
    approveTxHash,
    fundTxHash,
    errorMessage,
    currentAllowance: allowanceQuery.data ?? 0n,
    executeFunding,
    reset
  };
}
