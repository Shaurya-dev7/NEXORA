import type { FastifyReply, FastifyRequest } from "fastify";
import { PrivyClient } from "@privy-io/server-auth";
import type { User, UserRole } from "@prisma/client";
import { ForbiddenError, UnauthorizedError } from "../utils/errors.js";
import type { UserRepository } from "../repositories/user.repository.js";

export interface PrivyTokenVerifier {
  verifyAuthToken(authToken: string): Promise<{ userId: string }>;
}

export function createPrivyVerifier(appId: string, appSecret: string): PrivyTokenVerifier {
  const client = new PrivyClient(appId, appSecret);
  return {
    async verifyAuthToken(authToken: string) {
      const claims = await client.verifyAuthToken(authToken);
      return { userId: claims.userId };
    }
  };
}

declare module "fastify" {
  interface FastifyRequest {
    privyDid?: string;
    authUser?: User;
  }
}

function extractBearerToken(authHeader: string | undefined): string {
  if (!authHeader) {
    throw new UnauthorizedError("Missing Authorization header");
  }
  const [scheme, token] = authHeader.split(" ");
  if (scheme !== "Bearer" || !token) {
    throw new UnauthorizedError("Invalid Bearer token format");
  }
  return token;
}

export function buildAuthMiddleware(
  verifier: PrivyTokenVerifier,
  userRepo: UserRepository
) {
  /**
   * Verifies Privy JWT on every protected route; requires synced User record by default.
   */
  async function verifyJwtAndLoadUser(
    request: FastifyRequest,
    _reply: FastifyReply,
    options: { requireSyncedUser: boolean } = { requireSyncedUser: true }
  ): Promise<void> {
    const token = extractBearerToken(request.headers.authorization);

    let privyDid: string;
    try {
      const verified = await verifier.verifyAuthToken(token);
      privyDid = verified.userId;
    } catch {
      throw new UnauthorizedError("Invalid or expired authentication token");
    }

    request.privyDid = privyDid;
    const user = await userRepo.findByPrivyDid(privyDid);
    if (!user && options.requireSyncedUser) {
      throw new UnauthorizedError("User profile is not synced. Call POST /api/v1/auth/sync first.");
    }
    if (user) {
      request.authUser = user;
    }
  }

  async function requireAuth(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await verifyJwtAndLoadUser(request, reply, { requireSyncedUser: true });
  }

  async function requirePrivyJwtOnly(request: FastifyRequest, reply: FastifyReply): Promise<void> {
    await verifyJwtAndLoadUser(request, reply, { requireSyncedUser: false });
  }

  function requireRole(allowedRoles: UserRole[]) {
    return async function roleGuard(request: FastifyRequest): Promise<void> {
      if (!request.authUser) {
        throw new UnauthorizedError();
      }
      if (!allowedRoles.includes(request.authUser.role)) {
        throw new ForbiddenError("Insufficient role permissions");
      }
    };
  }

  return { requireAuth, requirePrivyJwtOnly, requireRole };
}
