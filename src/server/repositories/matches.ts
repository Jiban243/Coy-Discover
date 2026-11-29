import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import { z } from "zod";

import type {
  PublicMatch,
} from "@/types/discover";

import {
  PUBLIC_PROFILE_COLUMNS,
  toPublicProfile,
} from "./profiles";

const matchMetadataSchema = z.object({
  match_id: z.number().int().positive(),
  match_created_at: z.string().min(1),
});

/**
 * Public match serializer.
 *
 * Returns the other person's public profile,
 * never private swipe records.
 */
function toPublicMatch(
  row: Record<string, unknown>
): PublicMatch {
  const metadata =
    matchMetadataSchema.parse(row);

  return {
    id: metadata.match_id,
    profile: toPublicProfile(row),
    createdAt: metadata.match_created_at,
  };
}

/**
 * Retrieve a mutual match between two users,
 * from the first user's perspective.
 */
export function getMatchForPair(
  db: DatabaseSync,
  currentUserId: string,
  otherUserId: string
): PublicMatch | null {
  const row = db.prepare(`
    SELECT
      m.id AS match_id,
      m.created_at AS match_created_at,
      ${PUBLIC_PROFILE_COLUMNS}
    FROM matches AS m
    JOIN profiles AS p
      ON p.id = ?
    WHERE m.user_one_id = min(?, ?)
      AND m.user_two_id = max(?, ?)
  `).get(
    otherUserId,
    currentUserId,
    otherUserId,
    currentUserId,
    otherUserId
  );

  return row
    ? toPublicMatch(row)
    : null;
}

/**
 * Create a canonical mutual match.
 *
 * The database independently verifies that
 * both users have liked each other.
 */
export function createMatch(
  db: DatabaseSync,
  currentUserId: string,
  otherUserId: string
): PublicMatch {
  db.prepare(`
    INSERT INTO matches (
      user_one_id,
      user_two_id
    )
    VALUES (
      min(?, ?),
      max(?, ?)
    )
  `).run(
    currentUserId,
    otherUserId,
    currentUserId,
    otherUserId
  );

  const match = getMatchForPair(
    db,
    currentUserId,
    otherUserId
  );

  if (!match) {
    throw new Error(
      "Created match could not be retrieved."
    );
  }

  return match;
}

/**
 * Retrieve only matches involving the
 * specified user.
 *
 * Results are newest-first, with match ID
 * providing deterministic tie-breaking.
 */
export function getMatchesForUser(
  db: DatabaseSync,
  currentUserId: string
): PublicMatch[] {
  const rows = db.prepare(`
    SELECT
      m.id AS match_id,
      m.created_at AS match_created_at,
      ${PUBLIC_PROFILE_COLUMNS}
    FROM matches AS m
    JOIN profiles AS p
      ON p.id = CASE
        WHEN m.user_one_id = ?
          THEN m.user_two_id
        ELSE m.user_one_id
      END
    WHERE m.user_one_id = ?
       OR m.user_two_id = ?
    ORDER BY
      m.created_at DESC,
      m.id DESC
  `).all(
    currentUserId,
    currentUserId,
    currentUserId
  );

  return rows.map(toPublicMatch);
}
