import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import {
  NEXORA_ESCROW_EIP712_DOMAIN,
  VERIFICATION_RECEIPT_TYPES
} from "../abi/nexoraEscrowAbi.js";
import { ValidationError } from "../utils/errors.js";

export interface SignReceiptPayload {
  milestoneId: bigint;
  commitHash: `0x${string}`;
  scoreBps: bigint;
  nonce: bigint;
}

export class SignerService {
  private readonly account: PrivateKeyAccount;
  private readonly chainId: number;
  private readonly verifyingContract: `0x${string}`;

  constructor(options: {
    refereePrivateKey: `0x${string}`;
    chainId: number;
    verifyingContract: `0x${string}`;
  }) {
    this.account = privateKeyToAccount(options.refereePrivateKey);
    this.chainId = options.chainId;
    this.verifyingContract = options.verifyingContract;
  }

  getAddress(): `0x${string}` {
    return this.account.address;
  }

  getDomain() {
    return {
      name: NEXORA_ESCROW_EIP712_DOMAIN.name,
      version: NEXORA_ESCROW_EIP712_DOMAIN.version,
      chainId: this.chainId,
      verifyingContract: this.verifyingContract
    } as const;
  }

  /**
   * Signs an EIP-712 VerificationReceipt strictly matching NexoraEscrow.sol.
   */
  async signVerificationReceipt(payload: SignReceiptPayload): Promise<`0x${string}`> {
    if (payload.scoreBps < 0n || payload.scoreBps > 10_000n) {
      throw new ValidationError("scoreBps must be between 0 and 10000");
    }
    if (!/^0x[0-9a-fA-F]{64}$/.test(payload.commitHash)) {
      throw new ValidationError("commitHash must be a valid bytes32 hex string");
    }

    return this.account.signTypedData({
      domain: this.getDomain(),
      types: VERIFICATION_RECEIPT_TYPES,
      primaryType: "VerificationReceipt",
      message: {
        milestoneId: payload.milestoneId,
        commitHash: payload.commitHash,
        scoreBps: payload.scoreBps,
        nonce: payload.nonce
      }
    });
  }
}
