import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWeeks,
  challengeRules,
  cutoffPassed,
  DEFAULT_WEIGH_IN_REFS,
  defaultSchedule,
  formatPercent,
  nextWeighIn,
  participantTotalPercent,
  potBreakdown,
  qualifiesForDrawing,
  weeklyPercentLost,
  weeklyPercents,
  type ParticipantRecord,
} from "./challenge";
import { buildPublicDashboard, findForbiddenPublicKeys, leaderboardCsv } from "./public";

test("weekly percent uses previous week over starting weight", () => {
  assert.equal(weeklyPercentLost(200, 200, 196), 2);
  assert.equal(weeklyPercentLost(200, 196, 194), 1);
  assert.equal(weeklyPercentLost(180, 180, 178.2), 1);
  assert.equal(weeklyPercentLost(200, 200, null), null);
  assert.equal(formatPercent(null), "—");
});

test("missing weeks never become 100 percent or divide by zero", () => {
  const person: ParticipantRecord = {
    id: "1",
    name: "Alex",
    feePaid: true,
    weighIns: [{ week: 0, weight: 180, onTime: true }],
  };
  assert.deepEqual(weeklyPercents(person), [null, null, null, null, null, null]);
  assert.equal(participantTotalPercent(person), 0);
});

test("drawing qualification requires paid, on-time, and more than 1 percent", () => {
  const base: ParticipantRecord = {
    id: "1",
    name: "Alex",
    feePaid: true,
    weighIns: [
      { week: 0, weight: 200, onTime: true },
      { week: 1, weight: 197.9, onTime: true },
    ],
  };
  assert.equal(qualifiesForDrawing(base, 1), true);
  assert.equal(qualifiesForDrawing({ ...base, feePaid: false }, 1), false);
  assert.equal(
    qualifiesForDrawing(
      { ...base, weighIns: [base.weighIns[0], { week: 1, weight: 198, onTime: true }] },
      1,
    ),
    false,
  );
  assert.equal(
    qualifiesForDrawing(
      { ...base, weighIns: [base.weighIns[0], { week: 1, weight: 197.9, onTime: false }] },
      1,
    ),
    false,
  );
  assert.equal(
    qualifiesForDrawing(
      {
        ...base,
        weighIns: [
          { week: 0, weight: 180, onTime: true },
          { week: 1, weight: 178.2, onTime: true },
        ],
      },
      1,
    ),
    false,
  );
});

test("pot splits 10 percent weekly and 60 percent overall", () => {
  const pot = potBreakdown(5, 2000);
  assert.equal(pot.totalCents, 10000);
  assert.equal(pot.weeklyPrizeCents, 1000);
  assert.equal(pot.grandPrizeCents, 6000);
});

test("public dashboard never includes raw weights", () => {
  const dashboard = buildPublicDashboard({
    entryFeeCents: 2000,
    drawings: [],
    participants: [
      {
        id: "1",
        name: "Alex",
        feePaid: true,
        weighIns: [
          { week: 0, weight: 200, onTime: true },
          { week: 1, weight: 196, onTime: true },
        ],
      },
    ],
  });
  assert.deepEqual(findForbiddenPublicKeys(dashboard), []);
  assert.equal(JSON.stringify(dashboard).includes("200"), false);
  assert.equal(JSON.stringify(dashboard).includes("196"), false);
  assert.equal(dashboard.leaderboard[0]?.weeks[0]?.display, "2.00%");
  assert.equal(dashboard.leaderboard[0]?.weeks[0]?.qualified, true);
  assert.match(leaderboardCsv(dashboard), /Alex/);
  assert.match(leaderboardCsv(dashboard), /Tue, Jan 12, 2027/);
  assert.equal(leaderboardCsv(dashboard).includes("200"), false);
});

test("green badge qualification matches the weekly drawing rules", () => {
  const dashboard = buildPublicDashboard({
    entryFeeCents: 2000,
    drawings: [],
    participants: [
      {
        id: "1",
        name: "Paid",
        feePaid: true,
        weighIns: [
          { week: 0, weight: 200, onTime: true },
          { week: 1, weight: 196, onTime: true },
          { week: 5, weight: 190, onTime: true },
        ],
      },
      {
        id: "2",
        name: "Unpaid",
        feePaid: false,
        weighIns: [
          { week: 0, weight: 200, onTime: true },
          { week: 1, weight: 196, onTime: true },
        ],
      },
      {
        id: "3",
        name: "Late",
        feePaid: true,
        weighIns: [
          { week: 0, weight: 200, onTime: true },
          { week: 1, weight: 196, onTime: false },
        ],
      },
    ],
  });
  const paid = dashboard.leaderboard.find((row) => row.name === "Paid");
  const unpaid = dashboard.leaderboard.find((row) => row.name === "Unpaid");
  const late = dashboard.leaderboard.find((row) => row.name === "Late");
  assert.equal(paid?.weeks[0]?.qualified, true);
  assert.equal(paid?.weeks[4]?.qualified, false);
  assert.equal(unpaid?.weeks[0]?.qualified, false);
  assert.equal(late?.weeks[0]?.qualified, false);
});

