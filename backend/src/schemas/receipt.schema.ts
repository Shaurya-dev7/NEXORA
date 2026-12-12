import { z } from "zod";

export const RunIdParamSchema = z.object({
  runId: z.string().uuid("Invalid referee run UUID")
});

export type RunIdParam = z.infer<typeof RunIdParamSchema>;
