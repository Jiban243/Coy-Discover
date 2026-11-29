import "server-only";

import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";

import type {
  PublicProfile,
} from "@/types/discover";

/**
 * Explicit allowlist of public profile columns.
 *
 * All profile queries use the alias "p".
 * Private swipe information must never be included.
 */
export const PUBLIC_PROFILE_COLUMNS = `
  p.id,
  p.name,
  p.age,
  p.photo_url,
  p.bio,
  p.city,
  p.college,
  p.interests
`;

const profileRowSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  age: z.number().int().min(18),
  photo_url: z.string().min(1),
  bio: z.string().min(1),
  city: z.string().nullable(),
  college: z.string().nullable(),
  interests: z.string(),
});

const interestsSchema = z.array(
  z.string().trim().min(1)
).min(1);

/**
 * Convert a database row into an explicitly
 * allowlisted public profile.
 */
export function toPublicProfile(
  row: Record<string, unknown>
): PublicProfile {
  const profile = profileRowSchema.parse(row);

  const interests = interestsSchema.parse(
    JSON.parse(profile.interests)
  );

  return {
    id: profile.id,
    name: profile.name,
    age: profile.age,
    photoUrl: profile.photo_url,
    bio: profile.bio,
    city: profile.city,
    college: profile.college,
    interests,
  };
}

/**
 * Retrieve one profile using public fields only.
 */
export function getProfileById(
  db: DatabaseSync,
  profileId: string
): PublicProfile | null {
  const row = db.prepare(`
    SELECT ${PUBLIC_PROFILE_COLUMNS}
    FROM profiles AS p
    WHERE p.id = ?
  `).get(profileId);

  return row
    ? toPublicProfile(row)
    : null;
}

/**
 * Return profiles not previously swiped on
 * by the current user.
 *
 * Incoming likes do not affect eligibility
 * or ordering.
 */
export function getUnswipedProfiles(
  db: DatabaseSync,
  currentUserId: string
): PublicProfile[] {
  const rows = db.prepare(`
    SELECT ${PUBLIC_PROFILE_COLUMNS}
    FROM profiles AS p
    WHERE p.id <> ?
      AND NOT EXISTS (
        SELECT 1
        FROM swipes AS s
        WHERE s.swiper_id = ?
          AND s.target_id = p.id
      )
    ORDER BY p.id ASC
  `).all(
    currentUserId,
    currentUserId
  );

  return rows.map(toPublicProfile);
}
