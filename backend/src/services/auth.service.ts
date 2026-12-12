import type { User } from "@prisma/client";
import type { AuthSyncBody } from "../schemas/auth.schema.js";
import type { UserRepository } from "../repositories/user.repository.js";
import { ConflictError } from "../utils/errors.js";

export interface UserDto {
  id: string;
  privyDid: string;
  githubId: string | null;
  githubUsername: string | null;
  email: string | null;
  walletAddress: string | null;
  role: string;
  createdAt: string;
}

export function toUserDto(user: User): UserDto {
  return {
    id: user.id,
    privyDid: user.privyDid,
    githubId: user.githubId,
    githubUsername: user.githubUsername,
    email: user.email,
    walletAddress: user.walletAddress,
    role: user.role,
    createdAt: user.createdAt.toISOString()
  };
}

export class AuthService {
  constructor(private readonly userRepo: UserRepository) {}

  async syncUser(privyDid: string, body: AuthSyncBody): Promise<UserDto> {
    if (body.walletAddress) {
      const existingByWallet = await this.userRepo.findByWalletAddress(body.walletAddress);
      if (existingByWallet && existingByWallet.privyDid !== privyDid) {
        throw new ConflictError("Wallet address is already bound to another account");
      }
    }

    if (body.githubId) {
      const existingByGithub = await this.userRepo.findByGithubId(body.githubId);
      if (existingByGithub && existingByGithub.privyDid !== privyDid) {
        throw new ConflictError("GitHub account is already bound to another user");
      }
    }

    const user = await this.userRepo.upsertByPrivyDid({
      privyDid,
      githubId: body.githubId,
      githubUsername: body.githubUsername,
      email: body.email,
      walletAddress: body.walletAddress
    });

    return toUserDto(user);
  }
}
