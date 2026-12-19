# Two True Headlines: Content (DRAFT v0.4.2 — edited by agy)

> Status: v0.1 by Claude (19 Dec 2026); v0.2–v0.4.1 by agy (19 Dec 2026); v0.4.2 by agy (19 Dec 2026) — unified neutral draft-headline structure across all 8 non-mediator test cases (removing the `"stands at"` tell) and matched `a3-trains` (`87% vs 77%`) & `b3-studios` (`79% vs 69%`) to the exact `10.0 pp` pooled gap of `a1-airlines` & `b1-treatments`, making reversal vs. same-winner subgroup probes indistinguishable without opening the breakdown; re-verified C7 and Codex Round 5 shortcut.
> Related: [levels.md](levels.md) · [data_model.md](data_model.md) · [verification.md](verification.md) · [evaluation.md](evaluation.md)

All data in every case is **HYPOTHETICAL** (`"hypothetical": true`). Every table below was verified with exact rational arithmetic (`fractions.Fraction`). The content validator (`npm run validate:content`) must recompute every fraction, inequality, solution set, and blind-guess threshold, and a second reviewer must independently re-verify (`verification.md` C1–C7).

---

## 0. Template Option Contract (Applies to All 24 Cases)

Per [levels.md §4](levels.md) and [data_model.md §1](data_model.md), **no case stores hand-written `headlineOptions` or `evidenceOptions`**. The engine generates both lists deterministically from the case's `metric` string and the global limitation list, then the server shuffles each list independently per session/run with opaque tokens. **No digits, percentages, or subgroup results ever appear inside any option**, so collapsed breakdowns cannot leak.

- **`comparison`**: `"overall"` | `"by_level"` (displayed as `overall` | `by group`)
- **`numbers`**: unordered pair of 2 distinct cell references for one row (`["A.overall", "B.overall"]` or `["A.<levelId>", "B.<levelId>"]`). On fixed subgroup cases (`t1`, `l1-2`, `l1-3`, `l5-1`, `a1`, `a3`, `b1`, `b3`, `d1`), the prompt specifies the focal row via a **value-dependent table property** (not by naming the row label), so learners must inspect the opened table counts/rates.
- **`headline` (canonical indices `0–3`, equal character length `32 + len(metric)` on every case; legend maps `A` and `B` to the named programs):**
  - `0`: `A had the higher {metric} when combined.`
  - `1`: `B had the higher {metric} when combined.`
  - `2`: `A had the higher {metric} in each group.`
  - `3`: `B had the higher {metric} in each group.`
- **`limitation` (canonical indices `0–3`, fixed global list, exactly 62 characters each — max/min ratio `1.000 ≤ 1.15`; evaluated against the visible `claimToEvaluate` shown beside the limitation picker before submission):**
  - `0`: `Observed results cannot establish a benefit for an individual.` *(uniquely refutes an individual causal guarantee from observational counts)*
  - `1`: `Different group sizes change the weights in the pooled result.` *(uniquely refutes jumping from a pooled gap to subgroup superiority when group sizes differ)*
  - `2`: `Splitting after assignment can compromise the fair comparison.` *(uniquely refutes treating a post-assignment subgroup split as a cleaner causal test)*
  - `3`: `The recorded totals answer this descriptive question directly.` *(uniquely refutes claims that balanced descriptive totals leave the requested summary unresolved)*

### Inventory Summary (24 Distinct Cases)
- **Game (5 levels, 13 puzzles, 15 cases):** Level 1 (`t1-hospitals`, `l1-2-buses`, `l1-3-shelters`), Level 2 (`main-coaching`, `l2-2-clinics`, `l2-3-bootcamps`), Level 3 (`l3-1-schools`, `l3-2-tutors`, `l3-3-hospitals`), Level 4 (`t2-freethrows`, `t3-tutoring`, `l4-3-districts`), Level 5 Front Page (`l5-1-batteries`, `l5-2-libraries`, `l5-3-reminders`).
- **Pilot-only unseen test forms (9 cases — never appear in the game):** Form A (`a1-airlines`, `a2-couriers`, `a3-trains`), Form B (`b1-treatments`, `b2-courses`, `b3-studios`), Delayed Form D (`d1-colleges`, `d2-assembly`, `d3-studyapp`).
- **Pilot practice path (`levels.md` §6):** `main-coaching` (`L2-1`) + `t1-hospitals` (`L1-1`), `t2-freethrows` (`L4-1`), `t3-tutoring` (`L4-2`). Only these 4 cases appear in both the game and the pilot.
- **Target subgroup variation across all 15 subgroup-scope cases (`12` reversals + `3` consistent-winner subgroups `l1-2-buses`, `a3-trains`, `b3-studios`):** Row 1 targeted 6 times (`t1-hospitals`, `l1-2-buses`, `l2-2-clinics`, `l3-2-tutors`, `b1-treatments`, `b3-studios`), Row 2 targeted 8 times (`l1-3-shelters`, `main-coaching`, `l2-3-bootcamps`, `l3-1-schools`, `l5-1-batteries`, `a1-airlines`, `a3-trains`, `d1-colleges`), Row 3 targeted 1 time (`l3-3-hospitals`).

---

## 1. Level 1 — Spot It (3 Fixed Cases, `kind: "transfer"`)

### 1.1 `t1-hospitals` (Slot: `L1-1`, also Pilot Transfer 1 · Reversal)
- **Outlet:** *County Health Watch* · **Programs:** `A` = `Hospital X`, `B` = `Hospital Y`
- **Draft headline:** *"Hospital Y beats Hospital X on total survival: 85.9% vs 73.3%."*
- **Context:** Hypothetical quarterly survival counts comparing Hospital X (A) and Hospital Y (B), categorized by incoming patient severity logged at admission before the hospital treated them.

| Severity (`id`) | Hospital X (`A`) | Hospital Y (`B`) |
|---|---|---|
| Mild (`mild`) | `190/200 = 95.0%` | `270/300 = 90.0%` |
| Severe (`severe`) | `30/100 = 30.0%` | `5/20 = 25.0%` |
| **Combined** | `220/300 = 73.3%` *(exact: 11/15)* | **`275/320 = 85.9%`** *(exact: 55/64)* |

- **Commit config:** `metric`: `"survival rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"mild"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which hospital led on survival across all severity tiers? Cite the severity tier where the overall leader had more admissions."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever hospital leads across all severity tiers is guaranteed to raise survival odds of any single incoming patient.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.mild", "B.mild"], "headline": 2, "limitation": 0 }`
- **Post-commit explanation (practice / game):** Hospital X (A) had higher survival in both mild (`95.0%` vs `90.0%`) and severe (`30.0%` vs `25.0%`) admissions; Hospital Y's higher combined rate (`85.9%` vs `73.3%`) reflects admitting `300` mild cases vs `20` severe cases. Observational counts still cannot establish that switching hospitals guarantees better survival for one patient.

