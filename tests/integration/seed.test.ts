import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
} from "vitest";

import type { DatabaseSync } from "node:sqlite";

import {
  openDatabase,
} from "@/server/db/connection";

import {
  CURRENT_USER_ID,
  MIN_DISCOVER_PROFILES,
  SEEDED_INCOMING_LIKES,
} from "@/server/constants";

import {
  ALL_PROFILES,
  MOCK_PROFILES,
  DEMO_USER,
} from "@/server/seed/profiles";

import {
  validateSeedProfiles,
} from "@/server/seed/validate";

import {
  seedDatabase,
} from "@/server/seed/seed";


describe("Mock profile dataset", () => {

  it("contains 30 valid adult discovery profiles", () => {
    expect(MOCK_PROFILES)
      .toHaveLength(MIN_DISCOVER_PROFILES);

    expect(() =>
      validateSeedProfiles(ALL_PROFILES)
    ).not.toThrow();

    for (const profile of MOCK_PROFILES) {
      expect(profile.age)
        .toBeGreaterThanOrEqual(18);

      expect(profile.name.length)
        .toBeGreaterThan(0);

      expect(profile.bio.length)
        .toBeGreaterThan(0);

      expect(profile.interests.length)
        .toBeGreaterThan(0);

      expect(
        profile.city || profile.college
      ).toBeTruthy();

      expect(profile.photoUrl).toBe(
        `/profiles/${profile.id}.svg`
      );
    }
  });


  it("contains unique profile identifiers", () => {
    const ids = ALL_PROFILES.map(
      (profile) => profile.id
    );

    expect(new Set(ids).size)
      .toBe(ids.length);

    expect(
      MOCK_PROFILES.some(
        (profile) => profile.id === CURRENT_USER_ID
      )
    ).toBe(false);
  });


  it("rejects underage profiles", () => {
    const invalid = ALL_PROFILES.map(
      (profile, index) =>
        index === 1
          ? { ...profile, age: 17 }
          : profile
    );

    expect(() =>
      validateSeedProfiles(invalid)
    ).toThrow();
  });


  it("requires exactly one demo user", () => {
    expect(() =>
      validateSeedProfiles(MOCK_PROFILES)
    ).toThrow(/Exactly one demo user/);
  });


  it("rejects duplicate profile IDs", () => {
    expect(() =>
      validateSeedProfiles([
        ...ALL_PROFILES,
        MOCK_PROFILES[0],
      ])
    ).toThrow(/Duplicate profile IDs/);
  });


  it("rejects insufficient discoverable profiles", () => {
    expect(() =>
      validateSeedProfiles(
        ALL_PROFILES.slice(0, -1)
      )
    ).toThrow(/At least 30/);
  });


  it("rejects private fields in public profile data", () => {
    const invalid = [
      {
        ...DEMO_USER,
        likedYou: true,
      },
      ...MOCK_PROFILES,
    ];

    expect(() =>
      validateSeedProfiles(invalid)
    ).toThrow();
  });

});


