import { HERO_SHEET_COLUMNS } from './constants';

/**
 * Painted hero walk sheet (#82): 12 columns × 5 rows of 256×384 frames.
 * Columns 0..3 idle, 4..7 step A, 8..11 step B; directions follow `DIR_FRAME`
 * (`down/left/right/up` = 0..3). Frame index:
 * `row * 12 + pose * 4 + dirFrame`.
 */

/** Direction frames per pose (same order as `DIR_FRAME`). */
export const HERO_WALK_DIR_COUNT = 4;
/** Idle / step A / step B pose slots on the 12-column sheet. */
export const HERO_WALK_POSE_COUNT = 3;
/** Idle pose index (columns 0..3). */
export const HERO_WALK_POSE_IDLE = 0;
/** Step A pose index (columns 4..7). */
export const HERO_WALK_POSE_STEP_A = 1;
/** Step B pose index (columns 8..11). */
export const HERO_WALK_POSE_STEP_B = 2;

/**
 * Four-beat walk cycle while the active group is moving:
 * idle → step A → idle → step B (#82).
 */
export const HERO_WALK_CYCLE: readonly number[] = [
  HERO_WALK_POSE_IDLE,
  HERO_WALK_POSE_STEP_A,
  HERO_WALK_POSE_IDLE,
  HERO_WALK_POSE_STEP_B,
];

/**
 * Duration of one walk beat. Half of the 170 ms hold-move interval
 * (`Session.holdMove`) so a held step shows idle then a stride.
 */
export const HERO_WALK_BEAT_MS = 85;

/**
 * After the last successful step, keep the walk cycle this long, then return
 * to idle. Matches the hold-move interval so a released key settles on idle.
 */
export const HERO_WALK_STOP_MS = 170;

/** Sheet frame for hero `row`, direction `dirFrame` (0..3) and pose (0..2). */
export function heroSheetFrame(row: number, dirFrame: number, pose: number): number {
  const safeRow = Number.isFinite(row) ? Math.max(0, Math.floor(row)) : 0;
  const safeDir = Number.isFinite(dirFrame)
    ? ((Math.floor(dirFrame) % HERO_WALK_DIR_COUNT) + HERO_WALK_DIR_COUNT) % HERO_WALK_DIR_COUNT
    : 0;
  const safePose = Number.isFinite(pose)
    ? ((Math.floor(pose) % HERO_WALK_POSE_COUNT) + HERO_WALK_POSE_COUNT) % HERO_WALK_POSE_COUNT
    : HERO_WALK_POSE_IDLE;
  return safeRow * HERO_SHEET_COLUMNS + safePose * HERO_WALK_DIR_COUNT + safeDir;
}

/** Idle standing frame for a hero row and direction. */
export function heroIdleFrame(row: number, dirFrame: number): number {
  return heroSheetFrame(row, dirFrame, HERO_WALK_POSE_IDLE);
}

/**
 * Pose for a walk-cycle beat index. Out-of-range values wrap; idle when the
 * group is not walking.
 */
export function heroWalkPoseAt(beatIndex: number, walking: boolean): number {
  if (!walking) return HERO_WALK_POSE_IDLE;
  if (!Number.isFinite(beatIndex)) return HERO_WALK_POSE_IDLE;
  const cycle = HERO_WALK_CYCLE.length;
  const index = ((Math.floor(beatIndex) % cycle) + cycle) % cycle;
  return HERO_WALK_CYCLE[index] ?? HERO_WALK_POSE_IDLE;
}

/** Beat index from elapsed walk time. */
export function heroWalkBeatIndex(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) return 0;
  return Math.floor(elapsedMs / HERO_WALK_BEAT_MS);
}
