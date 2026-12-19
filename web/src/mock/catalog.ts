import type { CaseKind, Cells, Comparison } from "../types";

export type AnswerKey = {
  comparison: Comparison;
  numbers: [string, string];
  headline: 0 | 1 | 2 | 3;
  limitation: 0 | 1 | 2 | 3;
};

export type PrivateCase = {
  id: string;
  kind: CaseKind;
  outlet: string;
  draftHeadline: string;
  context: string;
  programA: string;
  programB: string;
  levels: { id: string; label: string }[];
  /** Build start, or the only table for a fixed case. */
  start: Cells;
  controlEnd: Cells | null;
  metric: string;
  metricKind: "count" | "rate";
  question: string;
  claim: string;
  key: AnswerKey;
  minSwaps: number | null;
  objective: string | null;
  /** Shown only after an accepted practice or game commit. Never on tests. */
  explanation: string;
};

const PRIVATE = "PRIVATE_DO_NOT_SEND";

function cells(
  levels: readonly { id: string }[],
  a: readonly (readonly [number, number])[],
  b: readonly (readonly [number, number])[],
): Cells {
  const table: Cells = { A: {}, B: {} };
  levels.forEach((level, index) => {
    const left = a[index];
    const right = b[index];
    if (!left || !right) throw new Error(`missing cells for ${level.id}`);
    table.A[level.id] = { passes: left[0], size: left[1] };
    table.B[level.id] = { passes: right[0], size: right[1] };
  });
  return table;
}

type Row = {
  id: string;
  kind: CaseKind;
  outlet: string;
  draft: string;
  context: string;
  a: string;
  b: string;
  levels: { id: string; label: string }[];
  countsA: (readonly [number, number])[];
  countsB: (readonly [number, number])[];
  controlA?: (readonly [number, number])[];
  controlB?: (readonly [number, number])[];
  metric: string;
  metricKind: "count" | "rate";
  question: string;
  claim: string;
  key: AnswerKey;
  minSwaps?: number;
  objective?: string;
  explanation: string;
};

function build(row: Row): PrivateCase {
  return {
    id: row.id,
    kind: row.kind,
    outlet: row.outlet,
    draftHeadline: row.draft,
    context: row.context,
    programA: row.a,
    programB: row.b,
    levels: row.levels,
    start: cells(row.levels, row.countsA, row.countsB),
    controlEnd: row.controlA && row.controlB ? cells(row.levels, row.controlA, row.controlB) : null,
    metric: row.metric,
    metricKind: row.metricKind,
    question: row.question,
    claim: row.claim,
    key: row.key,
    minSwaps: row.minSwaps ?? null,
    objective: row.objective ?? null,
    explanation: row.explanation,
  };
}

const two = (strong: { id: string; label: string }, weak: { id: string; label: string }) => [strong, weak];
const three = (
  strong: { id: string; label: string },
  mid: { id: string; label: string },
  weak: { id: string; label: string },
) => [strong, mid, weak];

