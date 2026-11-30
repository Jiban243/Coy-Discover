import { describe, it, expect } from "vitest";
import { resolveSwipeGesture } from "@/lib/swipe-gesture";

describe("Swipe gesture detection", () => {
  it("recognizes a right swipe as a like", () => {
    expect(resolveSwipeGesture(120, 5, 320))
      .toBe("like");
  });

  it("recognizes a left swipe as a pass", () => {
    expect(resolveSwipeGesture(-120, 5, 320))
      .toBe("pass");
  });

  it("ignores a movement below the threshold", () => {
    expect(resolveSwipeGesture(79, 0, 320))
      .toBeNull();
  });

  it("accepts a movement at the threshold", () => {
    expect(resolveSwipeGesture(80, 0, 320))
      .toBe("like");
  });

  it("ignores predominantly vertical movements", () => {
    expect(resolveSwipeGesture(90, 160, 320))
      .toBeNull();
  });

  it("ignores ambiguous diagonal movements", () => {
    expect(resolveSwipeGesture(100, 90, 320))
      .toBeNull();
  });

  it("caps the threshold at 110 pixels on wide cards", () => {
    expect(resolveSwipeGesture(110, 0, 800))
      .toBe("like");
  });

  it("rejects invalid card dimensions", () => {
    expect(resolveSwipeGesture(150, 0, 0))
      .toBeNull();
  });

  it("rejects non-finite coordinates", () => {
    expect(resolveSwipeGesture(NaN, 0, 320))
      .toBeNull();
  });

  it("enforces a minimum threshold on narrow cards", () => {
    expect(resolveSwipeGesture(71, 0, 200))
      .toBeNull();
  });

  it("accepts the minimum threshold on narrow cards", () => {
    expect(resolveSwipeGesture(-72, 0, 200))
      .toBe("pass");
  });
});
