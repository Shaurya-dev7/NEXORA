import { z } from "zod";

export const CommitShaSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{40}$/, "commitSha must be a 40-character hex SHA-1");

export const GithubPullRequestEventSchema = z.object({
  action: z.string(),
  number: z.number().int().positive(),
  installation: z.object({ id: z.number().int().positive() }).optional(),
  repository: z.object({
    full_name: z.string().min(1)
  }),
  pull_request: z.object({
    number: z.number().int().positive(),
    head: z.object({
      sha: CommitShaSchema
    })
  })
});

export const GithubPushEventSchema = z.object({
  after: CommitShaSchema,
  installation: z.object({ id: z.number().int().positive() }).optional(),
  repository: z.object({
    full_name: z.string().min(1)
  })
});

export const BundleClaimParamSchema = z.object({
  runId: z.string().uuid("Invalid run UUID")
});

export const BundleClaimBodySchema = z.object({
  commitSha: CommitShaSchema
});

export const SuiteBreakdownItemSchema = z.object({
  suite: z.string().min(1).max(100),
  weightBps: z.number().int().min(1).max(10_000),
  passed: z.number().int().min(0),
  total: z.number().int().min(0),
  earnedBps: z.number().int().min(0).max(10_000)
});

export const RefereeCallbackBodySchema = z.object({
  runId: z.string().uuid("Invalid run UUID"),
  milestoneId: z.string().uuid("Invalid milestone UUID"),
  commitSha: CommitShaSchema,
  timedOut: z.boolean().default(false),
  scoreBps: z.number().int().min(0).max(10_000),
  sanitizedLog: z.string().max(10_000),
  suiteBreakdown: z.array(SuiteBreakdownItemSchema).max(50).optional()
});

export type BundleClaimBody = z.infer<typeof BundleClaimBodySchema>;
export type RefereeCallbackBody = z.infer<typeof RefereeCallbackBodySchema>;
