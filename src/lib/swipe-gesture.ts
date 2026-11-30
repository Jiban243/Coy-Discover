import type { SwipeAction } from "@/types/discover";

export function resolveSwipeGesture(
  deltaX: number,
  deltaY: number,
  cardWidth: number
): SwipeAction | null {
  if (
    !Number.isFinite(deltaX) ||
    !Number.isFinite(deltaY) ||
    !Number.isFinite(cardWidth) ||
    cardWidth <= 0
  ) {
    return null;
  }

  const threshold = Math.min(
    110,
    Math.max(72, cardWidth * 0.25)
  );

  // Short movements should not consume a profile.
  if (Math.abs(deltaX) < threshold) {
    return null;
  }

  // Avoid interpreting vertical scrolling as swiping.
  if (Math.abs(deltaX) <= Math.abs(deltaY) * 1.2) {
    return null;
  }

  return deltaX > 0 ? "like" : "pass";
}
