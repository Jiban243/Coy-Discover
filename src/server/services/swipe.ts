import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  PublicMatch,
  SwipeResponse,
} from "@/types/discover";

import {
  CURRENT_USER_ID,
} from "@/server/constants";

import {
  getProfileById,
} from "@/server/repositories/profiles";

import {
  getSwipeAction,
  recordSwipe,
  hasMutualLikes,
} from "@/server/repositories/swipes";

import {
  createMatch,
  getMatchForPair,
} from "@/server/repositories/matches";

import {
  validateSwipeRequest,
} from "@/server/validation/swipe";

import {
  ServiceError,
} from "./errors";


function buildResponse(
  match: PublicMatch | null
): SwipeResponse {
  if (match) {
    return {
      success: true,
      matched: true,
      match,
    };
  }

  return {
    success: true,
    matched: false,
    match: null,
  };
}


/**
 * Process a swipe as one atomic database operation.
 *
 * The client cannot choose the current user.
 * Incoming-like information is only disclosed
 * through an established mutual match.
 */
export function processSwipe(
  db: DatabaseSync,
  input: unknown
): SwipeResponse {
  const request =
    validateSwipeRequest(input);

  const userId = CURRENT_USER_ID;
  const targetId = request.profileId;
  const action = request.action;

  if (targetId === userId) {
    throw new ServiceError(
      "SELF_SWIPE_NOT_ALLOWED",
      400,
      "You cannot swipe on your own profile."
    );
  }

  // Acquire the write lock before reading swipe state.
  db.exec("BEGIN IMMEDIATE");

  try {
    const target =
      getProfileById(db, targetId);

    if (!target) {
      throw new ServiceError(
        "PROFILE_NOT_FOUND",
        404,
        "Profile not found."
      );
    }

    const existingAction = getSwipeAction(
      db,
      userId,
      targetId
    );

    let match: PublicMatch | null = null;

    if (existingAction !== null) {

      // A second, different decision is prohibited.
      if (existingAction !== action) {
        throw new ServiceError(
          "SWIPE_CONFLICT",
          409,
          "This profile has already been swiped on."
        );
      }

      // Identical retries return the existing outcome.
      if (action === "like") {
        match = getMatchForPair(
          db,
          userId,
          targetId
        );
      }

    } else {

      recordSwipe(
        db,
        userId,
        targetId,
        action
      );

      // Passes never inspect the other user's interest.
      if (
        action === "like" &&
        hasMutualLikes(
          db,
          userId,
          targetId
        )
      ) {
        match = createMatch(
          db,
          userId,
          targetId
        );
      }
    }

    const response = buildResponse(match);

    db.exec("COMMIT");

    return response;

  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
