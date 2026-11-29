import {
  processSwipe,
} from "@/server/services/swipe";

import {
  databaseResponse,
} from "@/server/http/database";

import {
  readJsonBody,
  errorResponse,
} from "@/server/http/responses";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /swipe
 *
 * Record a like or pass.
 * Reveal a match only when interest is mutual.
 */
export async function POST(
  request: Request
): Promise<Response> {
  try {
    const input =
      await readJsonBody(request);

    return databaseResponse(
      (db) => processSwipe(db, input)
    );

  } catch (error) {
    return errorResponse(error);
  }
}
