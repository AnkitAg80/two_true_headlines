import { LIMITATIONS } from "../options";

type Story = {
  question: string;
  row: string;
  claim: string;
  title: string;
  guide: string;
  nouns: { pass: string; fail: string };
  together?: string;
  separate?: string;
};

// Public stories only. Private assessment stories are never bundled.
export const gameQuestions: Record<string, Story> = {
  "t1-hospitals": {
    title: "Hospital Y reports higher survival overall",
    guide: "Mild and Severe describe how sick patients were when they arrived. Combined means all patients together. Open the breakdown to see both groups.",
    nouns: { pass: "survived", fail: "died" },
    question: "Which hospital had a higher survival rate for both mild and severe patients?",
    together: "All patients together",
    separate: "Mild patients separately from severe patients",
    row: "Find the hospital with the higher Combined percentage. At that hospital, were there more mild or severe patients? Look at the number after the slash for each group.",
    claim: "A reader says, “Switching to the hospital that leads in both groups will always improve a patient’s chances of survival.”",
  },
  "l1-2-buses": {
    title: "Green Line reports more on-time trips this week",
    guide: "Peak hours are busy times. Off-peak hours are quieter times. Open the breakdown to compare them.",
    nouns: { pass: "on time", fail: "late" },
    question: "Which bus line was on time more often during both busy and quiet hours?",
    together: "All trips together",
    separate: "Peak and off-peak trips separately",
    row: "When were the on-time percentages lower for both bus lines? Pick that row.",
    claim: "A reader says, “We can’t use this table to tell how often each line was on time this week.”",
  },
  "l1-3-shelters": {
    title: "Oakwood reports a higher adoption rate overall",
    guide: "The shelters counted adoptions over 30 days. Open the breakdown to see young and adult pets. The number after the slash is the group size.",
    nouns: { pass: "adopted", fail: "not adopted" },
    question: "Which shelter found homes for a higher percentage of pets in both age groups?",
    together: "All pets together",
    separate: "Young and adult pets separately",
    row: "Find the shelter with the higher Combined percentage. Which age group had fewer pets at that shelter?",
    claim: "A reader says, “Moving any pet to the shelter that leads in both age groups will get it adopted faster.”",
  },
  "main-coaching": {
    title: "Centre B reports a higher overall pass rate",
    guide: "Students took a test before classes began. Strong and Weak describe how they started, not how they did on the final exam.",
    nouns: { pass: "passed", fail: "failed" },
    together: "All students together",
    separate: "Strong and weak starters separately",
    question: "After your swaps, which centre had a higher pass rate for both strong and weak starters?",
    row: "Which row shows the students who started with weaker skills?",
    claim: "A reader says, “Every student would have a better chance of passing if they switched to the centre that leads in both groups.”",
  },
  "l2-2-clinics": {
    title: "Oakridge reports a higher recovery rate overall",
    guide: "Patients were grouped by their risk before treatment. The percentage shows how many in each group recovered.",
    nouns: { pass: "recovered", fail: "did not recover" },
    together: "All patients together",
    separate: "Low-risk and high-risk patients separately",
    question: "After your swaps, which clinic had a higher recovery rate for both low-risk and high-risk patients?",
    row: "Which row shows the patients who arrived with a lower risk?",
    claim: "Moving any patient to the clinic that leads in both groups will improve their chances of recovery.",
  },
  "l2-3-bootcamps": {
    title: "DevWorks reports a higher job placement rate overall",
    guide: "The table shows who found a job after training. Students started as beginners or already had coding experience.",
    nouns: { pass: "found jobs", fail: "no job" },
    together: "All graduates together",
    separate: "Beginners and experienced students separately",
    question: "At which bootcamp was the job placement rate higher for both beginners and experienced students?",
    row: "Which row shows students who started without experience?",
    claim: "Every applicant would have better job prospects at the bootcamp that leads in both groups.",
  },
  "l3-1-schools": {
    title: "Meadowbrook reports a higher overall pass rate",
    guide: "Students started at three skill levels. The percentages show how many passed the final exam.",
    nouns: { pass: "passed", fail: "failed" },
    question: "Which school had the higher pass rate at every starting skill level?",
    row: "Which row shows students who started in the middle of the class?",
    claim: "Switching to the leading school would improve every student’s chance of passing.",
  },
  "l3-2-tutors": {
    title: "BrightPath reports a higher overall pass rate",
    guide: "Students took a skills test before tutoring. Each row shows final exam results for a different starting level.",
    nouns: { pass: "passed", fail: "failed" },
    question: "Which tutoring service had the higher pass rate at every starting skill level?",
    row: "Which row shows the students with the highest scores before tutoring?",
    claim: "Switching to the leading service would raise every student’s exam score.",
  },
  "l3-3-hospitals": {
    title: "Southbay reports higher survival overall",
    guide: "Patients arrived with mild, moderate or severe illness. Compare the percentage who survived.",
    nouns: { pass: "survived", fail: "died" },
    question: "Which hospital had the higher survival rate at every level of illness?",
    row: "Which row shows patients who were the sickest when they arrived?",
    claim: "Sending any new patient to the leading hospital would improve their chances of survival.",
  },
  "t2-freethrows": {
    title: "Player P claims the season lead in free throws",
    guide: "The season includes home and away games. Each fraction shows shots made out of shots attempted.",
    nouns: { pass: "made", fail: "missed" },
    question: "Which player made more free throws over the entire season?",
    row: "Which row covers home and away games together?",
    claim: "The recorded counts alone cannot tell us who made more free throws this season.",
  },
  "t3-tutoring": {
    title: "Students without tutoring led at both attendance levels",
    guide: "Students were randomly assigned to tutoring or no tutoring. Tutoring increased attendance at review sessions. The rows group students by that later attendance.",
    nouns: { pass: "passed", fail: "failed" },
    question: "Did a higher percentage of students pass the exam in the tutoring group or the group without tutoring?",
    row: "Which row compares the students as they were originally assigned?",
    claim: "Comparing students with similar attendance gives a fairer test of the tutoring program than comparing the original groups.",
  },
  "l4-3-districts": {
    title: "Graduation rates differ by ten percentage points",
    guide: "Each district needs a graduation figure for its diploma budget. Seniors follow either the honors or the general track.",
    nouns: { pass: "graduated", fail: "did not graduate" },
    question: "For the district-wide diploma budget, which district had the higher graduation rate among all seniors?",
    row: "Which row covers everyone included in that budget?",
    claim: "The district with the higher overall graduation rate must also lead in both academic tracks.",
  },
  "l5-1-batteries": {
    title: "VoltCore reports a higher overall pass rate",
    guide: "Batteries were tested five years after installation. The climate was recorded before installation.",
    nouns: { pass: "passed", fail: "failed" },
    question: "Which battery brand had the higher five-year pass rate in every climate zone?",
    row: "For the brand with the higher overall pass rate, which climate zone had fewer batteries?",
    claim: "The brand that leads in every climate zone guarantees any owner five years of battery life.",
  },
  "l5-2-libraries": {
    title: "Library branches report a gap in on-time returns",
    guide: "The monthly report covers print books and media. Each loan counts once.",
    nouns: { pass: "on time", fail: "late" },
    question: "Which branch had the higher on-time return rate for the month’s loans?",
    row: "Which row covers all loans in the report?",
    claim: "We need more than these counts to work out the monthly on-time return rate.",
  },
  "l5-3-reminders": {
    title: "Patients without reminders led in both confirmation groups",
    guide: "Patients were randomly assigned to receive a text reminder or no reminder. Reminders increased online confirmations. The trial measured checkup attendance.",
    nouns: { pass: "attended", fail: "missed" },
    question: "Which randomly assigned group had the higher checkup attendance rate in the trial?",
    row: "Which row compares the groups as the trial originally assigned them?",
    claim: "Comparing patients by confirmation status gives a better estimate of the reminder’s effect than comparing the original trial groups.",
  },
};

