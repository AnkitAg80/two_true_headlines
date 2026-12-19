export type Page =
  | "home"
  | "consent"
  | "study"
  | "demo-intro"
  | "code"
  | "map"
  | "game-play"
  | "judge-play";

export function showsGameChrome(page: Page): boolean {
  return page === "map" || page === "game-play";
}

export function showsStars(page: Page): boolean {
  return page === "map" || page === "game-play";
}

export function showsStudyRewards(page: Page): boolean {
  void page;
  return false;
}
