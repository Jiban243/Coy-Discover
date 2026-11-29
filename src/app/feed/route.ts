import {
  getFeed,
} from "@/server/services/feed";

import {
  databaseResponse,
} from "@/server/http/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /feed
 *
 * Return all unswiped public profiles.
 */
export function GET(): Response {
  return databaseResponse(getFeed);
}