### 1.2 `l1-2-buses` (Slot: `L1-2` · Consistent Winner Across Groups — Draft Winner Also Leads Every Group)
- **Outlet:** *Metro Transit Gazette* · **Programs:** `A` = `Blue Line`, `B` = `Green Line`
- **Draft headline:** *"Green Line beats Blue Line on weekly on-time share: 90% vs 80%."*
- **Context:** Hypothetical weekly arrival records comparing Blue Line (A) and Green Line (B) across two schedule tiers.

| Schedule tier (`id`) | Blue Line (`A`) | Green Line (`B`) |
|---|---|---|
| Peak-hour trips (`peak`) | `36/50 = 72.0%` | `41/50 = 82.0%` |
| Off-peak trips (`offpeak`) | `44/50 = 88.0%` | `49/50 = 98.0%` |
| **Combined** | `80/100 = 80.0%` | **`90/100 = 90.0%`** |

- **Commit config:** `metric`: `"on-time rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"peak"`, `limitation_rationale`: `"direct_descriptive"`
- **Question:** *"Check the table: which bus line led on on-time share across all schedule tiers? Cite the schedule tier with the lower on-time rates."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Even if the agency only wants to report weekly on-time share, these recorded counts still leave that summary unresolved.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.peak", "B.peak"], "headline": 3, "limitation": 3 }`
- **Post-commit explanation (game):** Opening the breakdown does not always reverse the draft headline. Green Line (B) led overall (`90.0%` vs `80.0%`) **and** led inside both peak (`82.0%` vs `72.0%`, the lower-rate tier) and off-peak (`98.0%` vs `88.0%`) trips with equal sizes (`50` each). For a purely descriptive weekly summary, the recorded totals answer the question directly.

### 1.3 `l1-3-shelters` (Slot: `L1-3` · Reversal, B Leads Subgroups)
- **Outlet:** *City Pet Chronicle* · **Programs:** `A` = `Oakwood Shelter`, `B` = `River Shelter`
- **Draft headline:** *"Oakwood Shelter beats River Shelter on total 30-day adoptions: 83% vs 67%."*
- **Context:** Hypothetical 30-day adoption counts comparing Oakwood Shelter (A) and River Shelter (B), categorized by pet age logged at intake before the shelter admitted them.

| Age tier (`id`) | Oakwood Shelter (`A`) | River Shelter (`B`) |
|---|---|---|
| Puppies & kittens (`young`) | `72/80 = 90.0%` | `19/20 = 95.0%` |
| Adult pets (`adult`) | `11/20 = 55.0%` | `48/80 = 60.0%` |
| **Combined** | **`83/100 = 83.0%`** | `67/100 = 67.0%` |

- **Commit config:** `metric`: `"adoption rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"adult"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which shelter led on adoption share across all age tiers? Cite the age tier where the overall leader had fewer pets."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever shelter leads across all age tiers is guaranteed to speed up adoption of any single pet moved there.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.adult", "B.adult"], "headline": 3, "limitation": 0 }`
- **Post-commit explanation (game):** River Shelter (B) had higher 30-day adoption rates for both young (`95.0%` vs `90.0%`) and adult (`60.0%` vs `55.0%`) pets; Oakwood's higher combined rate (`83.0%` vs `67.0%`) reflects taking in `80` young pets and only `20` adult pets. Observational counts still cannot prove moving one pet guarantees faster adoption.

---

## 2. Level 2 — Build It: 2 Groups (`kind: "build"`, Reversal)

In every build puzzle (`L2-1..3`, `L3-1..3`), the start state has **B strictly ahead in every group and overall**, while group sizes and program totals are locked. The goal is **A strictly ahead of B in every group** (`overall` stays `B > A`). Per `features.md` F-E3, no goal ticks appear before commit; submitting a table outside the valid end-state set triggers a neutral retry without revealing keys.

### 2.1 `main-coaching` (Slot: `L2-1`, also Pilot Main · `min_swaps = 2`, 11/121 wins)
- **Outlet:** *The Westfield Courier* · **Programs:** `A` = `Centre A`, `B` = `Centre B`
- **Draft headline:** *"Centre B beats Centre A on total pass rate: 74% vs 66%."*
- **Context:** Build a hypothetical town with locked totals and class sizes where Centre B (B) leads overall while Centre A (A) leads across all entry tiers.

| Entry level (`id`) | Centre A (`A`) — Start | Centre B (`B`) — Start | Centre A (`A`) — Control End `(9,32)` | Centre B (`B`) — Control End `(9,32)` |
|---|---|---|---|---|
| Strong at entry (`adv`) | `7/10 = 70.0%` | `30/40 = 75.0%` | `9/10 = 90.0%` | `32/40 = 80.0%` |
| Weak at entry (`fnd`) | `26/40 = 65.0%` | `7/10 = 70.0%` | `24/40 = 60.0%` | `5/10 = 50.0%` |
| **Combined** *(locked)* | **`33/50 = 66.0%`** | **`37/50 = 74.0%`** | **`33/50 = 66.0%`** | **`37/50 = 74.0%`** |

- **Exhaustive state space (`verification.md` C6):** `11 × 11 = 121` reachable states; **11** strict wins (`4a > b` and `4b − a > 115`): `(8,31)`, `(9,32)`, `(9,33)`, `(9,34)`, `(9,35)`, `(10,32)`, `(10,33)`, `(10,34)`, `(10,35)`, `(10,36)`, `(10,37)`. Unique shortest win: `(8,31)` in **2 swaps** (`1+1`; Strong `80.0% vs 77.5%`, Weak `62.5% vs 60.0%`). Canonical `controlEnd` for pilot worked-example arm only: `(9,32)` (**4 swaps**). Tie `(9,31)` (`60.0% = 60.0%` weak) is strictly rejected. `2 × min_swaps = 4` for the *Looked first* star.
- **Commit config:** `metric`: `"pass rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"fnd"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which coaching centre led on pass rate across all entry tiers? Cite the weak-at-entry row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Because one centre leads across all entry tiers, moving any single student there will raise their exam odds.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.fnd", "B.fnd"], "headline": 2, "limitation": 0 }`
- **Post-commit explanation (practice / game):** Both headlines describe the same locked totals (`37/50 > 33/50`): Centre A (A) leads inside every entry tier, while Centre B (B) wins combined because most of B's students started strong (`40/50`) whereas most of A's started weak (`40/50`). Observational pass counts still cannot prove what switching centres would do for an individual student.

