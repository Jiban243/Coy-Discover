import "server-only";

import { z } from "zod";

import type {
  SwipeRequest,
} from "@/types/discover";

import {
  ServiceError,
} from "@/server/services/errors";

const swipeRequestSchema = z.object({
  profileId: z.string()
    .min(1)
    .max(128)
    .refine(value => value === value.trim()),

  action: z.enum([
    "like",
    "pass",
  ]),
}).strict();

export function validateSwipeRequest(
  input: unknown
): SwipeRequest {
  const result =
    swipeRequestSchema.safeParse(input);

  if (!result.success) {
    throw new ServiceError(
      "INVALID_REQUEST",
      400,
      "Provide a valid profileId and an action of like or pass."
    );
  }

  return result.data;
}
