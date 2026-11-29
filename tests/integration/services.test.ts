import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "vitest";

import type {
  DatabaseSync,
} from "node:sqlite";

import type {
  SwipeAction,
  ApiErrorCode,
} from "@/types/discover";

import {
  openDatabase,
} from "@/server/db/connection";

import {
  CURRENT_USER_ID,
} from "@/server/constants";

import {
  DEMO_USER,
  MOCK_PROFILES,
} from "@/server/seed/profiles";

import {
  recordSwipe,
  getSwipeAction,
} from "@/server/repositories/swipes";

import {
  createMatch,
} from "@/server/repositories/matches";

import {
  getFeed,
} from "@/server/services/feed";

import {
  getMatches,
} from "@/server/services/matches";

import {
  processSwipe,
} from "@/server/services/swipe";

import {
  ServiceError,
} from "@/server/services/errors";


const USER = CURRENT_USER_ID;

const A = MOCK_PROFILES[0].id;
const B = MOCK_PROFILES[1].id;
const C = MOCK_PROFILES[2].id;
const D = MOCK_PROFILES[3].id;

const NO_MATCH = {
  success: true,
  matched: false,
  match: null,
};


function insertTestProfiles(
  db: DatabaseSync
): void {
  const insert = db.prepare(`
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

  for (const profile of [
    DEMO_USER,
    ...MOCK_PROFILES.slice(0, 4),
  ]) {
    insert.run(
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
}


function countOutgoing(
  db: DatabaseSync
): number {
  const row = db.prepare(`
    SELECT COUNT(*) AS count
    FROM swipes
    WHERE swiper_id = ?
  `).get(USER);

  return Number(row?.count ?? 0);
}


function countMatches(
  db: DatabaseSync
): number {
  const row = db.prepare(`
    SELECT COUNT(*) AS count
    FROM matches
  `).get();

  return Number(row?.count ?? 0);
}


function expectServiceError(
  operation: () => unknown,
  code: ApiErrorCode,
  status: number
): void {
  let caught: unknown;

  try {
    operation();
  } catch (error) {
    caught = error;
  }

  expect(caught)
    .toBeInstanceOf(ServiceError);

  expect(caught).toMatchObject({
    code,
    status,
  });
}


const matchingCases: {
  action: SwipeAction;
  incoming: SwipeAction | null;
  matched: boolean;
}[] = [
  {
    action: "like",
    incoming: "like",
    matched: true,
  },
  {
    action: "like",
    incoming: "pass",
    matched: false,
  },
  {
    action: "like",
    incoming: null,
    matched: false,
  },
  {
    action: "pass",
    incoming: "like",
    matched: false,
  },
  {
    action: "pass",
    incoming: "pass",
    matched: false,
  },
  {
    action: "pass",
    incoming: null,
    matched: false,
  },
];


describe("Discover business logic services", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(":memory:");
    insertTestProfiles(db);
  });

  afterEach(() => {
    db.close();
  });


  describe("Feed service", () => {

    it("returns every unswiped profile except the current user", () => {
      const response = getFeed(db);

      expect(
        response.profiles.map(p => p.id)
      ).toEqual([A, B, C, D]);

      expect(
        Object.keys(response)
      ).toEqual(["profiles"]);
    });


    it("removes both liked and passed profiles from the feed", () => {
      processSwipe(db, {
        profileId: A,
        action: "like",
      });

      processSwipe(db, {
        profileId: B,
        action: "pass",
      });

      expect(
        getFeed(db).profiles.map(p => p.id)
      ).toEqual([C, D]);
    });


    it("does not expose incoming likes through feed content or order", () => {
      const before = getFeed(db);

      recordSwipe(db, A, USER, "like");
      recordSwipe(db, C, USER, "like");

      const after = getFeed(db);

      expect(after).toEqual(before);

      for (const profile of after.profiles) {
        expect(
          Object.keys(profile).sort()
        ).toEqual([
          "age",
          "bio",
          "city",
          "college",
          "id",
          "interests",
          "name",
          "photoUrl",
        ]);
      }
    });


    it("returns an empty feed after all profiles are swiped on", () => {
      for (const profileId of [A, B, C, D]) {
        processSwipe(db, {
          profileId,
          action: "pass",
        });
      }

      expect(getFeed(db)).toEqual({
        profiles: [],
      });

      expect(countOutgoing(db)).toBe(4);
    });

  });


  describe("Swipe request validation", () => {

    it("rejects malformed requests and client-supplied private fields", () => {
      const invalidInputs: unknown[] = [
        null,
        [],
        {},
        {
          profileId: "",
          action: "like",
        },
        {
          profileId: 123,
          action: "like",
        },
        {
          profileId: A,
          action: "unknown",
        },
        {
          profileId: A,
          action: "like",
          userId: B,
        },
        {
          profileId: A,
          action: "like",
          matched: true,
        },
      ];

      for (const input of invalidInputs) {
        expectServiceError(
          () => processSwipe(db, input),
          "INVALID_REQUEST",
          400
        );
      }

      expect(countOutgoing(db)).toBe(0);
      expect(countMatches(db)).toBe(0);
    });


    it("rejects self-swipes", () => {
      expectServiceError(
        () => processSwipe(db, {
          profileId: USER,
          action: "like",
        }),
        "SELF_SWIPE_NOT_ALLOWED",
        400
      );

      expect(countOutgoing(db)).toBe(0);
    });


    it("rejects unknown profile identifiers", () => {
      expectServiceError(
        () => processSwipe(db, {
          profileId: "unknown-profile",
          action: "like",
        }),
        "PROFILE_NOT_FOUND",
        404
      );

      expect(countOutgoing(db)).toBe(0);
    });


    it("does not interpret injected profile identifiers as SQL", () => {
      expectServiceError(
        () => processSwipe(db, {
          profileId: "' OR 1=1 --",
          action: "like",
        }),
        "PROFILE_NOT_FOUND",
        404
      );

      expect(countOutgoing(db)).toBe(0);
      expect(getFeed(db).profiles).toHaveLength(4);
    });

  });


  describe("Mutual matching rules", () => {

    it.each(matchingCases)(
      "action=$action incoming=$incoming creates match=$matched",
      ({ action, incoming, matched }) => {

        if (incoming !== null) {
          recordSwipe(
            db,
            A,
            USER,
            incoming
          );
        }

        const result = processSwipe(db, {
          profileId: A,
          action,
        });

        expect(result.success).toBe(true);
        expect(result.matched).toBe(matched);

        expect(
          getSwipeAction(db, USER, A)
        ).toBe(action);

        expect(countOutgoing(db)).toBe(1);

        expect(
          getFeed(db).profiles.map(p => p.id)
        ).not.toContain(A);

        if (matched) {
          expect(result.match)
            .not.toBeNull();

          expect(result.match?.profile)
            .toEqual(MOCK_PROFILES[0]);

          expect(
            Object.keys(result.match!).sort()
          ).toEqual([
            "createdAt",
            "id",
            "profile",
          ]);

          expect(countMatches(db)).toBe(1);

          expect(getMatches(db)).toEqual({
            matches: [result.match],
          });

        } else {
          expect(result).toEqual(NO_MATCH);
          expect(countMatches(db)).toBe(0);

          expect(getMatches(db)).toEqual({
            matches: [],
          });
        }
      }
    );

  });


  describe("Idempotency and conflict handling", () => {

    it("handles repeated identical passes without revealing incoming likes", () => {
      recordSwipe(db, A, USER, "like");

      const first = processSwipe(db, {
        profileId: A,
        action: "pass",
      });

      const second = processSwipe(db, {
        profileId: A,
        action: "pass",
      });

      expect(first).toEqual(NO_MATCH);
      expect(second).toEqual(first);

      expect(countOutgoing(db)).toBe(1);
      expect(countMatches(db)).toBe(0);
    });


    it("handles repeated non-mutual likes safely", () => {
      const first = processSwipe(db, {
        profileId: A,
        action: "like",
      });

      const second = processSwipe(db, {
        profileId: A,
        action: "like",
      });

      expect(first).toEqual(NO_MATCH);
      expect(second).toEqual(first);

      expect(countOutgoing(db)).toBe(1);
      expect(countMatches(db)).toBe(0);
    });


    it("returns the original match on identical mutual-like retries", () => {
      recordSwipe(db, A, USER, "like");

      const first = processSwipe(db, {
        profileId: A,
        action: "like",
      });

      const second = processSwipe(db, {
        profileId: A,
        action: "like",
      });

      expect(first.matched).toBe(true);
      expect(second).toEqual(first);

      expect(countOutgoing(db)).toBe(1);
      expect(countMatches(db)).toBe(1);

      expect(getMatches(db).matches)
        .toHaveLength(1);
    });


    it("rejects changing a previous like to a pass", () => {
      processSwipe(db, {
        profileId: A,
        action: "like",
      });

      expectServiceError(
        () => processSwipe(db, {
          profileId: A,
          action: "pass",
        }),
        "SWIPE_CONFLICT",
        409
      );

      expect(
        getSwipeAction(db, USER, A)
      ).toBe("like");

      expect(countOutgoing(db)).toBe(1);
    });


    it("rejects changing a previous pass to a like", () => {
      recordSwipe(db, A, USER, "like");

      processSwipe(db, {
        profileId: A,
        action: "pass",
      });

      expectServiceError(
        () => processSwipe(db, {
          profileId: A,
          action: "like",
        }),
        "SWIPE_CONFLICT",
        409
      );

      expect(
        getSwipeAction(db, USER, A)
      ).toBe("pass");

      expect(countMatches(db)).toBe(0);
    });

  });


  describe("Transactional integrity", () => {

    it("rolls back the swipe if match creation fails", () => {
      recordSwipe(db, A, USER, "like");

      db.exec(`
        CREATE TRIGGER simulated_match_failure
        BEFORE INSERT ON matches
        BEGIN
          SELECT RAISE(
            ABORT,
            'Simulated match failure'
          );
        END;
      `);

      expect(() =>
        processSwipe(db, {
          profileId: A,
          action: "like",
        })
      ).toThrow(/Simulated match failure/);

      // No partially committed outgoing swipe.
      expect(
        getSwipeAction(db, USER, A)
      ).toBeNull();

      // The original incoming interest survives.
      expect(
        getSwipeAction(db, A, USER)
      ).toBe("like");

      expect(countOutgoing(db)).toBe(0);
      expect(countMatches(db)).toBe(0);

      // The failed swipe has not consumed the profile.
      expect(
        getFeed(db).profiles.map(p => p.id)
      ).toContain(A);

      db.exec(
        "DROP TRIGGER simulated_match_failure"
      );

      // A retry can now complete successfully.
      const retry = processSwipe(db, {
        profileId: A,
        action: "like",
      });

      expect(retry.matched).toBe(true);
      expect(countOutgoing(db)).toBe(1);
      expect(countMatches(db)).toBe(1);
    });

  });


  describe("Matches service and privacy", () => {

    it("does not expose pending admirers or unrelated matches", () => {
      recordSwipe(db, A, USER, "like");

      recordSwipe(db, B, C, "like");
      recordSwipe(db, C, B, "like");

      createMatch(db, B, C);

      expect(getMatches(db)).toEqual({
        matches: [],
      });
    });


    it("returns only the current user's established mutual matches", () => {
      recordSwipe(db, A, USER, "like");
      recordSwipe(db, B, USER, "like");
      recordSwipe(db, C, USER, "like");

      const mutual = processSwipe(db, {
        profileId: A,
        action: "like",
      });

      processSwipe(db, {
        profileId: B,
        action: "pass",
      });

      processSwipe(db, {
        profileId: D,
        action: "like",
      });

      const response = getMatches(db);

      expect(response).toEqual({
        matches: [mutual.match],
      });

      expect(response.matches).toHaveLength(1);

      expect(response.matches[0].profile)
        .toEqual(MOCK_PROFILES[0]);

      expect(countMatches(db)).toBe(1);
    });

  });

});