test("rules name the configured weigh-in refs", () => {
  assert.equal(
    challengeRules()[2],
    "Weigh in each Tuesday by 12:00 PM MT with Tereasa or Leslie",
  );
  assert.equal(
    challengeRules("Tereasa or Jordan")[2],
    "Weigh in each Tuesday by 12:00 PM MT with Tereasa or Jordan",
  );
  assert.deepEqual(
    buildWeeks().map((week) => week.date),
    ["2027-01-05", "2027-01-12", "2027-01-19", "2027-01-26", "2027-02-02", "2027-02-09", "2027-02-16"],
  );
  assert.equal(
    buildWeeks({ ...defaultSchedule(), weekDateOverrides: { 2: "2027-01-20" } })[2]?.date,
    "2027-01-20",
  );
  assert.equal(challengeRules().some((rule) => rule.includes("Tereasa or Leslie")), true);
});

test("rules line 2 uses the saved entry fee", () => {
  assert.equal(
    challengeRules()[1],
    "The entry fee is due before the first weigh-in. The fee is $20.00 and can be updated by a ref.",
  );
  assert.equal(
    challengeRules(DEFAULT_WEIGH_IN_REFS, defaultSchedule(), 2500)[1],
    "The entry fee is due before the first weigh-in. The fee is $25.00 and can be updated by a ref.",
  );
  assert.equal(challengeRules()[1].includes("$20 and"), false);
  const dashboard = buildPublicDashboard({
    entryFeeCents: 3500,
    drawings: [],
    participants: [],
  });
  assert.equal(
    dashboard.rules[1],
    "The entry fee is due before the first weigh-in. The fee is $35.00 and can be updated by a ref.",
  );
  assert.equal(dashboard.pot.entryFeeDisplay, "$35.00");
});

test("rules follow saved dates, cutoff, and week overrides", () => {
  const shifted = challengeRules("Tereasa or Jordan", {
    startDate: "2027-01-06",
    cutoffTime: "13:00",
    weekDateOverrides: {},
  }, 2500);
  assert.equal(shifted[0], "The challenge runs from Wednesday, Jan 6, 2027 through Wednesday, Feb 17, 2027.");
  assert.equal(shifted[2], "Weigh in each Wednesday by 1:00 PM MT with Tereasa or Jordan");
  assert.equal(shifted[4], "Starting weight is recorded on Wed, Jan 6, 2027.");
  assert.equal(shifted[6].includes("1:00 PM MT"), true);

  const sameDayOverride = challengeRules(DEFAULT_WEIGH_IN_REFS, {
    ...defaultSchedule(),
    weekDateOverrides: { 2: "2027-02-23" },
  });
  assert.equal(
    sameDayOverride[2],
    "Weigh in each Tuesday by 12:00 PM MT with Tereasa or Leslie. Dates: Tue, Jan 5, 2027; Tue, Jan 12, 2027; Tue, Feb 23, 2027; Tue, Jan 26, 2027; Tue, Feb 2, 2027; Tue, Feb 9, 2027; Tue, Feb 16, 2027",
  );

  const mixedDays = challengeRules(DEFAULT_WEIGH_IN_REFS, {
    ...defaultSchedule(),
    weekDateOverrides: { 2: "2027-01-21" },
  });
  assert.equal(mixedDays[2].startsWith("Weigh in by 12:00 PM MT with Tereasa or Leslie on each scheduled date:"), true);
  assert.equal(mixedDays[2].includes("Thu, Jan 21, 2027"), true);
  assert.equal(mixedDays[2].includes("Weigh in each Tuesday"), false);
});

test("next weigh-in uses Mountain Time noon cutoffs", () => {
  const beforeStart = new Date("2027-01-05T18:00:00.000Z"); // 11:00 AM MT
  assert.equal(cutoffPassed("2027-01-05", beforeStart), false);
  assert.equal(nextWeighIn(beforeStart).week?.week, 0);
  const afterNoon = new Date("2027-01-05T19:01:00.000Z"); // 12:01 PM MT
  assert.equal(cutoffPassed("2027-01-05", afterNoon), true);
  assert.equal(nextWeighIn(afterNoon).week?.week, 1);
  assert.equal(cutoffPassed("2027-01-05", afterNoon, "13:00"), false);
  assert.equal(nextWeighIn(beforeStart).cutoffLabel, "Tue, Jan 5, 2027 · 12:00 PM MT");
});