const CASES: readonly PrivateCase[] = [
  build({
    id: "t1-hospitals",
    kind: "transfer",
    outlet: "County Health Watch",
    draft: "Hospital Y beats Hospital X on total survival: 85.9% vs 73.3%.",
    context: "Hypothetical quarterly survival counts. Severity was logged at admission, before either hospital treated the patient.",
    a: "Hospital X",
    b: "Hospital Y",
    levels: two({ id: "mild", label: "Mild" }, { id: "severe", label: "Severe" }),
    countsA: [[190, 200], [30, 100]],
    countsB: [[270, 300], [5, 20]],
    metric: "survival rate",
    metricKind: "rate",
    question: "Check the table: which hospital led on survival across all severity tiers? Cite the severity tier where the overall leader had more admissions.",
    claim: "Claim to check: 'Whichever hospital leads across all severity tiers is guaranteed to raise survival odds of any single incoming patient.'",
    key: { comparison: "by_level", numbers: ["A.mild", "B.mild"], headline: 2, limitation: 0 },
    explanation: "Hospital X had the higher survival rate in both the mild tier and the severe tier. Hospital Y's higher combined rate follows from admitting far more mild cases than severe cases. These observational counts still cannot promise a better result for one patient who changed hospitals.",
  }),
  build({
    id: "l1-2-buses",
    kind: "transfer",
    outlet: "Metro Transit Gazette",
    draft: "Green Line beats Blue Line on weekly on-time share: 90% vs 80%.",
    context: "Hypothetical weekly arrival records for two lines, split by schedule tier.",
    a: "Blue Line",
    b: "Green Line",
    levels: two({ id: "peak", label: "Peak-hour trips" }, { id: "offpeak", label: "Off-peak trips" }),
    countsA: [[36, 50], [44, 50]],
    countsB: [[41, 50], [49, 50]],
    metric: "on-time rate",
    metricKind: "rate",
    question: "Check the table: which bus line led on on-time share across all schedule tiers? Cite the schedule tier with the lower on-time rates.",
    claim: "Claim to check: 'Even if the agency only wants to report weekly on-time share, these recorded counts still leave that summary unresolved.'",
    key: { comparison: "by_level", numbers: ["A.peak", "B.peak"], headline: 3, limitation: 3 },
    explanation: "Green Line led when the week is combined, and it also led inside both the peak tier and the off-peak tier. The groups are the same size. For a descriptive weekly on-time share, the recorded totals answer the question directly.",
  }),
  build({
    id: "l1-3-shelters",
    kind: "transfer",
    outlet: "City Pet Chronicle",
    draft: "Oakwood Shelter beats River Shelter on total 30-day adoptions: 83% vs 67%.",
    context: "Hypothetical 30-day adoption counts. Age was logged at intake, before the shelter admitted the animal.",
    a: "Oakwood Shelter",
    b: "River Shelter",
    levels: two({ id: "young", label: "Puppies and kittens" }, { id: "adult", label: "Adult pets" }),
    countsA: [[72, 80], [11, 20]],
    countsB: [[19, 20], [48, 80]],
    metric: "adoption rate",
    metricKind: "rate",
    question: "Check the table: which shelter led on adoption share across all age tiers? Cite the age tier where the overall leader had fewer pets.",
    claim: "Claim to check: 'Whichever shelter leads across all age tiers is guaranteed to speed up adoption of any single pet moved there.'",
    key: { comparison: "by_level", numbers: ["A.adult", "B.adult"], headline: 3, limitation: 0 },
    explanation: "River Shelter had the higher adoption rate for both young animals and adult animals. Oakwood's higher combined rate follows from taking in many more young animals than adults. These counts cannot prove that moving one pet would speed adoption.",
  }),
  build({
    id: "main-coaching",
    kind: "build",
    outlet: "The Westfield Courier",
    draft: "Centre B beats Centre A on total pass rate: 74% vs 66%.",
    context: "Hypothetical coaching results. Build a table with the same class sizes and the same centre totals, where one centre leads in every entry tier and the other still leads overall.",
    a: "Centre A",
    b: "Centre B",
    levels: two({ id: "adv", label: "Strong at entry" }, { id: "fnd", label: "Weak at entry" }),
    countsA: [[7, 10], [26, 40]],
    countsB: [[30, 40], [7, 10]],
    controlA: [[9, 10], [24, 40]],
    controlB: [[32, 40], [5, 10]],
    metric: "pass rate",
    metricKind: "rate",
    question: "Check the table: which coaching centre led on pass rate across all entry tiers? Cite the weak-at-entry row.",
    claim: "Claim to check: 'Because one centre leads across all entry tiers, moving any single student there will raise their exam odds.'",
    key: { comparison: "by_level", numbers: ["A.fnd", "B.fnd"], headline: 2, limitation: 0 },
    minSwaps: 2,
    objective: "Make Centre A lead in every entry tier. Centre B keeps the combined lead. Totals stay locked.",
    explanation: "On the filed table Centre A leads inside every entry tier, while Centre B still leads when the tiers are combined. The totals never changed: most of Centre B started in the strong tier, and most of Centre A started in the weak tier, so the combined rate weights those tiers differently. These pass counts cannot show what would happen to one student who changed centres.",
  }),
  build({
    id: "l2-2-clinics",
    kind: "build",
    outlet: "Regional Care Monitor",
    draft: "Oakridge Clinic beats Pine Clinic on total recovery: 77% vs 63%.",
    context: "Hypothetical clinic recoveries. Keep the intake counts and the clinic totals fixed.",
    a: "Pine Clinic",
    b: "Oakridge Clinic",
    levels: two({ id: "low", label: "Low-risk intake" }, { id: "high", label: "High-risk intake" }),
    countsA: [[15, 20], [48, 80]],
    countsB: [[64, 80], [13, 20]],
    metric: "recovery rate",
    metricKind: "rate",
    question: "Check the table: which clinic led on recovery rate across all risk tiers? Cite the low-risk intake row.",
    claim: "Claim to check: 'Because one clinic leads across all risk tiers, transferring any single patient there will improve their recovery.'",
    key: { comparison: "by_level", numbers: ["A.low", "B.low"], headline: 2, limitation: 0 },
    minSwaps: 4,
    objective: "Make Pine Clinic lead in every risk tier. Oakridge Clinic keeps the combined lead. Totals stay locked.",
    explanation: "On the filed table Pine Clinic leads inside every risk tier, while Oakridge Clinic still leads when the tiers are combined. The totals stayed locked, so the combined gap is the different mix of low-risk and high-risk intakes. These counts cannot show what would happen to one patient who transferred.",
  }),
  build({
    id: "l2-3-bootcamps",
    kind: "build",
    outlet: "Tech Career Weekly",
    draft: "DevWorks Studio beats CodeLab on total placement: 63.75% vs 56.25%.",
    context: "Hypothetical bootcamp placements. Cohort sizes and bootcamp totals stay fixed.",
    a: "CodeLab",
    b: "DevWorks Studio",
    levels: two({ id: "exp", label: "Experienced" }, { id: "beg", label: "Beginner" }),
    countsA: [[12, 20], [33, 60]],
    countsB: [[39, 60], [12, 20]],
    metric: "placement rate",
    metricKind: "rate",
    question: "Check the table: which bootcamp led on placement rate across all background tiers? Cite the beginner row.",
    claim: "Claim to check: 'Because one bootcamp leads across all background tiers, enrolling any single applicant there will raise their job odds.'",
    key: { comparison: "by_level", numbers: ["A.beg", "B.beg"], headline: 2, limitation: 0 },
    minSwaps: 4,
    objective: "Make CodeLab lead in every background tier. DevWorks Studio keeps the combined lead. Totals stay locked.",
    explanation: "On the filed table CodeLab leads inside every background tier, while DevWorks Studio still leads when the tiers are combined. The totals stayed locked, so the combined gap is the different mix of experienced and beginner cohorts. These counts cannot show what enrolling one applicant would do.",
  }),
  build({
    id: "l3-1-schools",
    kind: "build",
    outlet: "County Schools Press",
    draft: "Meadowbrook High beats Crest High on total pass rate: 74% vs 50%.",
    context: "Hypothetical three-band school results. Band sizes and school totals stay fixed.",
    a: "Crest High",
    b: "Meadowbrook High",
    levels: three({ id: "strong", label: "Strong" }, { id: "mid", label: "Middle" }, { id: "weak", label: "Weak" }),
    countsA: [[8, 10], [18, 30], [24, 60]],
    countsB: [[50, 60], [19, 30], [5, 10]],
    metric: "pass rate",
    metricKind: "rate",
    question: "Check the table: which school led on pass rate across all entry bands? Cite the middle-band row.",
    claim: "Claim to check: 'Because one school leads across all entry bands, moving any single pupil there will boost their exam chance.'",
    key: { comparison: "by_level", numbers: ["A.mid", "B.mid"], headline: 2, limitation: 0 },
    minSwaps: 5,
    objective: "Make Crest High lead in every entry band. Meadowbrook High keeps the combined lead. Totals stay locked.",
    explanation: "On the filed table Crest High leads inside every entry band, while Meadowbrook High still leads when the bands are combined. The totals stayed locked, so the combined gap is the different mix of strong, middle, and weak bands. These counts cannot show what moving one pupil would do.",
  }),
  build({
    id: "l3-2-tutors",
    kind: "build",
    outlet: "Metro Learning Ledger",
    draft: "BrightPath Tutors beats Apex Tutors on total pass rate: 74.3% vs 51.4%.",
    context: "Hypothetical three-band tutoring results. Band sizes and service totals stay fixed.",
    a: "Apex Tutors",
    b: "BrightPath Tutors",
    levels: three({ id: "strong", label: "Strong" }, { id: "mid", label: "Middle" }, { id: "weak", label: "Weak" }),
    countsA: [[8, 10], [12, 20], [16, 40]],
    countsB: [[34, 40], [13, 20], [5, 10]],
    metric: "pass rate",
    metricKind: "rate",
    question: "Check the table: which tutoring service led on pass rate across all baseline bands? Cite the strong-entrant row.",
    claim: "Claim to check: 'Because one tutoring service leads across all baseline bands, switching any single learner there will raise their exam score.'",
    key: { comparison: "by_level", numbers: ["A.strong", "B.strong"], headline: 2, limitation: 0 },
    minSwaps: 6,
    objective: "Make Apex Tutors lead in every baseline band. BrightPath Tutors keeps the combined lead. Totals stay locked.",
    explanation: "On the filed table Apex Tutors leads inside every baseline band, while BrightPath Tutors still leads when the bands are combined. The totals stayed locked, so the combined gap is the different mix of bands. These counts cannot show what switching one learner would do.",
  }),
  build({
    id: "l3-3-hospitals",
    kind: "build",
    outlet: "National Clinical Times",
    draft: "Southbay General beats Harbor Med on total survival: 70% vs 50%.",
    context: "Hypothetical three-tier hospital results. Acuity sizes and hospital totals stay fixed.",
    a: "Harbor Med",
    b: "Southbay General",
    levels: three({ id: "mild", label: "Mild" }, { id: "mod", label: "Moderate" }, { id: "severe", label: "Severe" }),
    countsA: [[17, 20], [18, 30], [15, 50]],
    countsB: [[44, 50], [19, 30], [7, 20]],
    metric: "survival rate",
    metricKind: "rate",
    question: "Check the table: which hospital led on survival rate across all acuity tiers? Cite the severe-admission row.",
    claim: "Claim to check: 'Because one hospital leads across all acuity tiers, sending any single incoming patient there will raise their survival odds.'",
    key: { comparison: "by_level", numbers: ["A.severe", "B.severe"], headline: 2, limitation: 0 },
    minSwaps: 7,
    objective: "Make Harbor Med lead in every acuity tier. Southbay General keeps the combined lead. Totals stay locked.",
    explanation: "On the filed table Harbor Med leads inside every acuity tier, while Southbay General still leads when the tiers are combined. The totals stayed locked, so the combined gap is the different mix of mild, moderate, and severe admissions. These counts cannot promise a better result for one patient who was sent elsewhere.",
  }),
  build({
    id: "t2-freethrows",
    kind: "transfer",
    outlet: "Varsity Sports Desk",
    draft: "Player P sank more free throws than Player Q over the season: 70 vs 60 made shots.",
    context: "Hypothetical season free-throw counts across home and away arenas. The question asks for the season total.",
    a: "Player P",
    b: "Player Q",
    levels: two({ id: "home", label: "Home" }, { id: "away", label: "Away" }),
    countsA: [[40, 50], [30, 50]],
    countsB: [[35, 50], [25, 50]],
    metric: "made free-throw total",
    metricKind: "count",
    question: "Check the table: which player led on total made free throws across all season shots? Cite the matching row.",
    claim: "Claim to check: 'Even though the desk only wants to report who made more season free throws, the table counts alone cannot settle that tally.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    explanation: "Player P made more free throws when the season is combined, and also made more in each arena. Attempts in each arena match. For a descriptive season total, the recorded counts answer the question directly.",
  }),
  build({
    id: "t3-tutoring",
    kind: "transfer",
    outlet: "University Teaching Review",
    draft: "Columnist pitch: 'Control arm beat Tutored arm across both revision-attendance tiers.'",
    context: "200 students were randomly assigned, 100 to the tutored arm and 100 to the control arm, before term. Tutoring later raised revision attendance. A columnist then split the results by that attendance.",
    a: "Tutored arm",
    b: "Control arm",
    levels: two({ id: "high", label: "High attendance" }, { id: "low", label: "Low attendance" }),
    countsA: [[60, 80], [8, 20]],
    countsB: [[23, 30], [29, 70]],
    metric: "exam pass rate",
    metricKind: "rate",
    question: "Check the table: which assigned arm led on exam pass rate overall across the randomized trial? Cite the valid row to judge the trial.",
    claim: "Claim to check: 'Comparing arms within high-attendance and low-attendance rows gives a cleaner causal check than using overall trial counts.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 2 },
    explanation: "The tutored arm had the higher exam pass rate when the randomized groups are kept whole. Attendance was measured after assignment, so splitting on it is no longer the randomized comparison. How much of the gap ran through attendance, rather than through other parts of tutoring, stays unresolved.",
  }),
  build({
    id: "l4-3-districts",
    kind: "transfer",
    outlet: "State Education Ledger",
    draft: "State summary pitch: 'Senior graduation shows a 10-point gap across districts: 85% vs 75%.'",
    context: "Hypothetical senior graduation counts, 200 seniors in each district, across honors and general tracks. The desk is printing diplomas for the whole district.",
    a: "West District",
    b: "Eastside District",
    levels: two({ id: "honors", label: "Honors track" }, { id: "general", label: "General track" }),
    countsA: [[38, 40], [112, 160]],
    countsB: [[144, 160], [26, 40]],
    metric: "graduation rate",
    metricKind: "rate",
    question: "Check the table: which district had the higher graduation share across all enrolled seniors to guide whole-district diploma printing? Cite the row answering that whole-district budget scope.",
    claim: "Claim to check: 'Because one district has the higher overall graduation rate, that district must also outperform its rival across both academic tracks.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 1, limitation: 1 },
    explanation: "Eastside District graduated a higher share of all enrolled seniors, which is the whole-district figure the diploma print run needs. West District led inside both tracks. Different track sizes change the weights in the pooled result, so the combined lead is not a lead in every track.",
  }),
  build({
    id: "l5-1-batteries",
    kind: "transfer",
    outlet: "Tech Consumer Weekly",
    draft: "VoltCore Pack beats PeakCell on total five-year battery checks: 80% vs 70%.",
    context: "Hypothetical five-year battery checks. Climate zone was logged before installation.",
    a: "VoltCore Pack",
    b: "PeakCell",
    levels: two({ id: "mild", label: "Mild-climate routes" }, { id: "cold", label: "Cold-climate routes" }),
    countsA: [[102, 120], [18, 30]],
    countsB: [[27, 30], [78, 120]],
    metric: "five-year pass rate",
    metricKind: "rate",
    question: "Check the table: which brand led on five-year pass share across all climate zones? Cite the climate zone where the overall leader had fewer packs.",
    claim: "Claim to check: 'Whichever brand leads across all climate zones is guaranteed to make any single owner's battery last five years.'",
    key: { comparison: "by_level", numbers: ["A.cold", "B.cold"], headline: 3, limitation: 0 },
    explanation: "PeakCell had the higher five-year pass rate in both climate zones. VoltCore's higher combined rate follows from installing far more packs in the mild zone. These counts cannot promise that one owner's battery would last longer after a brand change.",
  }),
  build({
    id: "l5-2-libraries",
    kind: "transfer",
    outlet: "Civic Data Review",
    draft: "Monthly library on-time return audit shows a 10-point gap: 82.5% vs 72.5%.",
    context: "Hypothetical monthly return counts for two branches, split by print and media, with equal group sizes.",
    a: "Midtown Branch",
    b: "Harbor Branch",
    levels: two({ id: "print", label: "Print books" }, { id: "media", label: "Audio and media" }),
    countsA: [[54, 60], [45, 60]],
    countsB: [[48, 60], [39, 60]],
    metric: "return rate",
    metricKind: "rate",
    question: "Check the table: which library branch had the higher on-time return share across all monthly loans? Cite the matching row.",
    claim: "Claim to check: 'Even though the director only wants monthly overall on-time return share, the table counts alone cannot settle that summary.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    explanation: "Midtown Branch had the higher on-time return share when all monthly loans are combined, and it also led inside both loan types. Group sizes match. For that descriptive monthly share, the recorded totals answer the question directly.",
  }),
  build({
    id: "l5-3-reminders",
    kind: "transfer",
    outlet: "Public Health Dispatch",
    draft: "Commentator pitch: 'No-SMS arm beat SMS-reminder arm across both online-confirmation tiers.'",
    context: "200 patients were randomly assigned before annual checkups, 100 to each arm. Reminders later prompted more online confirmations. A commentator then split attendance by that confirmation.",
    a: "No-SMS arm",
    b: "SMS-reminder arm",
    levels: two({ id: "confirmed", label: "Confirmed online" }, { id: "unconfirmed", label: "Did not confirm" }),
    countsA: [[28, 30], [35, 70]],
    countsB: [[72, 80], [9, 20]],
    metric: "checkup rate",
    metricKind: "rate",
    question: "Check the table: which assigned arm led on checkup rate overall across the randomized trial? Cite the valid row to judge the trial.",
    claim: "Claim to check: 'Comparing arms within confirmed and unconfirmed rows gives a cleaner causal check than using overall trial counts.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 1, limitation: 2 },
    explanation: "The SMS-reminder arm had the higher checkup rate when the randomized groups are kept whole. Online confirmation happened after assignment, so splitting on it drops the randomized comparison. Whether the gap ran through confirmation or through the reminder itself stays unresolved.",
  }),
  build({
    id: "a1-airlines",
    kind: "test",
    outlet: "The Metro Flyer",
    draft: "Monthly airline punctuality report: 85% vs 75% overall.",
    context: "Hypothetical monthly arrival counts. Route weather was logged before departure.",
    a: "AirPeak",
    b: "SkyLine Air",
    levels: two({ id: "storm", label: "Storm-prone hubs" }, { id: "clear", label: "Clear-weather hubs" }),
    countsA: [[56, 80], [19, 20]],
    countsB: [[13, 20], [72, 80]],
    metric: "on-time rate",
    metricKind: "rate",
    question: "Check the table: which airline had the higher on-time share across all weather tiers? Cite the weather tier where the overall leader had more flights.",
    claim: "Claim to check: 'Whichever airline leads across all weather tiers is guaranteed to help any single traveller arrive on time.'",
    key: { comparison: "by_level", numbers: ["A.clear", "B.clear"], headline: 2, limitation: 0 },
    explanation: PRIVATE,
  }),
  build({
    id: "a2-couriers",
    kind: "test",
    outlet: "City Business Weekly",
    draft: "Monthly courier delivery report: 82% vs 74% overall.",
    context: "Hypothetical monthly delivery counts across weekday and weekend shifts.",
    a: "SwiftBox",
    b: "RapidRun",
    levels: two({ id: "weekday", label: "Weekday" }, { id: "weekend", label: "Weekend" }),
    countsA: [[44, 50], [38, 50]],
    countsB: [[40, 50], [34, 50]],
    metric: "delivery rate",
    metricKind: "rate",
    question: "Check the table: which courier had the higher on-time delivery share across all monthly orders? Cite the matching row.",
    claim: "Claim to check: 'Even though the shop only wants monthly overall on-time delivery share, the table counts alone cannot settle that summary.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    explanation: PRIVATE,
  }),
  build({
    id: "a3-trains",
    kind: "test",
    outlet: "Regional Rail Monitor",
    draft: "Monthly rail punctuality report: 87% vs 77% overall.",
    context: "Hypothetical monthly arrival counts. Service tier was logged before departure.",
    a: "Coastal Rail",
    b: "Valley Rail",
    levels: two({ id: "express", label: "Express runs" }, { id: "local", label: "Local runs" }),
    countsA: [[57, 75], [20, 25]],
    countsB: [[21, 25], [66, 75]],
    metric: "on-time rate",
    metricKind: "rate",
    question: "Check the table: which rail line had the higher on-time share across all service tiers? Cite the service tier where the overall leader had more runs.",
    claim: "Claim to check: 'Whichever rail line leads across all service tiers is guaranteed to help any single rider arrive on time.'",
    key: { comparison: "by_level", numbers: ["A.local", "B.local"], headline: 3, limitation: 0 },
    explanation: PRIVATE,
  }),
  build({
    id: "b1-treatments",
    kind: "test",
    outlet: "Regional Health Digest",
    draft: "Clinic patient recovery report: 80% vs 70% overall.",
    context: "Hypothetical clinic recovery counts. Baseline risk was recorded before care started.",
    a: "Treatment Alpha",
    b: "Treatment Beta",
    levels: two({ id: "low", label: "Low-risk patients" }, { id: "high", label: "High-risk patients" }),
    countsA: [[136, 160], [24, 40]],
    countsB: [[36, 40], [104, 160]],
    metric: "recovery rate",
    metricKind: "rate",
    question: "Check the table: which treatment had the higher recovery share across all risk tiers? Cite the risk tier where the overall leader had more patients.",
    claim: "Claim to check: 'Whichever treatment leads across all risk tiers is guaranteed to improve recovery odds of any single patient.'",
    key: { comparison: "by_level", numbers: ["A.low", "B.low"], headline: 3, limitation: 0 },
    explanation: PRIVATE,
  }),
  build({
    id: "b2-courses",
    kind: "test",
    outlet: "Campus Tech Ledger",
    draft: "Term online course report: 78% vs 70% overall.",
    context: "Hypothetical term completion counts across full-time and part-time tracks.",
    a: "Course North",
    b: "Course South",
    levels: two({ id: "full", label: "Full-time" }, { id: "part", label: "Part-time" }),
    countsA: [[57, 75], [48, 75]],
    countsB: [[63, 75], [54, 75]],
    metric: "completion rate",
    metricKind: "rate",
    question: "Check the table: which online course had the higher completion share across all enrolled learners? Cite the matching row.",
    claim: "Claim to check: 'Even though the coordinator only wants term-wide overall completion share, the table counts alone cannot settle that summary.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 1, limitation: 3 },
    explanation: PRIVATE,
  }),
  build({
    id: "b3-studios",
    kind: "test",
    outlet: "Skills Training Digest",
    draft: "Term workshop certification report: 79% vs 69% overall.",
    context: "Hypothetical term certification counts. Session slot was logged before the class started.",
    a: "North Studio",
    b: "South Studio",
    levels: two({ id: "evening", label: "Evening sessions" }, { id: "morning", label: "Morning sessions" }),
    countsA: [[120, 150], [38, 50]],
    countsB: [[36, 50], [102, 150]],
    metric: "certification rate",
    metricKind: "rate",
    question: "Check the table: which studio had the higher certification share across all session slots? Cite the session slot where the overall leader had more learners.",
    claim: "Claim to check: 'Whichever studio leads across all session slots is guaranteed to improve certification odds of any single learner.'",
    key: { comparison: "by_level", numbers: ["A.evening", "B.evening"], headline: 2, limitation: 0 },
    explanation: PRIVATE,
  }),
  build({
    id: "d1-colleges",
    kind: "test",
    outlet: "State Higher-Ed Monitor",
    draft: "Graduate job placement report: 80.0% vs 69.6% overall.",
    context: "Hypothetical 6-month job-placement counts. Degree field was declared years before graduation.",
    a: "Cedar College",
    b: "Maple College",
    levels: two({ id: "eng", label: "Engineering" }, { id: "hum", label: "Humanities" }),
    countsA: [[86, 100], [14, 25]],
    countsB: [[23, 25], [64, 100]],
    metric: "placement rate",
    metricKind: "rate",
    question: "Check the table: which college had the higher placement share across all degree fields? Cite the degree field where the overall leader had fewer graduates.",
    claim: "Claim to check: 'Whichever college leads across all degree fields is guaranteed to improve job odds of any single graduate.'",
    key: { comparison: "by_level", numbers: ["A.hum", "B.hum"], headline: 3, limitation: 0 },
    explanation: PRIVATE,
  }),
  build({
    id: "d2-assembly",
    kind: "test",
    outlet: "Manufacturing Daily",
    draft: "Weekly factory inspection report: 76% vs 68% overall.",
    context: "Hypothetical weekly inspection counts across standard and precision lines.",
    a: "Day Shift",
    b: "Night Shift",
    levels: two({ id: "std", label: "Standard units" }, { id: "prec", label: "Precision units" }),
    countsA: [[87, 100], [65, 100]],
    countsB: [[79, 100], [57, 100]],
    metric: "pass rate",
    metricKind: "rate",
    question: "Check the table: which factory shift had the higher inspection pass share across all checked units? Cite the matching row.",
    claim: "Claim to check: 'Even though the plant only wants weekly overall inspection pass share, the table counts alone cannot settle that summary.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 3 },
    explanation: PRIVATE,
  }),
  build({
    id: "d3-studyapp",
    kind: "test",
    outlet: "EdTech Evidence Brief",
    draft: "Blogger pitch: 'Control arm beat Study-app arm across both quiz-completion tiers.'",
    context: "200 students were randomly assigned before a certification exam. The app later nudged more quiz completion. A blogger then split results by that completion.",
    a: "Study-app arm",
    b: "Control arm",
    levels: two({ id: "high", label: "High completion" }, { id: "low", label: "Low completion" }),
    countsA: [[63, 90], [3, 10]],
    countsB: [[22, 30], [23, 70]],
    metric: "exam pass rate",
    metricKind: "rate",
    question: "Check the table: which assigned arm led on exam pass rate overall across the randomized trial? Cite the valid row to judge the trial.",
    claim: "Claim to check: 'Comparing arms within high-quiz and low-quiz rows gives a cleaner causal check than using overall trial counts.'",
    key: { comparison: "overall", numbers: ["A.overall", "B.overall"], headline: 0, limitation: 2 },
    explanation: PRIVATE,
  }),
];

