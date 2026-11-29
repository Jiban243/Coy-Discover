import "server-only";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  SwipeAction,
} from "@/types/discover";

/**
 * Read an existing directed swipe decision.
 *
 * A -> B is independent of B -> A.
 */
export function getSwipeAction(
  db: DatabaseSync,
  swiperId: string,
  targetId: string
): SwipeAction | null {
  const row = db.prepare(`
    SELECT action
    FROM swipes
    WHERE swiper_id = ?
      AND target_id = ?
  `).get(
    swiperId,
    targetId
  );

  if (!row) {
    return null;
  }

  if (
    row.action !== "like" &&
    row.action !== "pass"
  ) {
    throw new Error(
      "Invalid stored swipe action."
    );
  }

  return row.action;
}

/**
 * Store a new swipe.
 *
 * Duplicate decisions are not overwritten.
 * Conflict handling belongs to the service layer.
 */
export function recordSwipe(
  db: DatabaseSync,
  swiperId: string,
  targetId: string,
  action: SwipeAction
): void {
  db.prepare(`
    INSERT INTO swipes (
      swiper_id,
      target_id,
      action
    )
    VALUES (?, ?, ?)
  `).run(
    swiperId,
    targetId,
    action
  );
}

/**
 * Internal-only reciprocal-like check.
 *
 * Never expose either individual swipe decision
 * through a public API.
 */
export function hasMutualLikes(
  db: DatabaseSync,
  firstUserId: string,
  secondUserId: string
): boolean {
  if (firstUserId === secondUserId) {
    return false;
  }

  return (
    getSwipeAction(
      db,
      firstUserId,
      secondUserId
    ) === "like" &&
    getSwipeAction(
      db,
      secondUserId,
      firstUserId
    ) === "like"
  );
}
