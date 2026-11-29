import "server-only";

import { randomInt } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";

import {
  CURRENT_USER_ID,
  SEEDED_INCOMING_LIKES,
} from "@/server/constants";

import {
  ALL_PROFILES,
  MOCK_PROFILES,
} from "./profiles";

import { validateSeedProfiles } from "./validate";

export interface SeedResult {
  status: "initialized" | "already-initialized";
  totalProfiles: number;
  discoverableProfiles: number;
  incomingLikes: number;
}

function selectIncomingLikes(): string[] {
  const ids = MOCK_PROFILES.map(
    (profile) => profile.id
  );

  // Fisher-Yates shuffle.
  for (let i = ids.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }

  return ids.slice(0, SEEDED_INCOMING_LIKES);
}

function getIncomingLikeCount(
  db: DatabaseSync
): number {
  const row = db.prepare(`
    SELECT COUNT(*) AS count
    FROM swipes
    WHERE target_id = ?
      AND action = 'like'
  `).get(CURRENT_USER_ID);

  return Number(row?.count ?? 0);
}

export function seedDatabase(
  db: DatabaseSync
): SeedResult {
  validateSeedProfiles(ALL_PROFILES);

  db.exec("BEGIN IMMEDIATE");

  try {
    const existingProfiles = db.prepare(`
      SELECT id
      FROM profiles
      ORDER BY id
    `).all();

    if (existingProfiles.length > 0) {
      const existingIds = existingProfiles.map(
        (row) => String(row.id)
      );

      const expectedIds = ALL_PROFILES
        .map((profile) => profile.id)
        .sort();

      const datasetMatches =
        existingIds.length === expectedIds.length &&
        existingIds.every(
          (id, index) => id === expectedIds[index]
        );

      if (!datasetMatches) {
        throw new Error(
          "Existing database does not match the expected seed dataset."
        );
      }

      const incomingLikes = getIncomingLikeCount(db);

      if (incomingLikes !== SEEDED_INCOMING_LIKES) {
        throw new Error(
          "Existing database has an unexpected incoming-like count."
        );
      }

      db.exec("COMMIT");

      return {
        status: "already-initialized",
        totalProfiles: ALL_PROFILES.length,
        discoverableProfiles: MOCK_PROFILES.length,
        incomingLikes,
      };
    }

    const insertProfile = db.prepare(`
      INSERT INTO profiles (
        id,
        name,
        age,
        photo_url,
        bio,
        city,
        college,
        interests
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const profile of ALL_PROFILES) {
      insertProfile.run(
        profile.id,
        profile.name,
        profile.age,
        profile.photoUrl,
        profile.bio,
        profile.city,
        profile.college,
        JSON.stringify(profile.interests)
      );
    }

    const insertIncomingLike = db.prepare(`
      INSERT INTO swipes (
        swiper_id,
        target_id,
        action
      )
      VALUES (?, ?, 'like')
    `);

    for (const profileId of selectIncomingLikes()) {
      insertIncomingLike.run(
        profileId,
        CURRENT_USER_ID
      );
    }

    const incomingLikes = getIncomingLikeCount(db);

    if (incomingLikes !== SEEDED_INCOMING_LIKES) {
      throw new Error(
        "Incoming-like initialization failed."
      );
    }

    db.exec("COMMIT");

    return {
      status: "initialized",
      totalProfiles: ALL_PROFILES.length,
      discoverableProfiles: MOCK_PROFILES.length,
      incomingLikes,
    };
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