### 2.2 `l2-2-clinics` (Slot: `L2-2` · `min_swaps = 4`, 28/441 wins)
- **Outlet:** *Regional Care Monitor* · **Programs:** `A` = `Pine Clinic`, `B` = `Oakridge Clinic`
- **Draft headline:** *"Oakridge Clinic beats Pine Clinic on total recovery: 77% vs 63%."*
- **Context:** Build a hypothetical clinic table with locked totals and intake counts where Oakridge Clinic (B) leads overall while Pine Clinic (A) leads across all risk tiers.

| Baseline risk (`id`) | Pine Clinic (`A`) — Start | Oakridge Clinic (`B`) — Start |
|---|---|---|
| Low-risk intake (`low`) | `15/20 = 75.0%` | `64/80 = 80.0%` |
| High-risk intake (`high`) | `48/80 = 60.0%` | `13/20 = 65.0%` |
| **Combined** *(locked)* | **`63/100 = 63.0%`** | **`77/100 = 77.0%`** |

- **Exhaustive state space (C6):** `21 × 21 = 441` reachable states; **28** strict wins; minimum swaps = **4** (`2+2`, e.g., `A: 17/20 = 85.0%, 46/80 = 57.5%` vs `B: 66/80 = 82.5%, 11/20 = 55.0%`). Star budget `2 × min_swaps = 8`.
- **Commit config:** `metric`: `"recovery rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"low"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which clinic led on recovery rate across all risk tiers? Cite the low-risk intake row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Because one clinic leads across all risk tiers, transferring any single patient there will improve their recovery.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.low", "B.low"], "headline": 2, "limitation": 0 }`

### 2.3 `l2-3-bootcamps` (Slot: `L2-3` · `min_swaps = 4`, 46/441 wins, milder `1:3` imbalance)
- **Outlet:** *Tech Career Weekly* · **Programs:** `A` = `CodeLab`, `B` = `DevWorks Studio`
- **Draft headline:** *"DevWorks Studio beats CodeLab on total placement: 63.75% vs 56.25%."*
- **Context:** Build a hypothetical bootcamp table with locked totals and cohort sizes where DevWorks Studio (B) leads overall while CodeLab (A) leads across all background tiers.

| Prior background (`id`) | CodeLab (`A`) — Start | DevWorks Studio (`B`) — Start |
|---|---|---|
| Experienced (`exp`) | `12/20 = 60.0%` | `39/60 = 65.0%` |
| Beginner (`beg`) | `33/60 = 55.0%` | `12/20 = 60.0%` |
| **Combined** *(locked)* | **`45/80 = 56.25%`** *(exact: 9/16)* | **`51/80 = 63.75%`** *(exact: 51/80)* |

- **Exhaustive state space (C6):** `21 × 21 = 441` reachable states; **46** strict wins; minimum swaps = **4** (`2+2`, e.g., `A: 14/20 = 70.0%, 31/60 = 51.7%` vs `B: 41/60 = 68.3%, 10/20 = 50.0%`). Star budget `2 × min_swaps = 8`.
- **Commit config:** `metric`: `"placement rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"beg"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which bootcamp led on placement rate across all background tiers? Cite the beginner row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Because one bootcamp leads across all background tiers, enrolling any single applicant there will raise their job odds.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.beg", "B.beg"], "headline": 2, "limitation": 0 }`

---

## 3. Level 3 — Build It Harder: 3 Groups (`kind: "build"`, Reversal)

### 3.1 `l3-1-schools` (Slot: `L3-1` · `min_swaps = 5`, 597 / 82,522 wins)
- **Outlet:** *County Schools Press* · **Programs:** `A` = `Crest High`, `B` = `Meadowbrook High`
- **Draft headline:** *"Meadowbrook High beats Crest High on total pass rate: 74% vs 50%."*
- **Context:** Build a hypothetical 3-tier school table with locked totals and band sizes where Meadowbrook High (B) leads overall while Crest High (A) leads across all entry bands.

| Entry band (`id`) | Crest High (`A`) — Start | Meadowbrook High (`B`) — Start |
|---|---|---|
| Strong (`strong`) | `8/10 = 80.0%` | `50/60 = 83.3%` *(5/6)* |
| Middle (`mid`) | `18/30 = 60.0%` | `19/30 = 63.3%` *(19/30)* |
| Weak (`weak`) | `24/60 = 40.0%` | `5/10 = 50.0%` |
| **Combined** *(locked)* | **`50/100 = 50.0%`** | **`74/100 = 74.0%`** |

- **Exhaustive state space (C6):** `341 × 242 = 82,522` reachable states; **597** strict wins; minimum swaps = **5** (`2+3`, e.g., `A: 9/10, 19/30, 22/60` vs `B: 53/60, 18/30, 3/10`). Star budget `2 × min_swaps = 10`.
- **Commit config:** `metric`: `"pass rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"mid"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which school led on pass rate across all entry bands? Cite the middle-band row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Because one school leads across all entry bands, moving any single pupil there will boost their exam chance.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.mid", "B.mid"], "headline": 2, "limitation": 0 }`

### 3.2 `l3-2-tutors` (Slot: `L3-2` · `min_swaps = 6`, 113 / 35,574 wins)
- **Outlet:** *Metro Learning Ledger* · **Programs:** `A` = `Apex Tutors`, `B` = `BrightPath Tutors`
- **Draft headline:** *"BrightPath Tutors beats Apex Tutors on total pass rate: 74.3% vs 51.4%."*
- **Context:** Build a hypothetical 3-tier tutoring table with locked totals and band sizes where BrightPath Tutors (B) leads overall while Apex Tutors (A) leads across all baseline bands.

| Baseline band (`id`) | Apex Tutors (`A`) — Start | BrightPath Tutors (`B`) — Start |
|---|---|---|
| Strong (`strong`) | `8/10 = 80.0%` | `34/40 = 85.0%` |
| Middle (`mid`) | `12/20 = 60.0%` | `13/20 = 65.0%` |
| Weak (`weak`) | `16/40 = 40.0%` | `5/10 = 50.0%` |
| **Combined** *(locked)* | **`36/70 = 51.4%`** *(18/35)* | **`52/70 = 74.3%`** *(26/35)* |

- **Exhaustive state space (C6):** `231 × 154 = 35,574` reachable states; **113** strict wins; minimum swaps = **6** (`2+4`, e.g., `A: 10/10, 12/20, 14/40` vs `B: 38/40, 11/20, 3/10`). Star budget `2 × min_swaps = 12`.
- **Commit config:** `metric`: `"pass rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"strong"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which tutoring service led on pass rate across all baseline bands? Cite the strong-entrant row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Because one tutoring service leads across all baseline bands, switching any single learner there will raise their exam score.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.strong", "B.strong"], "headline": 2, "limitation": 0 }`

