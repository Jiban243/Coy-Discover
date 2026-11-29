import "server-only";

import { existsSync } from "node:fs";
import { resolve } from "node:path";

import type {
  DatabaseSync,
} from "node:sqlite";

import {
  openDatabase,
  DEFAULT_DATABASE_PATH,
} from "@/server/db/connection";

import {
  CURRENT_USER_ID,
} from "@/server/constants";

import {
  jsonResponse,
  errorResponse,
} from "./responses";

/**
 * Database location is controlled by the server.
 *
 * The environment override allows integration tests
 * to use isolated database files.
 */
function getDatabasePath(): string {
  return resolve(
    process.env.COY_DATABASE_PATH ||
    DEFAULT_DATABASE_PATH
  );
}

/**
 * Execute a synchronous database operation and
 * guarantee connection cleanup.
 */
export function withDatabase<T>(
  operation: (db: DatabaseSync) => T
): T {
  const databasePath = getDatabasePath();

  // Do not silently create an empty application database.
  if (!existsSync(databasePath)) {
    throw new Error(
      "Application database has not been initialized."
    );
  }

  const db = openDatabase(databasePath);

  try {
    const currentUser = db.prepare(`
      SELECT id
      FROM profiles
      WHERE id = ?
    `).get(CURRENT_USER_ID);

    if (!currentUser) {
      throw new Error(
        "Application database has not been seeded."
      );
    }

    return operation(db);

  } finally {
    db.close();
  }
}

/**
 * Shared execution boundary for database-backed APIs.
 */
export function databaseResponse<T>(
  operation: (db: DatabaseSync) => T
): Response {
  try {
    const result = withDatabase(operation);

    return jsonResponse(result);

  } catch (error) {
    return errorResponse(error);
  }
}
