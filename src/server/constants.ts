import "server-only";

/**
 * The assignment explicitly assumes one logged-in user.
 * The current user is therefore selected by the server,
 * never by a client-provided user identifier.
 */
export const CURRENT_USER_ID = "demo-user";

/**
 * Minimum profile requirements.
 */
export const MIN_PROFILE_AGE = 18;
export const MIN_DISCOVER_PROFILES = 30;

/**
 * Private database initialization configuration.
 *
 * Six incoming likes are our chosen demo configuration,
 * not a requirement specified by Coy.
 */
export const SEEDED_INCOMING_LIKES = 6;
