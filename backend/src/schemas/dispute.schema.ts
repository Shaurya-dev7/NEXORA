import { z } from "zod";

export const MilestoneIdParamSchema = z.object({
  milestoneId: z.string().uuid("Invalid milestone UUID")
});

export const PinDisputeEvidenceBodySchema = z.object({
  summary: z.string().min(10).max(50_000),
  artifactUrls: z.array(z.string().url()).max(20).default([]),
  proposedDevBps: z.number().int().min(0).max(10_000).optional()
});

export type MilestoneIdParam = z.infer<typeof MilestoneIdParamSchema>;
export type PinDisputeEvidenceBody = z.infer<typeof PinDisputeEvidenceBodySchema>;
