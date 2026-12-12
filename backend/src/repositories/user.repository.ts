import type { PrismaClient, User } from "@prisma/client";

export interface UpsertUserInput {
  privyDid: string;
  githubId?: string;
  githubUsername?: string;
  email?: string;
  walletAddress?: string;
}

export class UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async findByPrivyDid(privyDid: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { privyDid } });
  }

  async findByWalletAddress(walletAddress: string): Promise<User | null> {
    return this.prisma.user.findUnique({
      where: { walletAddress: walletAddress.toLowerCase() }
    });
  }

  async findByGithubId(githubId: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { githubId } });
  }

  async upsertByPrivyDid(input: UpsertUserInput): Promise<User> {
    return this.prisma.user.upsert({
      where: { privyDid: input.privyDid },
      create: {
        privyDid: input.privyDid,
        githubId: input.githubId,
        githubUsername: input.githubUsername,
        email: input.email,
        walletAddress: input.walletAddress?.toLowerCase()
      },
      update: {
        ...(input.githubId !== undefined ? { githubId: input.githubId } : {}),
        ...(input.githubUsername !== undefined ? { githubUsername: input.githubUsername } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.walletAddress !== undefined
          ? { walletAddress: input.walletAddress.toLowerCase() }
          : {})
      }
    });
  }
}