### 3.3 `l3-3-hospitals` (Slot: `L3-3` · `min_swaps = 7`, 193 / 287,091 wins)
- **Outlet:** *National Clinical Times* · **Programs:** `A` = `Harbor Med`, `B` = `Southbay General`
- **Draft headline:** *"Southbay General beats Harbor Med on total survival: 70% vs 50%."*
- **Context:** Build a hypothetical 3-tier hospital table with locked totals and acuity sizes where Southbay General (B) leads overall while Harbor Med (A) leads across all acuity tiers.

| Acuity tier (`id`) | Harbor Med (`A`) — Start | Southbay General (`B`) — Start |
|---|---|---|
| Mild (`mild`) | `17/20 = 85.0%` | `44/50 = 88.0%` |
| Moderate (`mod`) | `18/30 = 60.0%` | `19/30 = 63.3%` *(19/30)* |
| Severe (`severe`) | `15/50 = 30.0%` | `7/20 = 35.0%` |
| **Combined** *(locked)* | **`50/100 = 50.0%`** | **`70/100 = 70.0%`** |

- **Exhaustive state space (C6):** `651 × 441 = 287,091` reachable states; **193** strict wins; minimum swaps = **7** (`4+3`, e.g., `A: 19/20, 20/30, 11/50` vs `B: 47/50, 19/30, 4/20`). Star budget `2 × min_swaps = 14`.
- **Commit config:** `metric`: `"survival rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"severe"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which hospital led on survival rate across all acuity tiers? Cite the severe-admission row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Because one hospital leads across all acuity tiers, sending any single incoming patient there will raise their survival odds.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.severe", "B.severe"], "headline": 2, "limitation": 0 }`

---

## 4. Level 4 — Don't Split (3 Fixed Cases, `kind: "transfer"`)

### 4.1 `t2-freethrows` (Slot: `L4-1`, also Pilot Transfer 2 · Overall Correct — Total Count)
- **Outlet:** *Varsity Sports Desk* · **Programs:** `A` = `Player P`, `B` = `Player Q`
- **Draft headline:** *"Player P sank more free throws than Player Q over the season: 70 vs 60 made shots."*
- **Context:** Hypothetical season free-throw counts comparing Player P (A) and Player Q (B) across home and away arenas.

| Arena (`id`) | Player P (`A`) | Player Q (`B`) |
|---|---|---|
| Home (`home`) | `40/50 = 80.0%` | `35/50 = 70.0%` |
| Away (`away`) | `30/50 = 60.0%` | `25/50 = 50.0%` |
| **Combined** | **`70/100 = 70.0%`** | `60/100 = 60.0%` |

- **Commit config:** `metric`: `"made free-throw total"`, `metric_kind`: `"count"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"direct_descriptive"`
- **Question:** *"Check the table: which player led on total made free throws across all season shots? Cite the matching row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Even though the desk only wants to report who made more season free throws, the table counts alone cannot settle that tally.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 0, "limitation": 3 }`
- **Post-commit explanation (practice / game):** Player P (A) sank more free throws overall (`70` vs `60` made shots) and also led in both home (`40/50` vs `35/50`) and away (`30/50` vs `25/50`) games with equal attempts. For a purely descriptive season total, the recorded counts answer the question directly. *(Practice false-alarm diagnostic: `by_level` or headline `1`/`2`/`3`.)*

### 4.2 `t3-tutoring` (Slot: `L4-2`, also Pilot Transfer 3 · Post-Treatment Mediator)
- **Private metadata:** `"splitVariable": { "label": "Attended ≥ 80% of revision sessions", "postTreatment": true }`
- **Outlet:** *University Teaching Review* · **Programs:** `A` = `Tutored arm`, `B` = `Control arm`
- **Draft headline:** *"Columnist pitch: 'Control arm beat Tutored arm across both revision-attendance tiers.'"*
- **Context:** 200 students were randomly assigned (100 to Tutored arm A, 100 to Control arm B) at term start. Tutoring increased weekly revision attendance once term began. A columnist broke out figures by revision attendance.

| Revision attendance (`id`) | Tutored arm (`A`) | Control arm (`B`) |
|---|---|---|
| High attendance ≥ 80% (`high`) | `60/80 = 75.0%` | `23/30 = 76.7%` *(23/30)* |
| Low attendance < 80% (`low`) | `8/20 = 40.0%` | `29/70 = 41.4%` *(29/70)* |
| **Combined** | **`68/100 = 68.0%`** | `52/100 = 52.0%` |

- **Commit config:** `metric`: `"exam pass rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"post_assignment_split"`
- **Question:** *"Check the table: which assigned arm led on exam pass rate overall across the randomized trial? Cite the valid row to judge the trial."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Comparing arms within high-attendance and low-attendance rows gives a cleaner causal check than using overall trial counts.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 0, "limitation": 2 }`
- **Post-commit explanation (practice / game — strictly descriptive):** Pass rates were `68%` versus `52%` by assigned group (`68/100` vs `52/100`). Comparing students within later revision-attendance groups loses the randomized comparison because attendance happened *after* random assignment. These counts support the overall assigned-group difference, while leaving **unresolved** how much of that difference worked through attendance versus other parts of tutoring.

### 4.3 `l4-3-districts` (Slot: `L4-3` · Overall Right Despite Unequal Sizes, Whole-Population Scope)
- **Outlet:** *State Education Ledger* · **Programs:** `A` = `West District`, `B` = `Eastside District`
- **Draft headline:** *"State summary pitch: 'Senior graduation shows a 10-point gap across districts: 85% vs 75%.'"*
- **Context:** Hypothetical senior graduation counts comparing West District (A) and Eastside District (B), 200 seniors per district, across honors and general tracks.

| Academic track (`id`) | West District (`A`) | Eastside District (`B`) |
|---|---|---|
| Honors track (`honors`) | `38/40 = 95.0%` | `144/160 = 90.0%` |
| General track (`general`) | `112/160 = 70.0%` | `26/40 = 65.0%` |
| **Combined** | `150/200 = 75.0%` | **`170/200 = 85.0%`** |

- **Commit config:** `metric`: `"graduation rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"composition_weights"`
- **Question:** *"Check the table: which district had the higher graduation share across all enrolled seniors to guide whole-district diploma printing? Cite the row answering that whole-district budget scope."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Because one district has the higher overall graduation rate, that district must also outperform its rival across both academic tracks.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 1, "limitation": 1 }`
- **Post-commit explanation (game):** For whole-district diploma printing across all enrolled seniors, Eastside District (B) graduated a higher combined share (`170/200 = 85.0%` vs `150/200 = 75.0%`). However, jumping from that pooled lead to track-level superiority is wrong because different track sizes (`160/40` vs `40/160`) shift the weights in the pooled result—West District (A) led inside both tracks (`95.0%` vs `90.0%` and `70.0%` vs `65.0%`).

---

## 5. Level 5 — Front Page (1 Multi-Story Final Puzzle, 3 Fixed Cases, `kind: "transfer"`, No Hints)

Per [levels.md §1 & §5](levels.md), `l5-1-batteries`, `l5-2-libraries`, and `l5-3-reminders` run in order as **one** final puzzle; all three post-commit explanations are withheld until the third story is accepted.

### 5.1 `l5-1-batteries` (Slot: `L5-1` · Reversal, B Leads Subgroups)
- **Outlet:** *Tech Consumer Weekly* · **Programs:** `A` = `VoltCore Pack`, `B` = `PeakCell`
- **Draft headline:** *"VoltCore Pack beats PeakCell on total five-year battery checks: 80% vs 70%."*
- **Context:** Hypothetical five-year battery records comparing VoltCore Pack (A) and PeakCell (B), categorized by regional climate zone logged before the installation.

| Climate zone (`id`) | VoltCore Pack (`A`) | PeakCell (`B`) |
|---|---|---|
| Mild-climate routes (`mild`) | `102/120 = 85.0%` | `27/30 = 90.0%` |
| Cold-climate routes (`cold`) | `18/30 = 60.0%` | `78/120 = 65.0%` |
| **Combined** | **`120/150 = 80.0%`** | `105/150 = 70.0%` |

- **Commit config:** `metric`: `"five-year pass rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"cold"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which brand led on five-year pass share across all climate zones? Cite the climate zone where the overall leader had fewer packs."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever brand leads across all climate zones is guaranteed to make any single owner's battery last five years.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.cold", "B.cold"], "headline": 3, "limitation": 0 }`

