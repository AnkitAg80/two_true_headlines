# Two True Headlines (Devpost write-up, DRAFT)

> Items marked **[TBD]** are filled in after deployment and the simulation runs. Never replace a [TBD] with a guess.

## The educational problem
Students can calculate every percentage correctly and still draw the wrong conclusion. Here is a typical case. A coaching centre advertises "74% of our students pass, more than Centre A's 66%." Split the students by how strong they were when they joined, and **Centre A does better for strong students and for weak students**. Centre B's higher overall number comes only from enrolling mostly strong students, who pass anyway.

This is Simpson's paradox. It shows up wherever people judge from rates: college placement figures, hospital outcomes, drug trials, exam reports, and the overall numbers AI summaries quote. The research literature documents that people rely on the aggregate rate even when the subgroup data is in front of them (Kievit et al., 2013, *Frontiers in Psychology*, reviewing Fiedler et al., 2003).

Most lessons *show* students the paradox. Students nod and forget it. A student who has only been shown it can repeat the definition but can't use it on a new table. That is exactly the gap between grades and readiness that ConstructEd is about.

## Inspiration
- Past winners whose learners *build* the argument instead of reading it: the role-play in Act2Learn, and the reframed story in Not The New York Times.
- The newsroom copy desk, where every headline must be true of the numbers.

## What it does
A 5-level game in which the learner plays the copy editor checking a headline about hypothetical data.

| Level | What the learner does |
|---|---|
| 1. Spot it | Read a table and decide whether the overall number hides something. Sometimes it doesn't. |
| 2. Build it | Starting from a table where B wins everywhere, swap passes between groups, with sizes and totals locked, until **A wins every group while B still wins overall**. |
| 3. Build it harder | The same with 3 groups and uneven sizes (5–7 swaps minimum). |
| 4. Don't split | Cases where the overall rate *is* the right answer, including a randomised trial where splitting by a variable that the treatment itself changed would mislead. |
| 5. Front page | Three new stories, no hints: write the honest headline. |

Before any feedback, the learner commits to a headline, the numbers that support it, and the claim's limitation. Stars reward thinking, never speed: a right call on the first try, solving without hints, and checking the groups before deciding. Every case is labelled **HYPOTHETICAL**.

## How we built it
- **Deterministic grading, with no AI in scoring.** The engine uses exact fractions; no floating point is involved in any decision. A puzzle is solved when *any* valid end state is reached; the main puzzle has 11. All 6 build puzzles were verified by exhaustive breadth-first search (121 to 287,091 reachable states each).
- **Answer options come from fixed templates with no numbers**, so the correct option can't be found by its length or wording. Known guessing shortcuts run as automated tests on every content change.
- TypeScript engine, Express + built-in SQLite backend, React UI. Answer keys never leave the server for test items.
- **Every part was checked twice by different AI agents**, each writing its own tests. The second checks found real bugs, for example a forged move that could corrupt shared server state, and answer-wording cues that leaked the key. All were fixed before release.

## Evaluation
We could not recruit a human pilot over the winter break. We say so plainly, and we evaluated what *can* be tested honestly:
1. **Does the scoring tell reasoning apart from shortcuts?** Scripted strategy bots played the full study flow through the real API: an expert, an "always trust the total" bot, an "always split" bot, random guessers and fitted shortcut rules. **2,536 sessions** were run against the real server.

   | Bot | Subgroup questions | Overall-is-right questions | "Don't split" (mediator) | False alarms |
   |---|---|---|---|---|
   | expert | 100% | 100% | 100% | 0% |
   | always trust the total | 25% | 100% | 100% | 0% |
   | always split | 100% | 25% | 25% | **100%** |
   | random (null) | ~34% | ~33% | ~33% | 87% |
   | longest / shortest option | ~29–37% | – | – | – |

   Each misconception bot fails exactly the item type it should, and the false-alarm measure catches over-splitting. This validates the **scoring**, not human learning.
2. **Is it usable?** Six simulated personas (for example, a student who trusts totals, a fast skimmer and an English learner) walked through the live app. **[TBD: friction points found and fixed]**
3. **Real users.** A public link was shared. **[TBD: N, reported exactly; if N < 8, usability observations only]**

**Simulations are not evidence that humans learn.** The pre-registered study design (counterbalanced, editor vs. an equal-time worked example, false-alarm rate on honest totals, 48-hour retention) is built into the app and ready for a real cohort. Retention is **untested** at submission.

## Prior art and what is new
- The paradox is classic and widely taught: Brilliant, Wolfram demonstrations, interactive applets, and MLQ.ai's explanation of when splitting misleads.
- The closest match is a Bristol/MEI worksheet in which students build a pass-rate reversal with the totals fixed.
- **What is new here** is the combination: learners **construct** the reversal hands-on through graded levels; they **commit before feedback**; a dedicated "**Don't split**" level teaches when the overall number is right, so "always split" doesn't become the new mistake; and the **evaluation built into the app** measures false alarms on honest totals as well as caught reversals.

## Challenges
- Our first answer options gave the key away: the correct one was always the longest. We replaced them with templates and turned every known shortcut into an automated test.
- With only 9 test questions, a guessing rule can always be overfitted. We gate by item type and report which measures are only reading the question's scope.
- A one-day build across several AI agents, with quota limits mid-build.

## What's next
Run the built-in study with a real class. Add teacher view. Extend to other "true but misleading" statistics (base rates, regression to the mean).

## AI disclosure
Built with AI coding agents (Claude Code, Codex, Grok, OpenCode, Antigravity, Kiro, Cline). No AI is used to grade learners.
