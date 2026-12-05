/* Numbers that set how the game feels, in one place. */

/**
 * Everything that moves across the ground (the player, jogging and sprinting, and the people who
 * walk beside them) goes this many times the original pace. 1 is the original speed.
 * Jump height, gravity and camera sensitivity do not depend on it.
 */
export const MOVE_SPEED_MULTIPLIER = 2

/** The original jogging pace in metres per second, before the multiplier. */
const BASE_SPEED = 4.6

/** The player's jogging speed in metres per second. */
export const PLAYER_SPEED = BASE_SPEED * MOVE_SPEED_MULTIPLIER

/** Sprinting (holding Shift, only when racing the curfew) is this much faster than jogging. */
export const SPRINT_FACTOR = 1.6

/**
 * How far the legs swing per metre travelled (radians of the walk cycle). Going faster means longer
 * strides as well as quicker ones, so the cycle does not simply speed up with the multiplier.
 */
export const STRIDE = 2.1 / MOVE_SPEED_MULTIPLIER ** 0.6

/** The legs never cycle faster than this (radians per second), however fast the ground goes by. */
export const MAX_CADENCE = 15

/** The player is moved in steps no longer than this (metres), so a fast runner cannot pass through a wall or a trigger. */
export const MOVE_STEP = 0.25