const BY_ID = new Map(CASES.map((item) => [item.id, item]));

export function getPrivateCase(id: string): PrivateCase | null {
  return BY_ID.get(id) ?? null;
}

export function allPrivateCases(): readonly PrivateCase[] {
  return CASES;
}

export const FORM_CASES = {
  A: ["a1-airlines", "a2-couriers", "a3-trains"],
  B: ["b1-treatments", "b2-courses", "b3-studios"],
  D: ["d1-colleges", "d2-assembly", "d3-studyapp"],
} as const;

export const PRACTICE_CASES = ["main-coaching", "t1-hospitals", "t2-freethrows", "t3-tutoring"] as const;

export const HINTS: readonly { id: string; text: string }[] = [
  {
    id: "h1",
    text: "Look at the group sizes. Which program has far more people in the highest-performing group?",
  },
  {
    id: "h2",
    text: "In the original table, the top group succeeds more often than the lower groups. What happens to a program's combined rate when most of its cases sit in that top group?",
  },
  {
    id: "h3",
    text: "Inside one program, totals stay locked. What happens to each group's rate when a pass and a fail trade places across groups?",
  },
];

export const MOCK_INVITES: readonly string[] = Array.from({ length: 16 }, (_, index) => {
  const n = String(index + 1).padStart(2, "0");
  return `pilot-invite-${n}`;
});

export function isPrivateExplanation(text: string): boolean {
  return text === PRIVATE;
}
