import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  MatchesResponse,
} from "@/types/discover";

import {
  CURRENT_USER_ID,
} from "@/server/constants";

import {
  getMatchesForUser,
} from "@/server/repositories/matches";

export function getMatches(
  db: DatabaseSync
): MatchesResponse {
  return {
    matches: getMatchesForUser(
      db,
      CURRENT_USER_ID
    ),
  };
}
