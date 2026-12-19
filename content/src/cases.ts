import type { CaseRecord, Cells, LevelDef, Rationale } from "./types.js";

interface Row {
  id: string;
  label: string;
  a: [number, number];
  b: [number, number];
}

function cells(rows: Row[]): Cells {
  const A: Cells["A"] = {};
  const B: Cells["B"] = {};
  for (const row of rows) {
    A[row.id] = { passes: row.a[0], size: row.a[1] };
    B[row.id] = { passes: row.b[0], size: row.b[1] };
  }
  return { A, B };
}

function levels(rows: Row[]): LevelDef[] {
  return rows.map((row) => ({ id: row.id, label: row.label }));
}

function fixed(partial: Omit<CaseRecord, "hypothetical" | "table" | "levels"> & { rows: Row[] }): CaseRecord {
  const { rows, ...rest } = partial;
  return { ...rest, hypothetical: true, levels: levels(rows), table: cells(rows) };
}

function built(partial: Omit<CaseRecord, "hypothetical" | "start" | "levels" | "goal"> & { rows: Row[] }): CaseRecord {
  const { rows, ...rest } = partial;
  return {
    ...rest,
    hypothetical: true,
    levels: levels(rows),
    start: cells(rows),
    goal: { type: "reversal", winsEveryLevel: "A", winsOverall: "B" },
  };
}

const ind = (claim: string): { limitation_rationale: Rationale; claimToEvaluate: string } => ({
  limitation_rationale: "individual_observational",
  claimToEvaluate: claim,
});

