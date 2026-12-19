import { assertValidPuzzle } from "./stars";
import type { CompletionSet, GameLevel, GameManifest } from "./types";
import { EngineError, isPlainObject } from "./validation";

function fail(code: string, message: string): never {
  throw new EngineError(code, message);
}

function assertValidManifest(manifest: GameManifest): void {
  if (!isPlainObject(manifest)) fail("invalid_manifest", "manifest must be an object");
  if (typeof manifest.content_version !== "string" || manifest.content_version.length === 0) {
    fail("invalid_manifest", "manifest.content_version must be a non-empty string");
  }
  if (!Array.isArray(manifest.levels) || manifest.levels.length === 0) {
    fail("invalid_manifest", "manifest.levels must be a non-empty array");
  }

  const levelIds = new Set<string>();
  const puzzleIds = new Set<string>();
  for (const level of manifest.levels) {
    if (!isPlainObject(level)) fail("invalid_manifest", "each level must be an object");
    if (typeof level.level_id !== "string" || level.level_id.length === 0) {
      fail("invalid_manifest", "level_id must be a non-empty string");
    }
    if (levelIds.has(level.level_id)) {
      fail("invalid_manifest", `duplicate level_id: ${level.level_id}`);
    }
    levelIds.add(level.level_id);
    if (typeof level.name !== "string" || level.name.length === 0) {
      fail("invalid_manifest", "level name must be a non-empty string");
    }
    if (!Array.isArray(level.puzzles) || level.puzzles.length === 0) {
      fail("invalid_manifest", `level ${level.level_id} must contain at least one puzzle`);
    }
    for (const puzzle of level.puzzles) {
      assertValidPuzzle(puzzle);
      if (puzzleIds.has(puzzle.puzzle_id)) {
        fail("invalid_manifest", `duplicate puzzle_id: ${puzzle.puzzle_id}`);
      }
      puzzleIds.add(puzzle.puzzle_id);
    }
  }
}

function assertValidCompletions(completions: CompletionSet): void {
  if (!isPlainObject(completions)) fail("invalid_completions", "completions must be an object");
  if (typeof completions.content_version !== "string") {
    fail("invalid_completions", "completions.content_version must be a string");
  }
  if (!Array.isArray(completions.puzzle_ids)) {
    fail("invalid_completions", "completions.puzzle_ids must be an array");
  }
  for (const id of completions.puzzle_ids) {
    if (typeof id !== "string" || id.length === 0) {
      fail("invalid_completions", "completion ids must be non-empty strings");
    }
  }
}

function isLevelComplete(level: GameLevel, completed: ReadonlySet<string>): boolean {
  return level.puzzles.every((puzzle) => completed.has(puzzle.puzzle_id));
}

/**
 * Completion-only unlocks from levels.md §1 and §5. The first level is
 * always open. Each successive level opens only when every predecessor
 * level is complete for this manifest version. Star totals never enter.
 * A stale version's completions are ignored.
 */
export function unlockedLevels(manifest: GameManifest, completions: CompletionSet): string[] {
  assertValidManifest(manifest);
  assertValidCompletions(completions);

  const completed =
    completions.content_version === manifest.content_version
      ? new Set(completions.puzzle_ids)
      : new Set<string>();

  const levels = manifest.levels;
  const first = levels[0];
  if (!first) fail("invalid_manifest", "manifest must contain a first level");

  const unlocked: string[] = [first.level_id];
  for (let index = 1; index < levels.length; index += 1) {
    let predecessorsComplete = true;
    for (let previous = 0; previous < index; previous += 1) {
      const level = levels[previous];
      if (!level || !isLevelComplete(level, completed)) {
        predecessorsComplete = false;
        break;
      }
    }
    const level = levels[index];
    if (!level) break;
    if (!predecessorsComplete) break;
    unlocked.push(level.level_id);
  }

  return unlocked;
}