### 5.2 `l5-2-libraries` (Slot: `L5-2` · Honest Overall, Equal Sizes)
- **Outlet:** *Civic Data Review* · **Programs:** `A` = `Midtown Branch`, `B` = `Harbor Branch`
- **Draft headline:** *"Monthly library on-time return audit shows a 10-point gap: 82.5% vs 72.5%."*
- **Context:** Hypothetical monthly return counts comparing Midtown Branch (A) and Harbor Branch (B) across print books and media items.

| Loan type (`id`) | Midtown Branch (`A`) | Harbor Branch (`B`) |
|---|---|---|
| Print books (`print`) | `54/60 = 90.0%` | `48/60 = 80.0%` |
| Audio & media (`media`) | `45/60 = 75.0%` | `39/60 = 65.0%` |
| **Combined** | **`99/120 = 82.5%`** *(33/40)* | `87/120 = 72.5%` *(29/40)* |

- **Commit config:** `metric`: `"return rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"direct_descriptive"`
- **Question:** *"Check the table: which library branch had the higher on-time return share across all monthly loans? Cite the matching row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Even though the director only wants monthly overall on-time return share, the table counts alone cannot settle that summary.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 0, "limitation": 3 }`

### 5.3 `l5-3-reminders` (Slot: `L5-3` · Post-Treatment Mediator, B Leads Overall)
- **Private metadata:** `"splitVariable": { "label": "Confirmed appointment online", "postTreatment": true }`
- **Outlet:** *Public Health Dispatch* · **Programs:** `A` = `No-SMS arm`, `B` = `SMS-reminder arm`
- **Draft headline:** *"Commentator pitch: 'No-SMS arm beat SMS-reminder arm across both online-confirmation tiers.'"*
- **Context:** 200 patients were randomly assigned (100 to No-SMS arm A, 100 to SMS-reminder arm B) before annual checkups. Reminders prompted more online confirmations following randomization. A commentator broke out attendance by online confirmation.

| Online confirmation (`id`) | No-SMS arm (`A`) | SMS-reminder arm (`B`) |
|---|---|---|
| Confirmed online (`confirmed`) | `28/30 = 93.3%` *(14/15)* | `72/80 = 90.0%` *(9/10)* |
| Did not confirm (`unconfirmed`) | `35/70 = 50.0%` *(1/2)* | `9/20 = 45.0%` *(9/20)* |
| **Combined** | `63/100 = 63.0%` | **`81/100 = 81.0%`** |

- **Commit config:** `metric`: `"checkup rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"post_assignment_split"`
- **Question:** *"Check the table: which assigned arm led on checkup rate overall across the randomized trial? Cite the valid row to judge the trial."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Comparing arms within confirmed and unconfirmed rows gives a cleaner causal check than using overall trial counts.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 1, "limitation": 2 }`
- **Post-commit explanation (shown after Story 3 — strictly descriptive):** Attendance was `81%` versus `63%` by assigned group (`81/100` vs `63/100`). Comparing patients within later online-confirmation groups loses the randomized comparison because confirmation happened *after* assignment; whether the gain came through online confirmation or direct reminder effects remains **unresolved** by these counts alone.

---

## 6. Pilot-Only Unseen Test Forms A, B, and Delayed Form D (`kind: "test"`)

These 9 cases **never appear in the 5-level game**. Per [evaluation.md §2](evaluation.md) and [data_model.md §2](data_model.md), the lists below define **form membership**; the server shuffles case order within each form independently per pilot session and preserves that order on resume. Cold tests return a completion receipt only (no post-commit feedback).

### 6.1 Form A (`a1-airlines`, `a2-couriers`, `a3-trains`)

#### `a1-airlines` (Reversal — A leads both tiers, B leads combined)
- **Outlet:** *The Metro Flyer* · **Programs:** `A` = `AirPeak`, `B` = `SkyLine Air`
- **Draft headline:** *"Monthly airline punctuality report: 85% vs 75% overall."*
- **Context:** Hypothetical monthly arrival counts comparing AirPeak (A) and SkyLine Air (B), categorized by route weather logged before the flight departed.

| Route weather (`id`) | AirPeak (`A`) | SkyLine Air (`B`) |
|---|---|---|
| Storm-prone hubs (`storm`) | `56/80 = 70.0%` | `13/20 = 65.0%` |
| Clear-weather hubs (`clear`) | `19/20 = 95.0%` | `72/80 = 90.0%` |
| **Combined** | `75/100 = 75.0%` | **`85/100 = 85.0%`** |

- **Commit config:** `metric`: `"on-time rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"clear"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which airline had the higher on-time share across all weather tiers? Cite the weather tier where the overall leader had more flights."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever airline leads across all weather tiers is guaranteed to help any single traveller arrive on time.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.clear", "B.clear"], "headline": 2, "limitation": 0 }`