// Match public labels, never shuffled positions or answer tokens.
const plainReasons = new Map([
  [LIMITATIONS[0], "Group results can’t guarantee what will happen in a single case."],
  [LIMITATIONS[1], "Larger groups have more influence on the overall percentage."],
  [LIMITATIONS[2], "Splitting people by what they did after a trial started can make the comparison unfair."],
  [LIMITATIONS[3], "The totals are enough to report what happened during this period."],
]);

export function plainReason(label: string) {
  return plainReasons.get(label) ?? label;
}

export function plainHeadline(label: string, programs: { A: string; B: string }) {
  return label.replace(/^([AB]) had the higher /, (_, side: "A" | "B") =>
    programs[side].replace(/ arm$/, " group") + " had the higher "
  ).replace("had the higher made free-throw total", "made more free throws")
    .replace("higher delivery rate", "higher on-time delivery rate")
    .replace("higher return rate", "higher on-time return rate")
    .replace("higher placement rate", "higher job placement rate")
    .replace("when combined.", "overall.");
}

export function plainHint(hint: string) {
  if (hint.startsWith("Look at the group sizes.")) return "Compare the numbers after the slash in the top row. Which column has more people in that row?";
  if (hint.startsWith("In the original table,")) return "The top row started with higher percentages. How does having more people in that row affect the overall result?";
  if (hint.startsWith("Inside one program,")) return "Try a swap and watch both rows. Which percentage goes up? Which goes down? Use Undo to go back.";
  return hint;
}

// The test text arrives with the current case. Never infer a choice or look up a private case ID.
export function studyPrompts(question: string) {
  const [main, instruction] = question.split("? Cite ");
  if (!main || !instruction) return { question, row: "Which row gives the numbers the question asks for?" };
  return {
    question: main.replace(/^Check the table: which /, "Which ")
      .replace("assigned arm led on", "group had the higher")
      .replace(" share across all ", " rate across all ")
      .replace(" tiers", " groups") + "?",
    row: "Choose " + instruction
      .replace("the matching row.", "the row that answers the main question.")
      .replace("the valid row to judge the trial.", "the row that compares the original trial groups.")
      .replace("tier where the overall leader", "group where the overall winner"),
  };
}
