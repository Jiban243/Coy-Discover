import "server-only";

import type {
  ApiErrorResponse,
} from "@/types/discover";

import {
  ServiceError,
} from "@/server/services/errors";

/**
 * All application API responses must remain uncached.
 */
export function jsonResponse<T>(
  data: T,
  status = 200
): Response {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Return expected service errors safely.
 *
 * Unexpected errors must never expose SQL queries,
 * private swipe data, stack traces or filesystem paths.
 */
export function errorResponse(
  error: unknown
): Response {
  if (error instanceof ServiceError) {
    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: error.code,
        message: error.message,
      },
    };

    return jsonResponse(
      body,
      error.status
    );
  }

  console.error(
    "[Coy API] Unexpected server error."
  );

  const body: ApiErrorResponse = {
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "Something went wrong. Please try again.",
    },
  };

  return jsonResponse(body, 500);
}

/**
 * Accept JSON request bodies only.
 */
export async function readJsonBody(
  request: Request
): Promise<unknown> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();

  if (contentType !== "application/json") {
    throw new ServiceError(
      "INVALID_REQUEST",
      400,
      "Request body must be JSON."
    );
  }

  try {
    return await request.json();
  } catch {
    throw new ServiceError(
      "INVALID_REQUEST",
      400,
      "Malformed JSON request body."
    );
  }
}