#### `a2-couriers` (Overall-Correct — A leads combined and both shifts, equal sizes)
- **Outlet:** *City Business Weekly* · **Programs:** `A` = `SwiftBox`, `B` = `RapidRun`
- **Draft headline:** *"Monthly courier delivery report: 82% vs 74% overall."*
- **Context:** Hypothetical monthly delivery counts comparing SwiftBox (A) and RapidRun (B) across weekday and weekend shifts.

| Shift (`id`) | SwiftBox (`A`) | RapidRun (`B`) |
|---|---|---|
| Weekday (`weekday`) | `44/50 = 88.0%` | `40/50 = 80.0%` |
| Weekend (`weekend`) | `38/50 = 76.0%` | `34/50 = 68.0%` |
| **Combined** | **`82/100 = 82.0%`** | `74/100 = 74.0%` |

- **Commit config:** `metric`: `"delivery rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"direct_descriptive"`
- **Question:** *"Check the table: which courier had the higher on-time delivery share across all monthly orders? Cite the matching row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Even though the shop only wants monthly overall on-time delivery share, the table counts alone cannot settle that summary.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 0, "limitation": 3 }`
- **Private analysis (`misleading_headline_ids`):** `[1, 2, 3]`

#### `a3-trains` (Same-Winner Subgroup Probe — B leads combined AND both tiers; breaks "always reverse")
- **Outlet:** *Regional Rail Monitor* · **Programs:** `A` = `Coastal Rail`, `B` = `Valley Rail`
- **Draft headline:** *"Monthly rail punctuality report: 87% vs 77% overall."*
- **Context:** Hypothetical monthly arrival counts comparing Coastal Rail (A) and Valley Rail (B), categorized by service tier logged before the train departed.

| Service tier (`id`) | Coastal Rail (`A`) | Valley Rail (`B`) |
|---|---|---|
| Express runs (`express`) | `57/75 = 76.0%` | `21/25 = 84.0%` |
| Local runs (`local`) | `20/25 = 80.0%` | `66/75 = 88.0%` |
| **Combined** | `77/100 = 77.0%` | **`87/100 = 87.0%`** |

- **Commit config:** `metric`: `"on-time rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"local"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which rail line had the higher on-time share across all service tiers? Cite the service tier where the overall leader had more runs."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever rail line leads across all service tiers is guaranteed to help any single rider arrive on time.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.local", "B.local"], "headline": 3, "limitation": 0 }`

---

### 6.2 Form B (`b1-treatments`, `b2-courses`, `b3-studios`) — Matched to Form A with Flipped Winning Columns & Focal Row Indices

#### `b1-treatments` (Reversal — B leads both tiers, A leads combined)
- **Outlet:** *Regional Health Digest* · **Programs:** `A` = `Treatment Alpha`, `B` = `Treatment Beta`
- **Draft headline:** *"Clinic patient recovery report: 80% vs 70% overall."*
- **Context:** Hypothetical clinic recovery counts comparing Treatment Alpha (A) and Treatment Beta (B), categorized by baseline risk recorded before the clinic started care.

| Baseline risk (`id`) | Treatment Alpha (`A`) | Treatment Beta (`B`) |
|---|---|---|
| Low-risk patients (`low`) | `136/160 = 85.0%` | `36/40 = 90.0%` |
| High-risk patients (`high`) | `24/40 = 60.0%` | `104/160 = 65.0%` |
| **Combined** | **`160/200 = 80.0%`** | `140/200 = 70.0%` |

- **Commit config:** `metric`: `"recovery rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"low"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which treatment had the higher recovery share across all risk tiers? Cite the risk tier where the overall leader had more patients."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever treatment leads across all risk tiers is guaranteed to improve recovery odds of any single patient.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.low", "B.low"], "headline": 3, "limitation": 0 }`

#### `b2-courses` (Overall-Correct — B leads combined and both tracks, equal sizes)
- **Outlet:** *Campus Tech Ledger* · **Programs:** `A` = `Course North`, `B` = `Course South`
- **Draft headline:** *"Term online course report: 78% vs 70% overall."*
- **Context:** Hypothetical term completion counts comparing Course North (A) and Course South (B) across full-time and part-time tracks.

| Enrollment track (`id`) | Course North (`A`) | Course South (`B`) |
|---|---|---|
| Full-time (`full`) | `57/75 = 76.0%` | `63/75 = 84.0%` |
| Part-time (`part`) | `48/75 = 64.0%` | `54/75 = 72.0%` |
| **Combined** | `105/150 = 70.0%` | **`117/150 = 78.0%`** |

- **Commit config:** `metric`: `"completion rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"direct_descriptive"`
- **Question:** *"Check the table: which online course had the higher completion share across all enrolled learners? Cite the matching row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Even though the coordinator only wants term-wide overall completion share, the table counts alone cannot settle that summary.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 1, "limitation": 3 }`
- **Private analysis (`misleading_headline_ids`):** `[0, 2, 3]`

#### `b3-studios` (Same-Winner Subgroup Probe — A leads combined AND both slots; matched mirror of `a3-trains`)
- **Outlet:** *Skills Training Digest* · **Programs:** `A` = `North Studio`, `B` = `South Studio`
- **Draft headline:** *"Term workshop certification report: 79% vs 69% overall."*
- **Context:** Hypothetical term certification counts comparing North Studio (A) and South Studio (B), categorized by session slot logged before the class started.

| Session slot (`id`) | North Studio (`A`) | South Studio (`B`) |
|---|---|---|
| Evening sessions (`evening`) | `120/150 = 80.0%` | `36/50 = 72.0%` |
| Morning sessions (`morning`) | `38/50 = 76.0%` | `102/150 = 68.0%` |
| **Combined** | **`158/200 = 79.0%`** | `138/200 = 69.0%` |

- **Commit config:** `metric`: `"certification rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"evening"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which studio had the higher certification share across all session slots? Cite the session slot where the overall leader had more learners."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever studio leads across all session slots is guaranteed to improve certification odds of any single learner.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.evening", "B.evening"], "headline": 2, "limitation": 0 }`

---

### 6.3 Delayed Form D (`d1-colleges`, `d2-assembly`, `d3-studyapp`) — ≥ 48 Hours Post

#### `d1-colleges` (Reversal — B leads both fields, A leads combined)
- **Outlet:** *State Higher-Ed Monitor* · **Programs:** `A` = `Cedar College`, `B` = `Maple College`
- **Draft headline:** *"Graduate job placement report: 80.0% vs 69.6% overall."*
- **Context:** Hypothetical 6-month job-placement counts comparing Cedar College (A) and Maple College (B), categorized by degree field declared years before the class graduated.