export const CASES: CaseRecord[] = [
  fixed({
    id: "t1-hospitals",
    kind: "transfer",
    story: {
      outlet: "County Health Watch",
      draftHeadline: "Hospital Y beats Hospital X on total survival: 85.9% vs 73.3%.",
      context:
        "Hypothetical quarterly survival counts comparing Hospital X (A) and Hospital Y (B), categorized by incoming patient severity logged at admission before the hospital treated them.",
      outcomeNouns: { pass: "survived", fail: "died" },
    },
    programs: { A: "Hospital X", B: "Hospital Y" },
    rows: [
      { id: "mild", label: "Mild", a: [190, 200], b: [270, 300] },
      { id: "severe", label: "Severe", a: [30, 100], b: [5, 20] },
    ],
    commit: {
      question:
        "Check the table: which hospital led on survival across all severity tiers? Cite the severity tier where the overall leader had more admissions.",
      metric: "survival rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "mild",
      ...ind(
        "Claim to check: 'Whichever hospital leads across all severity tiers is guaranteed to raise survival odds of any single incoming patient.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.mild", "B.mild"], headline: 2, limitation: 0 },
    analysis: {
      pattern: "reversal",
      explanation:
        "Hospital X led inside both mild (190/200, 95%) and severe (30/100, 30%) groups, while Hospital Y led overall (275/320, 85.9% vs 220/300, 73.3%) because Y treated far more mild cases (300 vs 200). These observational counts still cannot guarantee an outcome for any single patient.",
    },
  }),
  fixed({
    id: "l1-2-buses",
    kind: "transfer",
    story: {
      outlet: "Metro Transit Gazette",
      draftHeadline: "Green Line beats Blue Line on weekly on-time share: 90% vs 80%.",
      context: "Hypothetical weekly arrival records comparing Blue Line (A) and Green Line (B) across two schedule tiers.",
      outcomeNouns: { pass: "on time", fail: "late" },
    },
    programs: { A: "Blue Line", B: "Green Line" },
    rows: [
      { id: "peak", label: "Peak-hour trips", a: [36, 50], b: [41, 50] },
      { id: "offpeak", label: "Off-peak trips", a: [44, 50], b: [49, 50] },
    ],
    commit: {
      question:
        "Check the table: which bus line led on on-time share across all schedule tiers? Cite the schedule tier with the lower on-time rates.",
      metric: "on-time rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "peak",
      limitation_rationale: "direct_descriptive",
      claimToEvaluate:
        "Claim to check: 'Even if the agency only wants to report weekly on-time share, these recorded counts still leave that summary unresolved.'",
    },
    answerKey: { comparison: "by_level", numbers: ["A.peak", "B.peak"], headline: 3, limitation: 3 },
    analysis: {
      pattern: "consistent_winner",
      explanation:
        "There is no reversal here: Green Line led on peak trips (41/50, 82% vs 36/50, 72%), off-peak trips (49/50, 98% vs 44/50, 88%), and overall (90/100 vs 80/100). The recorded counts answer the weekly summary directly.",
    },
  }),
  fixed({
    id: "l1-3-shelters",
    kind: "transfer",
    story: {
      outlet: "City Pet Chronicle",
      draftHeadline: "Oakwood Shelter beats River Shelter on total 30-day adoptions: 83% vs 67%.",
      context:
        "Hypothetical 30-day adoption counts comparing Oakwood Shelter (A) and River Shelter (B), categorized by pet age logged at intake before the shelter admitted them.",
      outcomeNouns: { pass: "adopted", fail: "not adopted" },
    },
    programs: { A: "Oakwood Shelter", B: "River Shelter" },
    rows: [
      { id: "young", label: "Puppies and kittens", a: [72, 80], b: [19, 20] },
      { id: "adult", label: "Adult pets", a: [11, 20], b: [48, 80] },
    ],
    commit: {
      question:
        "Check the table: which shelter led on adoption share across all age tiers? Cite the age tier where the overall leader had fewer pets.",
      metric: "adoption rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "adult",
      ...ind(
        "Claim to check: 'Whichever shelter leads across all age tiers is guaranteed to speed up adoption of any single pet moved there.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.adult", "B.adult"], headline: 3, limitation: 0 },
    analysis: {
      pattern: "reversal",
      explanation:
        "River Shelter led among puppies and kittens (19/20, 95% vs 72/80, 90%) and adult pets (48/80, 60% vs 11/20, 55%), yet Oakwood led overall (83/100 vs 67/100) because Oakwood took far more young pets (80 vs 20). Observational counts cannot guarantee an outcome for any single pet.",
    },
  }),
  built({
    id: "main-coaching",
    kind: "build",
    story: {
      outlet: "The Westfield Courier",
      draftHeadline: "Centre B beats Centre A on total pass rate: 74% vs 66%.",
      context:
        "Build a hypothetical town with locked totals and class sizes where Centre B (B) leads overall while Centre A (A) leads across all entry tiers.",
      outcomeNouns: { pass: "passed", fail: "did not pass" },
    },
    programs: { A: "Centre A", B: "Centre B" },
    rows: [
      { id: "adv", label: "Strong at entry", a: [7, 10], b: [30, 40] },
      { id: "fnd", label: "Weak at entry", a: [26, 40], b: [7, 10] },
    ],
    commit: {
      question: "Check the table: which coaching centre led on pass rate across all entry tiers? Cite the weak-at-entry row.",
      metric: "pass rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "fnd",
      ...ind(
        "Claim to check: 'Because one centre leads across all entry tiers, moving any single student there will raise their exam odds.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.fnd", "B.fnd"], headline: 2, limitation: 0 },
    analysis: {
      pattern: "reversal",
      build: { reachable: 121, wins: 11, min_swaps: 2 },
      explanation:
        "Even with locked totals (Centre A 33/50, 66% vs Centre B 37/50, 74%), Centre B had 40 strong-entry students versus 10 at Centre A. Moving passes across groups lets Centre A lead inside both entry groups while Centre B stays ahead combined.",
    },
    min_swaps: 2,
    controlEnd: cells([
      { id: "adv", label: "Strong at entry", a: [9, 10], b: [32, 40] },
      { id: "fnd", label: "Weak at entry", a: [24, 40], b: [5, 10] },
    ]),
  }),
  built({
    id: "l2-2-clinics",
    kind: "build",
    story: {
      outlet: "Regional Care Monitor",
      draftHeadline: "Oakridge Clinic beats Pine Clinic on total recovery: 77% vs 63%.",
      context:
        "Build a hypothetical clinic table with locked totals and intake counts where Oakridge Clinic (B) leads overall while Pine Clinic (A) leads across all risk tiers.",
      outcomeNouns: { pass: "recovered", fail: "did not recover" },
    },
    programs: { A: "Pine Clinic", B: "Oakridge Clinic" },
    rows: [
      { id: "low", label: "Low-risk intake", a: [15, 20], b: [64, 80] },
      { id: "high", label: "High-risk intake", a: [48, 80], b: [13, 20] },
    ],
    commit: {
      question: "Check the table: which clinic led on recovery rate across all risk tiers? Cite the low-risk intake row.",
      metric: "recovery rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "low",
      ...ind(
        "Claim to check: 'Because one clinic leads across all risk tiers, transferring any single patient there will improve their recovery.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.low", "B.low"], headline: 2, limitation: 0 },
    analysis: {
      pattern: "reversal",
      build: { reachable: 441, wins: 28, min_swaps: 4 },
      explanation:
        "Totals stayed locked (Pine 63/100 vs Oakridge 77/100). Because Oakridge took 80 low-risk patients versus Pine's 20, shifting passes lets Pine lead both risk groups while Oakridge leads combined.",
    },
    min_swaps: 4,
  }),
  built({
    id: "l2-3-bootcamps",
    kind: "build",
    story: {
      outlet: "Tech Career Weekly",
      draftHeadline: "DevWorks Studio beats CodeLab on total placement: 63.75% vs 56.25%.",
      context:
        "Build a hypothetical bootcamp table with locked totals and cohort sizes where DevWorks Studio (B) leads overall while CodeLab (A) leads across all background tiers.",
      outcomeNouns: { pass: "placed", fail: "not placed" },
    },
    programs: { A: "CodeLab", B: "DevWorks Studio" },
    rows: [
      { id: "exp", label: "Experienced", a: [12, 20], b: [39, 60] },
      { id: "beg", label: "Beginner", a: [33, 60], b: [12, 20] },
    ],
    commit: {
      question: "Check the table: which bootcamp led on placement rate across all background tiers? Cite the beginner row.",
      metric: "placement rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "beg",
      ...ind(
        "Claim to check: 'Because one bootcamp leads across all background tiers, enrolling any single applicant there will raise their job odds.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.beg", "B.beg"], headline: 2, limitation: 0 },
    analysis: {
      pattern: "reversal",
      build: { reachable: 441, wins: 46, min_swaps: 4 },
      explanation:
        "Totals stayed locked (CodeLab 45/80 vs DevWorks 51/80). Because DevWorks enrolled 60 experienced applicants versus CodeLab's 20, shifting passes lets CodeLab lead both groups while DevWorks stays ahead overall.",
    },
    min_swaps: 4,
  }),
  built({
    id: "l3-1-schools",
    kind: "build",
    story: {
      outlet: "County Schools Press",
      draftHeadline: "Meadowbrook High beats Crest High on total pass rate: 74% vs 50%.",
      context:
        "Build a hypothetical 3-tier school table with locked totals and band sizes where Meadowbrook High (B) leads overall while Crest High (A) leads across all entry bands.",
      outcomeNouns: { pass: "passed", fail: "did not pass" },
    },
    programs: { A: "Crest High", B: "Meadowbrook High" },
    rows: [
      { id: "strong", label: "Strong", a: [8, 10], b: [50, 60] },
      { id: "mid", label: "Middle", a: [18, 30], b: [19, 30] },
      { id: "weak", label: "Weak", a: [24, 60], b: [5, 10] },
    ],
    commit: {
      question: "Check the table: which school led on pass rate across all entry bands? Cite the middle-band row.",
      metric: "pass rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "mid",
      ...ind(
        "Claim to check: 'Because one school leads across all entry bands, moving any single pupil there will boost their exam chance.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.mid", "B.mid"], headline: 2, limitation: 0 },
    analysis: {
      pattern: "reversal",
      build: { reachable: 82522, wins: 597, min_swaps: 5 },
      explanation:
        "Totals stayed locked (Crest 50/100 vs Meadowbrook 74/100). With three entry bands and Meadowbrook holding 60 strong-entry students versus 10 at Crest, shifting passes lets Crest lead every band while Meadowbrook leads combined.",
    },
    min_swaps: 5,
  }),
  built({
    id: "l3-2-tutors",
    kind: "build",
    story: {
      outlet: "Metro Learning Ledger",
      draftHeadline: "BrightPath Tutors beats Apex Tutors on total pass rate: 74.3% vs 51.4%.",
      context:
        "Build a hypothetical 3-tier tutoring table with locked totals and band sizes where BrightPath Tutors (B) leads overall while Apex Tutors (A) leads across all baseline bands.",
      outcomeNouns: { pass: "passed", fail: "did not pass" },
    },
    programs: { A: "Apex Tutors", B: "BrightPath Tutors" },
    rows: [
      { id: "strong", label: "Strong", a: [8, 10], b: [34, 40] },
      { id: "mid", label: "Middle", a: [12, 20], b: [13, 20] },
      { id: "weak", label: "Weak", a: [16, 40], b: [5, 10] },
    ],
    commit: {
      question:
        "Check the table: which tutoring service led on pass rate across all baseline bands? Cite the strong-entrant row.",
      metric: "pass rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "strong",
      ...ind(
        "Claim to check: 'Because one tutoring service leads across all baseline bands, switching any single learner there will raise their exam score.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.strong", "B.strong"], headline: 2, limitation: 0 },
    analysis: {
      pattern: "reversal",
      build: { reachable: 35574, wins: 113, min_swaps: 6 },
      explanation:
        "Totals stayed locked (Apex 36/70 vs BrightPath 52/70). Because BrightPath had 40 strong learners versus 10 at Apex, shifting passes lets Apex lead all three bands while BrightPath stays ahead overall.",
    },
    min_swaps: 6,
  }),
  built({
    id: "l3-3-hospitals",
    kind: "build",
    story: {
      outlet: "National Clinical Times",
      draftHeadline: "Southbay General beats Harbor Med on total survival: 70% vs 50%.",
      context:
        "Build a hypothetical 3-tier hospital table with locked totals and acuity sizes where Southbay General (B) leads overall while Harbor Med (A) leads across all acuity tiers.",
      outcomeNouns: { pass: "survived", fail: "died" },
    },
    programs: { A: "Harbor Med", B: "Southbay General" },
    rows: [
      { id: "mild", label: "Mild", a: [17, 20], b: [44, 50] },
      { id: "mod", label: "Moderate", a: [18, 30], b: [19, 30] },
      { id: "severe", label: "Severe", a: [15, 50], b: [7, 20] },
    ],
    commit: {
      question: "Check the table: which hospital led on survival rate across all acuity tiers? Cite the severe-admission row.",
      metric: "survival rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "severe",
      ...ind(
        "Claim to check: 'Because one hospital leads across all acuity tiers, sending any single incoming patient there will raise their survival odds.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.severe", "B.severe"], headline: 2, limitation: 0 },
    analysis: {
      pattern: "reversal",
      build: { reachable: 287091, wins: 193, min_swaps: 7 },
      explanation:
        "Totals stayed locked (Harbor 50/100 vs Southbay 70/100). Because Southbay treated 50 mild cases versus 20 at Harbor, shifting passes lets Harbor lead all three acuity groups while Southbay stays ahead combined.",
    },
    min_swaps: 7,
  }),
  fixed({
    id: "t2-freethrows",
    kind: "transfer",
    story: {
      outlet: "Varsity Sports Desk",
      draftHeadline: "Player P sank more free throws than Player Q over the season: 70 vs 60 made shots.",
      context: "Hypothetical season free-throw counts comparing Player P (A) and Player Q (B) across home and away arenas.",
      outcomeNouns: { pass: "made", fail: "missed" },
    },
    programs: { A: "Player P", B: "Player Q" },
    rows: [
      { id: "home", label: "Home", a: [40, 50], b: [35, 50] },
      { id: "away", label: "Away", a: [30, 50], b: [25, 50] },
    ],
    commit: {
      question: "Check the table: which player led on total made free throws across all season shots? Cite the matching row.",
      metric: "made free-throw total",
      metric_kind: "count",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "direct_descriptive",
      claimToEvaluate:
        "Claim to check: 'Even though the desk only wants to report who made more season free throws, the table counts alone cannot settle that tally.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    analysis: {
      pattern: "overall_correct",
      misleading_headline_ids: [1, 2, 3],
      explanation:
        "Because the question asks for total made free throws over the season, the combined counts (70 vs 60) answer it directly. Splitting by arena adds nothing to that tally.",
    },
  }),
  fixed({
    id: "t3-tutoring",
    kind: "transfer",
    story: {
      outlet: "University Teaching Review",
      draftHeadline: "Columnist pitch: 'Control arm beat Tutored arm across both revision-attendance tiers.'",
      context:
        "200 students were randomly assigned (100 to Tutored arm A, 100 to Control arm B) at term start. Tutoring increased weekly revision attendance once term began. A columnist broke out figures by revision attendance.",
      outcomeNouns: { pass: "passed", fail: "did not pass" },
    },
    programs: { A: "Tutored arm", B: "Control arm" },
    rows: [
      { id: "high", label: "High attendance", a: [60, 80], b: [23, 30] },
      { id: "low", label: "Low attendance", a: [8, 20], b: [29, 70] },
    ],
    commit: {
      question: "Check the table: which assigned arm led on exam pass rate overall across the randomized trial? Cite the valid row to judge the trial.",
      metric: "exam pass rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "post_assignment_split",
      claimToEvaluate:
        "Claim to check: 'Comparing arms within high-attendance and low-attendance rows gives a cleaner causal check than using overall trial counts.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 2 },
    analysis: {
      pattern: "mediator",
      splitVariable: { label: "Attended at least 80 percent of revision sessions", postTreatment: true },
      explanation:
        "Revision attendance happened after random assignment and tutoring raised it. Splitting by attendance breaks the fair trial comparison, so use the overall randomized totals (68/100, 68% vs 52/100, 52%).",
    },
  }),
  fixed({
    id: "l4-3-districts",
    kind: "transfer",
    story: {
      outlet: "State Education Ledger",
      draftHeadline: "State summary pitch: 'Senior graduation shows a 10-point gap across districts: 85% vs 75%.'",
      context:
        "Hypothetical senior graduation counts comparing West District (A) and Eastside District (B), 200 seniors per district, across honors and general tracks.",
      outcomeNouns: { pass: "graduated", fail: "did not graduate" },
    },
    programs: { A: "West District", B: "Eastside District" },
    rows: [
      { id: "honors", label: "Honors track", a: [38, 40], b: [144, 160] },
      { id: "general", label: "General track", a: [112, 160], b: [26, 40] },
    ],
    commit: {
      question:
        "Check the table: which district had the higher graduation share across all enrolled seniors to guide whole-district diploma printing? Cite the row answering that whole-district budget scope.",
      metric: "graduation rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "composition_weights",
      claimToEvaluate:
        "Claim to check: 'Because one district has the higher overall graduation rate, that district must also outperform its rival across both academic tracks.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 1, limitation: 1 },
    analysis: {
      pattern: "reversal",
      explanation:
        "Because the diploma-budget question asks for overall graduation share across all enrolled seniors, the combined totals (Eastside 170/200, 85% vs West 150/200, 75%) answer that exact scope — even though West led inside both tracks because the track sizes differ.",
    },
  }),
  fixed({
    id: "l5-1-batteries",
    kind: "transfer",
    story: {
      outlet: "Tech Consumer Weekly",
      draftHeadline: "VoltCore Pack beats PeakCell on total five-year battery checks: 80% vs 70%.",
      context:
        "Hypothetical five-year battery records comparing VoltCore Pack (A) and PeakCell (B), categorized by regional climate zone logged before the installation.",
      outcomeNouns: { pass: "passed", fail: "did not pass" },
    },
    programs: { A: "VoltCore Pack", B: "PeakCell" },
    rows: [
      { id: "mild", label: "Mild-climate routes", a: [102, 120], b: [27, 30] },
      { id: "cold", label: "Cold-climate routes", a: [18, 30], b: [78, 120] },
    ],
    commit: {
      question:
        "Check the table: which brand led on five-year pass share across all climate zones? Cite the climate zone where the overall leader had fewer packs.",
      metric: "five-year pass rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "cold",
      ...ind(
        "Claim to check: 'Whichever brand leads across all climate zones is guaranteed to make any single owner's battery last five years.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.cold", "B.cold"], headline: 3, limitation: 0 },
    analysis: {
      pattern: "reversal",
      explanation:
        "PeakCell led in both mild-climate (27/30, 90% vs 102/120, 85%) and cold-climate (78/120, 65% vs 18/30, 60%) zones, while VoltCore led overall (120/150, 80% vs 105/150, 70%) because VoltCore had more mild-climate packs (120 vs 30).",
    },
  }),
  fixed({
    id: "l5-2-libraries",
    kind: "transfer",
    story: {
      outlet: "Civic Data Review",
      draftHeadline: "Monthly library on-time return audit shows a 10-point gap: 82.5% vs 72.5%.",
      context: "Hypothetical monthly return counts comparing Midtown Branch (A) and Harbor Branch (B) across print books and media items.",
      outcomeNouns: { pass: "returned on time", fail: "returned late" },
    },
    programs: { A: "Midtown Branch", B: "Harbor Branch" },
    rows: [
      { id: "print", label: "Print books", a: [54, 60], b: [48, 60] },
      { id: "media", label: "Audio and media", a: [45, 60], b: [39, 60] },
    ],
    commit: {
      question: "Check the table: which library branch had the higher on-time return share across all monthly loans? Cite the matching row.",
      metric: "return rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "direct_descriptive",
      claimToEvaluate:
        "Claim to check: 'Even though the director only wants monthly overall on-time return share, the table counts alone cannot settle that summary.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    analysis: {
      pattern: "overall_correct",
      explanation:
        "Both print books and media items agree with the combined totals (Midtown 99/120, 82.5% vs Harbor 87/120, 72.5%), so the overall rate directly answers the director's monthly audit.",
    },
  }),
  fixed({
    id: "l5-3-reminders",
    kind: "transfer",
    story: {
      outlet: "Public Health Dispatch",
      draftHeadline: "Commentator pitch: 'No-SMS arm beat SMS-reminder arm across both online-confirmation tiers.'",
      context:
        "200 patients were randomly assigned (100 to No-SMS arm A, 100 to SMS-reminder arm B) before annual checkups. Reminders prompted more online confirmations following randomization. A commentator broke out attendance by online confirmation.",
      outcomeNouns: { pass: "attended", fail: "missed" },
    },
    programs: { A: "No-SMS arm", B: "SMS-reminder arm" },
    rows: [
      { id: "confirmed", label: "Confirmed online", a: [28, 30], b: [72, 80] },
      { id: "unconfirmed", label: "Did not confirm", a: [35, 70], b: [9, 20] },
    ],
    commit: {
      question: "Check the table: which assigned arm led on checkup rate overall across the randomized trial? Cite the valid row to judge the trial.",
      metric: "checkup rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "post_assignment_split",
      claimToEvaluate:
        "Claim to check: 'Comparing arms within confirmed and unconfirmed rows gives a cleaner causal check than using overall trial counts.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 1, limitation: 2 },
    analysis: {
      pattern: "mediator",
      splitVariable: { label: "Confirmed appointment online", postTreatment: true },
      explanation:
        "Online confirmation happened after random assignment and was increased by the SMS reminders. Splitting by confirmation breaks the fair trial comparison, so use the overall randomized totals (SMS 81/100, 81% vs No-SMS 63/100, 63%).",
    },
  }),
  fixed({
    id: "a1-airlines",
    kind: "test",
    story: {
      outlet: "The Metro Flyer",
      draftHeadline: "Monthly airline punctuality report: 85% vs 75% overall.",
      context:
        "Hypothetical monthly arrival counts comparing AirPeak (A) and SkyLine Air (B), categorized by route weather logged before the flight departed.",
      outcomeNouns: { pass: "on time", fail: "late" },
    },
    programs: { A: "AirPeak", B: "SkyLine Air" },
    rows: [
      { id: "storm", label: "Storm-prone hubs", a: [56, 80], b: [13, 20] },
      { id: "clear", label: "Clear-weather hubs", a: [19, 20], b: [72, 80] },
    ],
    commit: {
      question:
        "Check the table: which airline had the higher on-time share across all weather tiers? Cite the weather tier where the overall leader had more flights.",
      metric: "on-time rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "clear",
      ...ind(
        "Claim to check: 'Whichever airline leads across all weather tiers is guaranteed to help any single traveller arrive on time.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.clear", "B.clear"], headline: 2, limitation: 0 },
    analysis: { pattern: "reversal" },
  }),
  fixed({
    id: "a2-couriers",
    kind: "test",
    story: {
      outlet: "City Business Weekly",
      draftHeadline: "Monthly courier delivery report: 82% vs 74% overall.",
      context: "Hypothetical monthly delivery counts comparing SwiftBox (A) and RapidRun (B) across weekday and weekend shifts.",
      outcomeNouns: { pass: "on time", fail: "late" },
    },
    programs: { A: "SwiftBox", B: "RapidRun" },
    rows: [
      { id: "weekday", label: "Weekday", a: [44, 50], b: [40, 50] },
      { id: "weekend", label: "Weekend", a: [38, 50], b: [34, 50] },
    ],
    commit: {
      question: "Check the table: which courier had the higher on-time delivery share across all monthly orders? Cite the matching row.",
      metric: "delivery rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "direct_descriptive",
      claimToEvaluate:
        "Claim to check: 'Even though the shop only wants monthly overall on-time delivery share, the table counts alone cannot settle that summary.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    analysis: { pattern: "overall_correct", misleading_headline_ids: [1, 2, 3] },
  }),
  fixed({
    id: "a3-trains",
    kind: "test",
    story: {
      outlet: "Regional Rail Monitor",
      draftHeadline: "Monthly rail punctuality report: 87% vs 77% overall.",
      context:
        "Hypothetical monthly arrival counts comparing Coastal Rail (A) and Valley Rail (B), categorized by service tier logged before the train departed.",
      outcomeNouns: { pass: "on time", fail: "late" },
    },
    programs: { A: "Coastal Rail", B: "Valley Rail" },
    rows: [
      { id: "express", label: "Express runs", a: [57, 75], b: [21, 25] },
      { id: "local", label: "Local runs", a: [20, 25], b: [66, 75] },
    ],
    commit: {
      question:
        "Check the table: which rail line had the higher on-time share across all service tiers? Cite the service tier where the overall leader had more runs.",
      metric: "on-time rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "local",
      ...ind(
        "Claim to check: 'Whichever rail line leads across all service tiers is guaranteed to help any single rider arrive on time.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.local", "B.local"], headline: 3, limitation: 0 },
    analysis: { pattern: "consistent_winner" },
  }),
  fixed({
    id: "b1-treatments",
    kind: "test",
    story: {
      outlet: "Regional Health Digest",
      draftHeadline: "Clinic patient recovery report: 80% vs 70% overall.",
      context:
        "Hypothetical clinic recovery counts comparing Treatment Alpha (A) and Treatment Beta (B), categorized by baseline risk recorded before the clinic started care.",
      outcomeNouns: { pass: "recovered", fail: "did not recover" },
    },
    programs: { A: "Treatment Alpha", B: "Treatment Beta" },
    rows: [
      { id: "low", label: "Low-risk patients", a: [136, 160], b: [36, 40] },
      { id: "high", label: "High-risk patients", a: [24, 40], b: [104, 160] },
    ],
    commit: {
      question:
        "Check the table: which treatment had the higher recovery share across all risk tiers? Cite the risk tier where the overall leader had more patients.",
      metric: "recovery rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "low",
      ...ind(
        "Claim to check: 'Whichever treatment leads across all risk tiers is guaranteed to improve recovery odds of any single patient.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.low", "B.low"], headline: 3, limitation: 0 },
    analysis: { pattern: "reversal" },
  }),
  fixed({
    id: "b2-courses",
    kind: "test",
    story: {
      outlet: "Campus Tech Ledger",
      draftHeadline: "Term online course report: 78% vs 70% overall.",
      context: "Hypothetical term completion counts comparing Course North (A) and Course South (B) across full-time and part-time tracks.",
      outcomeNouns: { pass: "completed", fail: "did not complete" },
    },
    programs: { A: "Course North", B: "Course South" },
    rows: [
      { id: "full", label: "Full-time", a: [57, 75], b: [63, 75] },
      { id: "part", label: "Part-time", a: [48, 75], b: [54, 75] },
    ],
    commit: {
      question: "Check the table: which online course had the higher completion share across all enrolled learners? Cite the matching row.",
      metric: "completion rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "direct_descriptive",
      claimToEvaluate:
        "Claim to check: 'Even though the coordinator only wants term-wide overall completion share, the table counts alone cannot settle that summary.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 1, limitation: 3 },
    analysis: { pattern: "overall_correct", misleading_headline_ids: [0, 2, 3] },
  }),
  fixed({
    id: "b3-studios",
    kind: "test",
    story: {
      outlet: "Skills Training Digest",
      draftHeadline: "Term workshop certification report: 79% vs 69% overall.",
      context:
        "Hypothetical term certification counts comparing North Studio (A) and South Studio (B), categorized by session slot logged before the class started.",
      outcomeNouns: { pass: "certified", fail: "not certified" },
    },
    programs: { A: "North Studio", B: "South Studio" },
    rows: [
      { id: "evening", label: "Evening sessions", a: [120, 150], b: [36, 50] },
      { id: "morning", label: "Morning sessions", a: [38, 50], b: [102, 150] },
    ],
    commit: {
      question:
        "Check the table: which studio had the higher certification share across all session slots? Cite the session slot where the overall leader had more learners.",
      metric: "certification rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "evening",
      ...ind(
        "Claim to check: 'Whichever studio leads across all session slots is guaranteed to improve certification odds of any single learner.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.evening", "B.evening"], headline: 2, limitation: 0 },
    analysis: { pattern: "consistent_winner" },
  }),
  fixed({
    id: "d1-colleges",
    kind: "test",
    story: {
      outlet: "State Higher-Ed Monitor",
      draftHeadline: "Graduate job placement report: 80.0% vs 69.6% overall.",
      context:
        "Hypothetical 6-month job-placement counts comparing Cedar College (A) and Maple College (B), categorized by degree field declared years before the class graduated.",
      outcomeNouns: { pass: "placed", fail: "not placed" },
    },
    programs: { A: "Cedar College", B: "Maple College" },
    rows: [
      { id: "hum", label: "Humanities", a: [14, 25], b: [64, 100] },
      { id: "eng", label: "Engineering", a: [86, 100], b: [23, 25] },
    ],
    commit: {
      question:
        "Check the table: which college had the higher placement share across all degree fields? Cite the degree field where the overall leader had fewer graduates.",
      metric: "placement rate",
      metric_kind: "rate",
      scope: "by_level",
      focal_row: "hum",
      ...ind(
        "Claim to check: 'Whichever college leads across all degree fields is guaranteed to improve job odds of any single graduate.'",
      ),
    },
    answerKey: { comparison: "by_level", numbers: ["A.hum", "B.hum"], headline: 3, limitation: 0 },
    analysis: { pattern: "reversal" },
  }),
  fixed({
    id: "d2-assembly",
    kind: "test",
    story: {
      outlet: "Manufacturing Daily",
      draftHeadline: "Weekly factory inspection report: 76% vs 68% overall.",
      context: "Hypothetical weekly inspection counts comparing Day Shift (A) and Night Shift (B) across standard and precision product lines.",
      outcomeNouns: { pass: "passed", fail: "failed" },
    },
    programs: { A: "Day Shift", B: "Night Shift" },
    rows: [
      { id: "std", label: "Standard units", a: [87, 100], b: [79, 100] },
      { id: "prec", label: "Precision units", a: [65, 100], b: [57, 100] },
    ],
    commit: {
      question: "Check the table: which factory shift had the higher inspection pass share across all checked units? Cite the matching row.",
      metric: "pass rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "direct_descriptive",
      claimToEvaluate:
        "Claim to check: 'Even though the plant only wants weekly overall inspection pass share, the table counts alone cannot settle that summary.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    analysis: { pattern: "overall_correct", misleading_headline_ids: [1, 2, 3] },
  }),
  fixed({
    id: "d3-studyapp",
    kind: "test",
    story: {
      outlet: "EdTech Evidence Brief",
      draftHeadline: "Blogger pitch: 'Control arm beat Study-app arm across both quiz-completion tiers.'",
      context:
        "200 students were randomly assigned (100 to Study-app arm A, 100 to Control arm B) before a certification exam. The app nudged more practice quiz completion following randomization. A blogger broke out figures by quiz completion.",
      outcomeNouns: { pass: "passed", fail: "did not pass" },
    },
    programs: { A: "Study-app arm", B: "Control arm" },
    rows: [
      { id: "high", label: "High completion", a: [63, 90], b: [22, 30] },
      { id: "low", label: "Low completion", a: [3, 10], b: [23, 70] },
    ],
    commit: {
      question: "Check the table: which assigned arm led on exam pass rate overall across the randomized trial? Cite the valid row to judge the trial.",
      metric: "exam pass rate",
      metric_kind: "rate",
      scope: "overall",
      focal_row: null,
      limitation_rationale: "post_assignment_split",
      claimToEvaluate:
        "Claim to check: 'Comparing arms within high-quiz and low-quiz rows gives a cleaner causal check than using overall trial counts.'",
    },
    answerKey: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 2 },
    analysis: { pattern: "mediator", splitVariable: { label: "Completed at least 5 practice quizzes", postTreatment: true } },
  }),
];
