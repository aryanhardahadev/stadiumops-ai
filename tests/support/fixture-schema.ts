import { z } from "zod";

export const uuidSchema = z.string().uuid();
export const isoDateTimeSchema = z.string().datetime({ offset: true });

export const createReportInputFixtureSchema = z.object({
  idempotencyKey: uuidSchema,
  matchdayId: uuidSchema,
  sourceType: z.enum(["fan", "volunteer", "security", "venue_staff"]),
  verificationState: z.enum(["unverified", "verified"]),
  message: z.string(),
  reportedZoneId: uuidSchema.optional(),
  occurredAt: isoDateTimeSchema.optional(),
  requestedMode: z.enum(["live", "safe"]),
});

