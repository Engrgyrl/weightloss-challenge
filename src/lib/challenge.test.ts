import assert from "node:assert/strict";
import test from "node:test";
import {
  buildWeeks,
  challengeRules,
  cutoffPassed,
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