| Degree field (`id`) | Cedar College (`A`) | Maple College (`B`) |
|---|---|---|
| Engineering (`eng`) | `86/100 = 86.0%` | `23/25 = 92.0%` |
| Humanities (`hum`) | `14/25 = 56.0%` | `64/100 = 64.0%` |
| **Combined** | **`100/125 = 80.0%`** | `87/125 = 69.6%` *(87/125)* |

- **Commit config:** `metric`: `"placement rate"`, `metric_kind`: `"rate"`, `scope`: `"by_level"`, `focal_row`: `"hum"`, `limitation_rationale`: `"individual_observational"`
- **Question:** *"Check the table: which college had the higher placement share across all degree fields? Cite the degree field where the overall leader had fewer graduates."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Whichever college leads across all degree fields is guaranteed to improve job odds of any single graduate.'"*
- **`answerKey`:** `{ "comparison": "by_level", "numbers": ["A.hum", "B.hum"], "headline": 3, "limitation": 0 }`

#### `d2-assembly` (Overall-Correct — A leads combined and both lines, equal sizes)
- **Outlet:** *Manufacturing Daily* · **Programs:** `A` = `Day Shift`, `B` = `Night Shift`
- **Draft headline:** *"Weekly factory inspection report: 76% vs 68% overall."*
- **Context:** Hypothetical weekly inspection counts comparing Day Shift (A) and Night Shift (B) across standard and precision product lines.

| Product line (`id`) | Day Shift (`A`) | Night Shift (`B`) |
|---|---|---|
| Standard units (`std`) | `87/100 = 87.0%` | `79/100 = 79.0%` |
| Precision units (`prec`) | `65/100 = 65.0%` | `57/100 = 57.0%` |
| **Combined** | **`152/200 = 76.0%`** | `136/200 = 68.0%` |

