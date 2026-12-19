export const CONSENT_PARAGRAPHS = [
  "Taking part is voluntary. You can stop at any time.",
  "Every table in this study is hypothetical.",
  "Public reports use anonymous labels, not your invitation code.",
  "The core session takes about 28 minutes: a short pre-test, a 10-minute main practice, three follow-up stories, and a post-test.",
  "A delayed form of about 8 minutes opens 48 hours after you finish the post-test. Come back to this same link and enter the same code.",
  "If you decline, no study record is created.",
] as const;

export const RETURN_TEXT = "The delayed form opens 48 hours after you finish. Return to this same link and enter the same invitation code. Set aside about 8 minutes. The code is not put in the link.";

export const DEMO_WARNING = "Unfinished anonymous puzzles live only in this browser session. If the session expires, or storage is cleared, unfinished work is lost. Completed puzzles stay on this browser. This demo does not create a study record.";

export const JUDGE_NOTE = "Preview of the main puzzle. No account, no stars, and no saved progress. An expired session drops unfinished work.";

export const WORKED_STEPS = [
  "Read the starting table. The combined totals are locked.",
  "Read a finished table for the same locked totals.",
  "File a headline for the finished table.",
] as const;

export const EDITOR_HELP =
  "How to play: each mark is one student; a filled mark passed, an empty one failed. Click a passed student in one group, then a failed student in the other group of the SAME centre, and they swap groups. Each centre's total passes never change, only which group they sit in. Your goal: make A beat B inside every group while B still wins overall.";
