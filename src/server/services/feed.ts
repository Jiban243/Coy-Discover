import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  FeedResponse,
} from "@/types/discover";

import {
  CURRENT_USER_ID,
} from "@/server/constants";

import {
  getUnswipedProfiles,
} from "@/server/repositories/profiles";

export function getFeed(
  db: DatabaseSync
): FeedResponse {
  return {
    profiles: getUnswipedProfiles(
      db,
      CURRENT_USER_ID
    ),
  };
}