- **Commit config:** `metric`: `"pass rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"direct_descriptive"`
- **Question:** *"Check the table: which factory shift had the higher inspection pass share across all checked units? Cite the matching row."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Even though the plant only wants weekly overall inspection pass share, the table counts alone cannot settle that summary.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 0, "limitation": 3 }`
- **Private analysis (`misleading_headline_ids`):** `[1, 2, 3]`

#### `d3-studyapp` (Post-Treatment Mediator — A leads combined, B leads both quiz tiers)
- **Private metadata:** `"splitVariable": { "label": "Completed ≥ 5 practice quizzes", "postTreatment": true }`
- **Outlet:** *EdTech Evidence Brief* · **Programs:** `A` = `Study-app arm`, `B` = `Control arm`
- **Draft headline:** *"Blogger pitch: 'Control arm beat Study-app arm across both quiz-completion tiers.'"*
- **Context:** 200 students were randomly assigned (100 to Study-app arm A, 100 to Control arm B) before a certification exam. The app nudged more practice quiz completion following randomization. A blogger broke out figures by quiz completion.

| Quiz completion (`id`) | Study-app arm (`A`) | Control arm (`B`) |
|---|---|---|
| High completion ≥ 5 (`high`) | `63/90 = 70.0%` | `22/30 = 73.3%` *(22/30)* |
| Low completion < 5 (`low`) | `3/10 = 30.0%` | `23/70 = 32.9%` *(23/70)* |
| **Combined** | **`66/100 = 66.0%`** | `45/100 = 45.0%` |

- **Commit config:** `metric`: `"exam pass rate"`, `metric_kind`: `"rate"`, `scope`: `"overall"`, `focal_row`: `null`, `limitation_rationale`: `"post_assignment_split"`
- **Question:** *"Check the table: which assigned arm led on exam pass rate overall across the randomized trial? Cite the valid row to judge the trial."*
- **Visible limitation claim (`claimToEvaluate`):** *"Claim to check: 'Comparing arms within high-quiz and low-quiz rows gives a cleaner causal check than using overall trial counts.'"*
- **`answerKey`:** `{ "comparison": "overall", "numbers": ["A.overall", "B.overall"], "headline": 0, "limitation": 2 }`
- **Reference descriptive interpretation (not shown during cold delayed test):** Pass rates were `66%` versus `45%` by assigned group (`66/100` vs `45/100`). Comparing students within later quiz-completion groups loses the randomized comparison; how much of the difference worked through quiz completion versus other app features remains **unresolved**.

---

### 6.4 Parallel-Form Matching Verification (Forms A & B; Delayed Form D Reported Separately)

The `5–10 pp` exact-magnitude matching rule applies specifically to the parallel pre/post **Forms A and B**: identical number of groups (`2`), exact `4:1 / 1:4` imbalance on reversals (`1:1` on overall-correct; `3:1 / 1:3` on same-winner subgroup probes), exact `5.0 pp` subgroup / `10.0 pp` overall reversal gaps, exact `8.0 pp` overall-correct gaps, exact `8.0 pp` subgroup / `10.0 pp` overall same-winner subgroup gaps (matching the `10.0 pp` overall gap of reversals so pooled gap size never predicts reversal status), unified neutral `"<Topic> report: X% vs Y% overall."` draft structure across all non-mediator test cases, identical cognitive demand (*"cite the tier where the overall leader had more..."*), opposite winning columns (`A` vs `B`), and opposite focal row positions (`clear` row 2 & `local` row 2 on Form A vs `low` row 1 & `evening` row 1 on Form B). Delayed Form D is reported separately (`d1-colleges` has a `10.4 pp` overall gap and `d3-studyapp` adds a post-treatment mediator task). `N` below is **per program**.

| Form | Case ID | Type | Groups | Size Ratio (A / B) | Subgroup Gaps (A−B, pp) | Overall Gap (A−B, pp) | Winner Col | Focal Row (Value-Dependent) |
|---|---|---|---:|---|---:|---:|:---:|:---:|
| Form A | `a1-airlines` | Reversal | 2 | `4:1` / `1:4` (`N=100/prog`) | `+5.0`, `+5.0` | `-10.0` | `A` (groups) | Row 2 (`clear`) |
| Form B | `b1-treatments` | Reversal | 2 | `4:1` / `1:4` (`N=200/prog`) | `-5.0`, `-5.0` | `+10.0` | `B` (groups) | Row 1 (`low`) |
| Form A | `a2-couriers` | Overall-correct | 2 | `1:1` / `1:1` (`N=100/prog`) | `+8.0`, `+8.0` | `+8.0` | `A` (combined) | Combined |
| Form B | `b2-courses` | Overall-correct | 2 | `1:1` / `1:1` (`N=150/prog`) | `-8.0`, `-8.0` | `-8.0` | `B` (combined) | Combined |
| Form A | `a3-trains` | Same-winner subgroup | 2 | `3:1` / `1:3` (`N=100/prog`) | `-8.0`, `-8.0` | `-10.0` | `B` (both) | Row 2 (`local`) |
| Form B | `b3-studios` | Same-winner subgroup | 2 | `3:1` / `1:3` (`N=200/prog`) | `+8.0`, `+8.0` | `+10.0` | `A` (both) | Row 1 (`evening`) |
| Delayed D | `d1-colleges` | Reversal | 2 | `4:1` / `1:4` (`N=125/prog`) | `-6.0`, `-8.0` | `+10.4` | `B` (groups) | Row 2 (`hum`) |
| Delayed D | `d2-assembly` | Overall-correct | 2 | `1:1` / `1:1` (`N=200/prog`) | `+8.0`, `+8.0` | `+8.0` | `A` (combined) | Combined |
| Delayed D | `d3-studyapp` | Mediator | 2 | `9:1` / `3:7` (`N=100/prog`) | `-3.3`, `-2.9` | `+21.0` | `A` (combined) | Combined |

---

## 7. Hint Ladder (Build Puzzles `L2-1..3`, `L3-1..3`; Public/Coded Game Only)

**Pilot policy:** Hints are **disabled in both pilot arms** (`features.md` F-A6) and in **Level 5 Front Page** (`levels.md` §5). In Levels 2–3 game play, hints are generic Socratic questions with **no swap direction, no target counts, and no solution**:
1. `"Look at the group sizes. Which program has far more people in the highest-performing group?"`
2. `"In the original table, the top group succeeds more often than the lower groups. What happens to a program's combined rate when most of its cases sit in that top group?"`
3. `"Inside one program, totals stay locked. What happens to each group's rate when a pass and a fail trade places across groups?"`

---

## 8. Independent Verification, C7 Leak Tests & Prompt-Shortcut Attacks (`verification.md` C6 & C7, Run 19 Dec 2026)

### 8.1 Build Puzzle Dual Verification (C6 — BFS vs. Fixed-Sum Enumeration vs. Positive-Increase Distance)
All 6 build puzzles verified with exact `fractions.Fraction`; every start state strictly satisfies `B > A` in every group and combined; BFS shortest distance equals `sum max(0, target − start)` across every reachable state:

| Slot | Case ID | Groups | Reachable (`A × B`) | Valid Wins | Min Swaps | 2× Star Budget | Status |
|---|---|---:|---:|---:|---:|---:|:---:|
| `L2-1` | `main-coaching` | 2 | `121` (`11 × 11`) | `11` | `2` | `4` | PASS |
| `L2-2` | `l2-2-clinics` | 2 | `441` (`21 × 21`) | `28` | `4` | `8` | PASS |
| `L2-3` | `l2-3-bootcamps` | 2 | `441` (`21 × 21`) | `46` | `4` | `8` | PASS |
| `L3-1` | `l3-1-schools` | 3 | `82,522` (`341 × 242`) | `597` | `5` | `10` | PASS |
| `L3-2` | `l3-2-tutors` | 3 | `35,574` (`231 × 154`) | `113` | `6` | `12` | PASS |
| `L3-3` | `l3-3-hospitals` | 3 | `287,091` (`651 × 441`) | `193` | `7` | `14` | PASS |

### 8.2 Blind-Guess Leak Tests (C7 — All 24 Cases, Game 15, Private Test 9, Including Visible `claimToEvaluate`)
Rules per `verification.md` C7 v0.4: exact `1/k` tie credit among `k` tied options; fixed display position averaged over all `24` equally likely permutations; lowercase alphanumeric distinct-word overlap checked against `question`, `question + claimToEvaluate`, and full visible text (`draft + context + question + claimToEvaluate`). Limitation lengths: `[62, 62, 62, 62]` (ratio `1.000 ≤ 1.15`). Digits in any rendered option: **`0`**. Threshold: **every rule ≤ 30.0%**.

| Scope | Field | Longest (char) | Shortest (char) | KW Overlap (`question`, C7) | KW Overlap (`question + claim`) | KW Overlap (full visible text, C7) | Fixed Display Slot | Status |
|---|---|---:|---:|---:|---:|---:|---:|:---:|
| **All 24 cases** | Headline | **25.0%** | **25.0%** | **25.0%** | **26.0%** | **25.0%** | `25.0%` each | **PASS** |
| **All 24 cases** | Limitation | **25.0%** | **25.0%** | **13.9%** | **13.9%** | **15.6%** | `25.0%` each | **PASS** |
| **Game 15 cases** | Headline | **25.0%** | **25.0%** | **25.0%** | **25.0%** | **25.0%** | `25.0%` each | **PASS** |
| **Game 15 cases** | Limitation | **25.0%** | **25.0%** | **13.3%** | **15.6%** | **16.7%** | `25.0%` each | **PASS** |
| **Test 9 cases** | Headline | **25.0%** | **25.0%** | **25.0%** | **27.8%** | **25.0%** | `25.0%` each | **PASS** |
| **Test 9 cases** | Limitation | **25.0%** | **25.0%** | **14.8%** | **11.1%** | **13.9%** | `25.0%` each | **PASS** |

### 8.3 Prompt & Visible-Winner Shortcut Attack Re-Tests (Breakdown Closed)
- **Codex's Round 3 text-only fitted rule (`review_codex.md` L69):** Scores **`12/36 (33.3%, headline 0/9)`** on Test 9 and **`28/96 (29.2%)`** across all 24 cases.
- **Codex's Round 4 visible-overall-winner fitted rule (`review_codex.md` L115 — `"any single"` → `by_level`, reverse visible overall winner, `lim = 0`, Row 1 for `"more"` / Row 2 for `"fewer"`):**
  - **Pre/post subgroup discrimination (`a1/a3` on Form A; `b1/b3` on Form B):** Fails **both** same-winner subgroup headlines (`a3-trains = 0/1`, `b3-studios = 0/1`) → exact **50% coin flip** (`1/2` on Form A, `1/2` on Form B; `0` net reversal-vs-same-winner discrimination!).
  - **Value-dependent evidence row (`"more" => Row 1`):** Exact **50% coin flip** (`2/4` across `a1=0, a3=0, b1=1, b3=1`).
- **Codex's Round 5 `"stands at"` / gap-size fitted rule (`review_codex.md` L125):** Because all 8 non-mediator test drafts now share the identical `"<Topic> report: X% vs Y% overall."` structure (zero `"stands at"` tell) and all 4 pre/post subgroup probes (`a1`, `a3`, `b1`, `b3`) share the exact same `10.0 pp` pooled gap, Codex's Round 5 rule drops from `34/36` (`4/4` subgroup headlines) back to **`32/36`** (`2/4 = 50.0%` Form A/B subgroup headlines; `0/2` on `a3-trains` and `b3-studios`). These attacks are now automated content validation tests (`C7`).
