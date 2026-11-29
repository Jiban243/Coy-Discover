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
  getProfileById,
  getUnswipedProfiles,
  toPublicProfile,
} from "@/server/repositories/profiles";

import {
  getSwipeAction,
  recordSwipe,
  hasMutualLikes,
} from "@/server/repositories/swipes";

import {
  getMatchForPair,
  createMatch,
  getMatchesForUser,
} from "@/server/repositories/matches";

const USER = CURRENT_USER_ID;

const A = MOCK_PROFILES[0].id;
const B = MOCK_PROFILES[1].id;
const C = MOCK_PROFILES[2].id;
const D = MOCK_PROFILES[3].id;

const PUBLIC_PROFILE_KEYS = [
  "id",
  "name",
  "age",
  "photoUrl",
  "bio",
  "city",
  "college",
  "interests",
].sort();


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

  const profiles = [
    DEMO_USER,
    ...MOCK_PROFILES.slice(0, 4),
  ];

  for (const profile of profiles) {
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


function insertReciprocalLikes(
  db: DatabaseSync,
  first: string,
  second: string
): void {
  recordSwipe(
    db,
    first,
    second,
    "like"
  );

  recordSwipe(
    db,
    second,
    first,
    "like"
  );
}


describe("Database repository layer", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(":memory:");
    insertTestProfiles(db);
  });

  afterEach(() => {
    db.close();
  });


  describe("Profile repository", () => {

    it("retrieves the correct public profile", () => {
      const profile =
        getProfileById(db, A);

      expect(profile)
        .toEqual(MOCK_PROFILES[0]);

      expect(
        Object.keys(profile!).sort()
      ).toEqual(PUBLIC_PROFILE_KEYS);
    });


    it("returns null for unknown or injected identifiers", () => {
      expect(
        getProfileById(
          db,
          "unknown-profile"
        )
      ).toBeNull();

      expect(
        getProfileById(
          db,
          "' OR 1=1 --"
        )
      ).toBeNull();
    });


    it("returns all unswiped profiles except the current user", () => {
      const feed =
        getUnswipedProfiles(db, USER);

      expect(
        feed.map(profile => profile.id)
      ).toEqual([A, B, C, D]);
    });


    it("excludes both liked and passed profiles", () => {
      recordSwipe(
        db,
        USER,
        A,
        "like"
      );

      recordSwipe(
        db,
        USER,
        B,
        "pass"
      );

      const feed =
        getUnswipedProfiles(db, USER);

      expect(
        feed.map(profile => profile.id)
      ).toEqual([C, D]);
    });


    it("does not change the feed when private incoming likes exist", () => {
      const before =
        getUnswipedProfiles(db, USER);

      recordSwipe(
        db,
        C,
        USER,
        "like"
      );

      recordSwipe(
        db,
        A,
        USER,
        "like"
      );

      const after =
        getUnswipedProfiles(db, USER);

      expect(after).toEqual(before);

      for (const profile of after) {
        expect(
          Object.keys(profile).sort()
        ).toEqual(PUBLIC_PROFILE_KEYS);
      }
    });


    it("returns an empty feed after every profile is swiped on", () => {
      for (const id of [A, B, C, D]) {
        recordSwipe(
          db,
          USER,
          id,
          "pass"
        );
      }

      expect(
        getUnswipedProfiles(db, USER)
      ).toEqual([]);
    });


    it("removes unexpected private fields during serialization", () => {
      const row = db.prepare(`
        SELECT *
        FROM profiles
        WHERE id = ?
      `).get(A);

      expect(row).toBeDefined();

      const publicProfile =
        toPublicProfile({
          ...row,
          likedYou: true,
          phoneNumber: "private",
          email: "private",
          incomingLikes: 4,
        });

      expect(
        Object.keys(publicProfile).sort()
      ).toEqual(PUBLIC_PROFILE_KEYS);

      expect(publicProfile)
        .toEqual(MOCK_PROFILES[0]);
    });

  });


  describe("Swipe repository", () => {

    it("returns null when no swipe exists", () => {
      expect(
        getSwipeAction(db, USER, A)
      ).toBeNull();
    });


    it("keeps swipe directions independent", () => {
      recordSwipe(
        db,
        A,
        USER,
        "like"
      );

      expect(
        getSwipeAction(db, A, USER)
      ).toBe("like");

      expect(
        getSwipeAction(db, USER, A)
      ).toBeNull();
    });


    it("records and retrieves a pass", () => {
      recordSwipe(
        db,
        USER,
        B,
        "pass"
      );

      expect(
        getSwipeAction(db, USER, B)
      ).toBe("pass");
    });


    it("rejects duplicate and conflicting swipe inserts", () => {
      recordSwipe(
        db,
        USER,
        A,
        "like"
      );

      expect(() =>
        recordSwipe(
          db,
          USER,
          A,
          "like"
        )
      ).toThrow();

      expect(() =>
        recordSwipe(
          db,
          USER,
          A,
          "pass"
        )
      ).toThrow();

      expect(
        getSwipeAction(db, USER, A)
      ).toBe("like");
    });


    it("detects only genuine reciprocal likes", () => {
      expect(
        hasMutualLikes(db, USER, A)
      ).toBe(false);

      recordSwipe(
        db,
        A,
        USER,
        "like"
      );

      expect(
        hasMutualLikes(db, USER, A)
      ).toBe(false);

      recordSwipe(
        db,
        USER,
        A,
        "like"
      );

      expect(
        hasMutualLikes(db, USER, A)
      ).toBe(true);

      recordSwipe(
        db,
        USER,
        B,
        "pass"
      );

      recordSwipe(
        db,
        B,
        USER,
        "like"
      );

      expect(
        hasMutualLikes(db, USER, B)
      ).toBe(false);

      expect(
        hasMutualLikes(db, USER, USER)
      ).toBe(false);
    });

  });


  describe("Match repository", () => {

    it("returns no matches before mutual matching", () => {
      expect(
        getMatchesForUser(db, USER)
      ).toEqual([]);

      expect(
        getMatchForPair(db, USER, A)
      ).toBeNull();

      recordSwipe(
        db,
        A,
        USER,
        "like"
      );

      expect(
        getMatchesForUser(db, USER)
      ).toEqual([]);
    });


    it("rejects match creation without reciprocal likes", () => {
      recordSwipe(
        db,
        USER,
        A,
        "like"
      );

      expect(() =>
        createMatch(db, USER, A)
      ).toThrow(
        /Match requires reciprocal likes/
      );

      expect(
        getMatchesForUser(db, USER)
      ).toEqual([]);
    });


    it("creates one canonical match readable from both perspectives", () => {
      insertReciprocalLikes(
        db,
        USER,
        A
      );

      const match =
        createMatch(db, A, USER);

      expect(match.profile.id)
        .toBe(USER);

      const fromUser =
        getMatchForPair(db, USER, A);

      const fromOther =
        getMatchForPair(db, A, USER);

      expect(fromUser?.profile.id)
        .toBe(A);

      expect(fromOther?.profile.id)
        .toBe(USER);

      expect(fromUser?.id)
        .toBe(fromOther?.id);

      expect(() =>
        createMatch(db, USER, A)
      ).toThrow();

      expect(
        getMatchesForUser(db, USER)
      ).toHaveLength(1);
    });


    it("does not return matches belonging to unrelated users", () => {
      insertReciprocalLikes(
        db,
        A,
        B
      );

      createMatch(db, A, B);

      insertReciprocalLikes(
        db,
        USER,
        C
      );

      createMatch(db, USER, C);

      const matches =
        getMatchesForUser(db, USER);

      expect(matches)
        .toHaveLength(1);

      expect(matches[0].profile.id)
        .toBe(C);
    });


    it("returns public match fields without private swipe data", () => {
      insertReciprocalLikes(
        db,
        USER,
        A
      );

      createMatch(db, USER, A);

      const [match] =
        getMatchesForUser(db, USER);

      expect(
        Object.keys(match).sort()
      ).toEqual([
        "createdAt",
        "id",
        "profile",
      ]);

      expect(
        Object.keys(match.profile).sort()
      ).toEqual(PUBLIC_PROFILE_KEYS);

      expect(match.profile)
        .toEqual(MOCK_PROFILES[0]);

      expect(match.createdAt)
        .toBeTruthy();
    });


    it("returns matches newest-first with deterministic tie-breaking", () => {
      insertReciprocalLikes(
        db,
        USER,
        A
      );

      insertReciprocalLikes(
        db,
        USER,
        B
      );

      insertReciprocalLikes(
        db,
        USER,
        C
      );

      const insert = db.prepare(`
        INSERT INTO matches (
          user_one_id,
          user_two_id,
          created_at
        )
        VALUES (?, ?, ?)
      `);

      insert.run(
        USER,
        A,
        "2026-01-01T10:00:00.000Z"
      );

      insert.run(
        USER,
        B,
        "2026-01-02T10:00:00.000Z"
      );

      insert.run(
        USER,
        C,
        "2026-01-02T10:00:00.000Z"
      );

      const matches =
        getMatchesForUser(db, USER);

      expect(
        matches.map(
          match => match.profile.id
        )
      ).toEqual([C, B, A]);
    });

  });

});
