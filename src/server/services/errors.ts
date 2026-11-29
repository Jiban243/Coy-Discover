import "server-only";

import type {
  ApiErrorCode,
} from "@/types/discover";

export class ServiceError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    public readonly status: 400 | 404 | 409 | 500,
    message: string
  ) {
    super(message);
    this.name = "ServiceError";
  }
}
