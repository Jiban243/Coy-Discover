"use client";

import {
  useRef,
  useState,
  type PointerEvent,
} from "react";

import type {
  PublicProfile,
  SwipeAction,
} from "@/types/discover";

import {
  resolveSwipeGesture,
} from "@/lib/swipe-gesture";

import { ProfileCard } from "./profile-card";

interface SwipeCardProps {
  profile: PublicProfile;
  disabled: boolean;
  exitAction: SwipeAction | null;
  onSwipe: (action: SwipeAction) => void;
}

interface ActiveGesture {
  pointerId: number;
  startX: number;
  startY: number;
  width: number;
}

export function SwipeCard({
  profile,
  disabled,
  exitAction,
  onSwipe,
}: SwipeCardProps) {
  const gesture = useRef<ActiveGesture | null>(null);

  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);

  function resetGesture() {
    gesture.current = null;
    setDragging(false);
    setOffset(0);
  }

  function handlePointerDown(
    event: PointerEvent<HTMLDivElement>
  ) {
    if (
      disabled ||
      exitAction ||
      gesture.current ||
      !event.isPrimary ||
      event.button !== 0
    ) {
      return;
    }

    gesture.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      width: event.currentTarget.getBoundingClientRect().width,
    };

    event.currentTarget.setPointerCapture(
      event.pointerId
    );

    setDragging(true);
  }

  function handlePointerMove(
    event: PointerEvent<HTMLDivElement>
  ) {
    const active = gesture.current;

    if (!active || active.pointerId !== event.pointerId) {
      return;
    }

    if (disabled || exitAction) {
      resetGesture();
      return;
    }

    const delta = event.clientX - active.startX;

    setOffset(
      Math.max(-active.width, Math.min(active.width, delta))
    );
  }

  function handlePointerUp(
    event: PointerEvent<HTMLDivElement>
  ) {
    const active = gesture.current;

    if (!active || active.pointerId !== event.pointerId) {
      return;
    }

    const action = resolveSwipeGesture(
      event.clientX - active.startX,
      event.clientY - active.startY,
      active.width
    );

    resetGesture();

    if (
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(
        event.pointerId
      );
    }

    if (!disabled && !exitAction && action) {
      onSwipe(action);
    }
  }

  function handlePointerCancel(
    event: PointerEvent<HTMLDivElement>
  ) {
    if (gesture.current?.pointerId === event.pointerId) {
      resetGesture();
    }
  }

  const rotation = Math.max(
    -15,
    Math.min(15, offset / 12)
  );

  const direction = exitAction ??
    (offset > 0 ? "like" : offset < 0 ? "pass" : null);

  const feedbackOpacity = exitAction
    ? 1
    : Math.min(1, Math.max(0, (Math.abs(offset) - 15) / 65));

  const transform = exitAction
    ? exitAction === "like"
      ? "translateX(120%) rotate(18deg)"
      : "translateX(-120%) rotate(-18deg)"
    : `translateX(${offset}px) rotate(${rotation}deg)`;

  return (
    <div className="swipe-card-stage">
      <div
        className={[
          "swipe-card-motion",
          dragging ? "is-dragging" : "",
          exitAction ? "is-exiting" : "",
          disabled ? "is-disabled" : "",
        ].join(" ")}
        style={{ transform }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        onLostPointerCapture={handlePointerCancel}
      >
        <ProfileCard profile={profile} />

        {direction && (
          <div
            aria-hidden="true"
            className={`swipe-stamp stamp-${direction}`}
            style={{ opacity: feedbackOpacity }}
          >
            {direction === "like" ? "LIKE" : "PASS"}
          </div>
        )}
      </div>
    </div>
  );
}
