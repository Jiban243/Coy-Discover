import {
  getMatches,
} from "@/server/services/matches";

import {
  databaseResponse,
} from "@/server/http/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /matches
 *
 * Return only the logged-in user's
 * established mutual matches.
 */
export function GET(): Response {
  return databaseResponse(getMatches);
}