describe("Database seeding", () => {
  let db: DatabaseSync;

  beforeEach(() => {
    db = openDatabase(":memory:");
  });

  afterEach(() => {
    db.close();
  });


  it("seeds all profiles including the demo user", () => {
    const result = seedDatabase(db);

    expect(result.status)
      .toBe("initialized");

    expect(result.totalProfiles)
      .toBe(31);

    expect(result.discoverableProfiles)
      .toBe(30);

    const row = db.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(row?.count).toBe(31);

    const demo = db.prepare(`
      SELECT id
      FROM profiles
      WHERE id = ?
    `).get(CURRENT_USER_ID);

    expect(demo?.id)
      .toBe(CURRENT_USER_ID);
  });


  it("creates six distinct private incoming likes", () => {
    seedDatabase(db);

    const rows = db.prepare(`
      SELECT swiper_id, target_id, action
      FROM swipes
    `).all();

    expect(rows)
      .toHaveLength(SEEDED_INCOMING_LIKES);

    expect(
      new Set(
        rows.map((row) => row.swiper_id)
      ).size
    ).toBe(SEEDED_INCOMING_LIKES);

    for (const row of rows) {
      expect(row.target_id)
        .toBe(CURRENT_USER_ID);

      expect(row.swiper_id)
        .not.toBe(CURRENT_USER_ID);

      expect(row.action)
        .toBe("like");

      expect(
        MOCK_PROFILES.some(
          (profile) => profile.id === row.swiper_id
        )
      ).toBe(true);
    }
  });


  it("starts without outgoing swipes or matches", () => {
    seedDatabase(db);

    const outgoing = db.prepare(`
      SELECT COUNT(*) AS count
      FROM swipes
      WHERE swiper_id = ?
    `).get(CURRENT_USER_ID);

    const matches = db.prepare(`
      SELECT COUNT(*) AS count
      FROM matches
    `).get();

    expect(outgoing?.count).toBe(0);
    expect(matches?.count).toBe(0);
  });


  it("preserves original incoming likes on reseeding", () => {
    seedDatabase(db);

    const first = db.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    const result = seedDatabase(db);

    expect(result.status)
      .toBe("already-initialized");

    const second = db.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    expect(second).toEqual(first);

    const profiles = db.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(profiles?.count).toBe(31);
  });


  it("preserves existing swipes and mutual matches", () => {
    seedDatabase(db);

    const incoming = db.prepare(`
      SELECT swiper_id
      FROM swipes
      WHERE target_id = ?
      LIMIT 1
    `).get(CURRENT_USER_ID);

    expect(incoming).toBeDefined();

    const profileId = String(incoming?.swiper_id);

    db.prepare(`
      INSERT INTO swipes (
        swiper_id,
        target_id,
        action
      )
      VALUES (?, ?, 'like')
    `).run(
      CURRENT_USER_ID,
      profileId
    );

    const anotherProfile = MOCK_PROFILES.find(
      (profile) => profile.id !== profileId
    );

    expect(anotherProfile).toBeDefined();

    db.prepare(`
      INSERT INTO swipes (
        swiper_id,
        target_id,
        action
      )
      VALUES (?, ?, 'pass')
    `).run(
      CURRENT_USER_ID,
      anotherProfile!.id
    );

    const [firstId, secondId] = [
      CURRENT_USER_ID,
      profileId,
    ].sort();

    db.prepare(`
      INSERT INTO matches (
        user_one_id,
        user_two_id
      )
      VALUES (?, ?)
    `).run(firstId, secondId);

    const swipesBefore = db.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    const matchesBefore = db.prepare(`
      SELECT *
      FROM matches
      ORDER BY id
    `).all();

    seedDatabase(db);

    const swipesAfter = db.prepare(`
      SELECT *
      FROM swipes
      ORDER BY id
    `).all();

    const matchesAfter = db.prepare(`
      SELECT *
      FROM matches
      ORDER BY id
    `).all();

    expect(swipesAfter)
      .toEqual(swipesBefore);

    expect(matchesAfter)
      .toEqual(matchesBefore);

    expect(matchesAfter)
      .toHaveLength(1);
  });


  it("rejects a partially initialized database", () => {
    db.exec(`
      INSERT INTO profiles (
        id,
        name,
        age,
        photo_url,
        bio,
        city,
        interests
      )
      VALUES (
        'incomplete-profile',
        'Test',
        23,
        '/profiles/placeholder.svg',
        'Incomplete database test',
        'Delhi',
        '["Music"]'
      )
    `);

    expect(() =>
      seedDatabase(db)
    ).toThrow(/expected seed dataset/);

    const rows = db.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    expect(rows?.count).toBe(1);
  });


  it("rolls back all records if seeding fails", () => {
    db.exec(`
      CREATE TRIGGER simulate_seed_failure
      BEFORE INSERT ON swipes
      BEGIN
        SELECT RAISE(
          ABORT,
          'Simulated seed failure'
        );
      END;
    `);

    expect(() =>
      seedDatabase(db)
    ).toThrow(/Simulated seed failure/);

    const profiles = db.prepare(`
      SELECT COUNT(*) AS count
      FROM profiles
    `).get();

    const swipes = db.prepare(`
      SELECT COUNT(*) AS count
      FROM swipes
    `).get();

    expect(profiles?.count).toBe(0);
    expect(swipes?.count).toBe(0);
  });

});
