import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const PORT = Number(process.env.E2E_PORT || 43210);
const BASE = `http://127.0.0.1:${PORT}`;
const GROUP = "test-group";
const ADMIN = "test-admin";
const ARTIFACTS = process.env.E2E_ARTIFACTS || "/opt/cursor/artifacts";
const CHROME = process.env.CHROME_PATH || "/usr/bin/google-chrome";

const PEOPLE = [
  { name: "Avery Chen", paid: true, start: 200, weeks: [196, 193.8, 191.6, 189.4, 187.2, 184.8] },
  { name: "Blake Ortiz", paid: true, start: 190, weeks: [188.1, 186.2, 184.3, 182.4, 180.5, 178.6] },
  { name: "Casey Nguyen", paid: true, start: 210, weeks: [208.9, 207.8, 206.7, 205.6, 204.5, 203.4] },
  { name: "Drew Patel", paid: true, start: 180, weeks: [181.2, 179.0, 176.8, 174.6, 172.4, 170.2] },
  { name: "Ellis Romero", paid: true, start: 220, weeks: [215.0, 212.4, 209.8, 207.2, 204.6, 202.0] },
  { name: "Finley Brooks", paid: true, start: 175, weeks: [null, 171.0, 169.0, 167.0, 165.0, 163.0] },
  { name: "Gray Wilson", paid: true, start: 205, weeks: [201.0, 198.5, 196.0, 193.5, 191.0, 188.5] },
  { name: "Harper Singh", paid: true, start: 185, weeks: [181.5, 179.6, 177.7, 175.8, 173.9, 172.0] },
  { name: "Indigo Walsh", paid: true, start: 195, weeks: [191.2, 189.0, 186.8, 184.6, 182.4, 180.2] },
  { name: "Jules Martin", paid: false, start: 188, weeks: [184.0, 181.5, 179.0, 176.5, 174.0, 171.5] },
];

// Ellis is late in week 2. Everyone else with a weight is on time.
const LATE = new Set(["Ellis Romero:2"]);

function roundPercent(value) {
  return Math.round(value * 10000) / 10000;
}
function formatPercent(value) {
  if (value == null) return "—";
  return `${value.toFixed(2)}%`;
}
function formatMoney(cents) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}
function weeklyPercent(start, previous, current) {
  if (start == null || previous == null || current == null || start <= 0) return null;
  return roundPercent(((previous - current) / start) * 100);
}
function lostMoreThanOne(start, previous, current) {
  if (start == null || previous == null || current == null || start <= 0) return false;
  const s = Math.round(start * 100);
  const p = Math.round(previous * 100);
  const c = Math.round(current * 100);
  return (p - c) * 100 > s;
}
function weightAt(person, week, throughWeek) {
  if (week === 0) return person.start;
  if (week > throughWeek) return null;
  return person.weeks[week - 1];
}
function onTimeAt(person, week, throughWeek) {
  if (week === 0) return true;
  if (week > throughWeek || person.weeks[week - 1] == null) return false;
  return !LATE.has(`${person.name}:${week}`);
}
function latestWeight(person, throughWeek) {
  for (let week = throughWeek; week >= 1; week -= 1) {
    if (person.weeks[week - 1] != null) return person.weeks[week - 1];
  }
  return person.start;
}
function qualifiesForWeek(person, week, throughWeek) {
  if (week < 1 || week > 4) return false;
  if (!person.paid) return false;
  if (!onTimeAt(person, week, throughWeek)) return false;
  return lostMoreThanOne(
    person.start,
    weightAt(person, week - 1, throughWeek),
    weightAt(person, week, throughWeek),
  );
}
function expectedBoard(throughWeek) {
  const rows = PEOPLE.map((person) => {
    const weeks = [1, 2, 3, 4, 5, 6].map((week) => {
      const percent = weeklyPercent(
        person.start,
        weightAt(person, week - 1, throughWeek),
        weightAt(person, week, throughWeek),
      );
      return { week, percent, display: formatPercent(percent), qualified: qualifiesForWeek(person, week, throughWeek) };
    });
    const latest = throughWeek === 0 ? person.start : latestWeight(person, throughWeek);
    const total = roundPercent(((person.start - latest) / person.start) * 100);
    return { name: person.name, total, totalDisplay: formatPercent(total), weeks };
  });
  rows.sort((a, b) => {
    if (b.total !== a.total) return b.total - a.total;
    return a.name.localeCompare(b.name);
  });
  let last = undefined;
  let lastRank = 0;
  return rows.map((row, index) => {
    const rank = row.total === last ? lastRank : index + 1;
    last = row.total;
    lastRank = rank;
    return { ...row, rank };
  });
}
function expectedQualifiers(week, throughWeek) {
  if (throughWeek < week) return [];
  return PEOPLE.filter((person) => {
    if (!person.paid) return false;
    if (!onTimeAt(person, week, throughWeek)) return false;
    return lostMoreThanOne(
      person.start,
      weightAt(person, week - 1, throughWeek),
      weightAt(person, week, throughWeek),
    );
  })
    .map((person) => person.name)
    .sort((a, b) => a.localeCompare(b));
}
function potFor(paidCount, feeCents = 2000) {
  const total = paidCount * feeCents;
  const weekly = Math.round(total * 0.1);
  return {
    total: formatMoney(total),
    weekly: formatMoney(weekly),
    grand: formatMoney(total - weekly * 4),
    paidCount,
  };
}

const failures = [];
function check(condition, message) {
  if (!condition) failures.push(message);
  console.log(`${condition ? "PASS" : "FAIL"} ${message}`);
}

async function waitForServer(child) {
  const started = Date.now();
  while (Date.now() - started < 30000) {
    if (child.exitCode != null) throw new Error("server exited before ready");
    try {
      const response = await fetch(`${BASE}/api/session`);
      if (response.ok) return;
    } catch {
      // still starting
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("server did not start");
}

function startServer(dataDir) {
  const child = spawn("npx", ["next", "start", "--port", String(PORT), "--hostname", "127.0.0.1"], {
    cwd: ROOT,
    env: {
      ...process.env,
      CHALLENGE_DATA_DIR: dataDir,
      CHALLENGE_VIEWER_CODE: GROUP,
      CHALLENGE_ADMIN_CODE: ADMIN,
      DATABASE_URL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  });
  child.stdout.on("data", (chunk) => process.stdout.write(chunk));
  child.stderr.on("data", (chunk) => process.stderr.write(chunk));
  return child;
}

async function stopServer(child) {
  if (!child || child.exitCode != null) return;
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {
        child.kill("SIGKILL");
      }
      resolve();
    }, 4000);
    child.on("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

function visible(locator) {
  return locator.filter({ visible: true });
}

async function login(page, password) {
  await visible(page.locator("#access-code")).fill(password);
  const signIn = visible(page.getByRole("button", { name: "Sign in" }));
  const unlock = visible(page.getByRole("button", { name: "Unlock" }));
  if (await signIn.count()) await signIn.click();
  else await unlock.click();
  await Promise.race([
    visible(page.locator("#access-code")).waitFor({ state: "hidden", timeout: 8000 }),
    visible(page.getByText("That password didn't work. Please try again.")).waitFor({ timeout: 8000 }),
  ]);
  await page.waitForLoadState("networkidle");
}

async function sessionCookie(context) {
  const cookies = await context.cookies();
  return cookies.find((cookie) => cookie.name === "wl_session") ?? null;
}

async function dashboardWithCookie(cookie) {
  return fetch(`${BASE}/api/dashboard`, {
    headers: cookie ? { cookie: `wl_session=${cookie.value}` } : {},
  });
}

async function logOut(page) {
  await visible(page.getByRole("button", { name: "Log out" })).click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 8000 });
  await page.getByRole("heading", { name: "Enter the password" }).waitFor();
}

async function openAdmin(page) {
  if (await visible(page.getByRole("link", { name: "Ref Panel" })).count()) {
    await visible(page.getByRole("link", { name: "Ref Panel" })).click();
  } else {
    await visible(page.getByRole("link", { name: "Ref login" })).first().click();
    await login(page, ADMIN);
  }
  await page.getByRole("heading", { name: "Participants and fees" }).waitFor();
}

async function addParticipants(page) {
  for (const person of PEOPLE) {
    await visible(page.getByPlaceholder("Participant name")).fill(person.name);
    const added = page.waitForResponse(
      (response) => response.url().includes("/api/admin/participants") && response.request().method() === "POST",
    );
    await visible(page.getByRole("button", { name: "Add participant" })).click();
    const response = await added;
    if (!response.ok()) throw new Error(`Could not add ${person.name}: ${response.status()} ${await response.text()}`);
    await visible(page.locator(`input[value="${person.name}"]`)).waitFor();
  }
  for (const person of PEOPLE) {
    if (!person.paid) continue;
    const row = page.locator("table").filter({ hasText: "Fee paid" }).locator("tbody tr").filter({
      has: page.locator(`input[value="${person.name}"]`),
    });
    const fee = row.locator('input[type="checkbox"]').first();
    if (!(await fee.isChecked())) {
      const saved = page.waitForResponse(
        (response) => response.url().includes("/api/admin/participants/") && response.request().method() === "PATCH",
      );
      await fee.click();
      const response = await saved;
      if (!response.ok()) throw new Error(`Could not mark ${person.name} paid: ${response.status()}`);
      let checked = false;
      for (let attempt = 0; attempt < 20; attempt += 1) {
        const current = page.locator("table").filter({ hasText: "Fee paid" }).locator("tbody tr").filter({
          has: page.locator(`input[value="${person.name}"]`),
        }).locator('input[type="checkbox"]').first();
        if (await current.isChecked()) {
          checked = true;
          break;
        }
        await page.waitForTimeout(100);
      }
      if (!checked) throw new Error(`${person.name} fee did not stay checked`);
    }
  }
}

async function enterWeek(page, week) {
  const section = page.locator("section").filter({ hasText: "Private weigh-in entry" });
  for (const person of PEOPLE) {
    const weight = week === 0 ? person.start : person.weeks[week - 1];
    if (weight == null) continue;
    const row = section.locator("table tbody tr").filter({ hasText: person.name });
    const input = row.locator("input").nth(week);
    await input.fill(String(weight));
    const saved = page.waitForResponse(
      (response) => response.url().includes("/api/admin/weigh-ins") && response.request().method() === "PUT",
    );
    await input.blur();
    const response = await saved;
    if (!response.ok()) throw new Error(`Could not save ${person.name} week ${week}: ${response.status()}`);
  }
  if (week > 0) {
    for (const person of PEOPLE) {
      if (!LATE.has(`${person.name}:${week}`)) continue;
      const row = page.locator("table").filter({ hasText: "Fee paid" }).locator("tbody tr").filter({
        has: page.locator(`input[value="${person.name}"]`),
      });
      const box = row.locator('input[type="checkbox"]').nth(week + 1);
      for (let attempt = 0; attempt < 20 && (await box.isDisabled()); attempt += 1) {
        await page.waitForTimeout(100);
      }
      if (await box.isChecked()) {
        const saved = page.waitForResponse(
          (response) => response.url().includes("/api/admin/weigh-ins") && response.request().method() === "PUT",
        );
        await box.click();
        const response = await saved;
        if (!response.ok()) throw new Error(`Could not mark ${person.name} week ${week} late`);
        let late = false;
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const current = page.locator("table").filter({ hasText: "Fee paid" }).locator("tbody tr").filter({
            has: page.locator(`input[value="${person.name}"]`),
          }).locator('input[type="checkbox"]').nth(week + 1);
          if (!(await current.isChecked())) {
            late = true;
            break;
          }
          await page.waitForTimeout(100);
        }
        if (!late) throw new Error(`${person.name} week ${week} stayed on time`);
      }
    }
  }
}

async function assertParticipantView(page, throughWeek, label) {
  const board = expectedBoard(throughWeek);
  const pot = potFor(PEOPLE.filter((person) => person.paid).length);
  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
  const text = await page.locator("body").innerText();
  check(text.includes(pot.total), `${label}: pot ${pot.total}`);
  check(text.includes(pot.weekly), `${label}: weekly prize ${pot.weekly}`);
  check(text.includes(pot.grand), `${label}: grand prize ${pot.grand}`);
  check(text.includes("Green means that person is in that week's drawing."), `${label}: badge explanation is shown`);
  check(!text.includes("Ref Panel"), `${label}: participant view hides Ref Panel`);
  check(!text.includes("Ref panel"), `${label}: participant view hides the ref panel`);
  check(!text.includes("Weekly Winners"), `${label}: participant nav has no Weekly Winners tab`);
  check(!text.includes("Share"), `${label}: participant nav has no Share tab`);
  check(!text.includes("Download % CSV"), `${label}: participant view hides CSV export`);
  check(!text.includes("Raw weights stay with the refs"), `${label}: participant page drops the raw-weights note`);
  check(!text.includes("Group challenge"), `${label}: participant page drops Group challenge`);
  check(!text.includes("Participant view"), `${label}: participant page drops the status box`);
  check(await page.getByRole("link", { name: "Leaderboard" }).count() > 0, `${label}: Leaderboard tab is visible`);
  check(await page.getByRole("link", { name: "Rules" }).count() > 0, `${label}: Rules tab is visible`);
  check(await page.getByRole("link", { name: "Ref login" }).count() > 0, `${label}: Ref login is visible`);
  check(await page.getByRole("button", { name: "Log out" }).count() > 0, `${label}: Log out stays available`);
  const badgeCount = await page.locator(".badge-qualify").filter({ visible: true }).count();
  const expectedBadges = board.reduce(
    (count, row) => count + row.weeks.filter((week) => week.qualified).length,
    0,
  );
  check(badgeCount === expectedBadges, `${label}: green badges match drawing qualification (${expectedBadges})`);
  for (const person of PEOPLE) {
    check(text.includes(person.name), `${label}: lists ${person.name}`);
  }
  for (const person of PEOPLE) {
    for (const weight of [person.start, ...person.weeks.filter((value) => value != null)]) {
      const token = String(weight);
      if (token.includes(".")) check(!text.includes(token), `${label}: hides raw weight ${token}`);
    }
  }
  for (const row of board) {
    check(text.includes(row.totalDisplay), `${label}: shows total ${row.totalDisplay} for ${row.name}`);
    for (const week of row.weeks) {
      if (week.week <= throughWeek && week.display !== "—") {
        check(text.includes(week.display), `${label}: shows ${row.name} week ${week.week} ${week.display}`);
      }
    }
  }
  const api = await page.request.get(`${BASE}/api/dashboard`);
  const payload = await api.json();
  check(api.ok(), `${label}: dashboard API ok`);
  check(JSON.stringify(payload).includes('"weight"') === false, `${label}: dashboard JSON has no weight field`);
  check(payload.leaderboard.length === PEOPLE.length, `${label}: dashboard lists all ${PEOPLE.length} participants`);
  for (const row of board) {
    const actual = payload.leaderboard.find((item) => item.name === row.name);
    check(actual?.rank === row.rank, `${label}: ${row.name} rank ${row.rank}`);
    check(actual?.totalDisplay === row.totalDisplay, `${label}: ${row.name} total ${row.totalDisplay}`);
    for (const week of row.weeks) {
      const cell = actual?.weeks.find((item) => item.week === week.week);
      check(cell?.display === week.display, `${label}: ${row.name} week ${week.week} ${week.display}`);
      check(cell?.qualified === week.qualified, `${label}: ${row.name} week ${week.week} badge ${week.qualified}`);
    }
  }
  check(payload.pot.totalDisplay === pot.total, `${label}: API pot`);
  check(payload.pot.grandPrizeDisplay === pot.grand, `${label}: API grand prize`);
  check(payload.pot.weeklyPrizeDisplay === pot.weekly, `${label}: API weekly prize`);
  for (const week of [1, 2, 3, 4]) {
    const names = expectedQualifiers(week, throughWeek);
    const drawing = payload.drawings.find((item) => item.week === week);
    check(
      JSON.stringify(drawing?.qualifiedNames ?? null) === JSON.stringify(names),
      `${label}: week ${week} qualifiers ${names.join(", ") || "none"}`,
    );
  }
  check(payload.drawings.every((drawing) => drawing.week >= 1 && drawing.week <= 4), `${label}: drawings only cover weeks 1-4`);

  await page.goto(`${BASE}/winners`, { waitUntil: "networkidle" });
  await page.waitForURL((url) => url.pathname === "/", { timeout: 8000 });
  const winners = await page.locator("section").filter({ has: page.getByRole("heading", { name: "Winners" }) }).innerText();
  check(winners.includes("Week 1"), `${label}: leaderboard shows week 1 winners`);
  check(winners.includes("Week 4"), `${label}: leaderboard shows week 4 winners`);
  check(!winners.includes("Week 5"), `${label}: winners block has no week 5 drawing`);
  check(winners.includes("Overall winner"), `${label}: leaderboard shows the overall winner`);

  await page.goto(`${BASE}/rules`, { waitUntil: "networkidle" });
  const rules = await page.locator("body").innerText();
  check(rules.includes("lost strictly more than 1%"), `${label}: rules mention the 1% drawing rule`);
  check(!rules.includes("Raw weights stay private"), `${label}: rules drop the raw-weights note`);

  await page.goto(`${BASE}/share`, { waitUntil: "networkidle" });
  await page.waitForURL((url) => url.pathname === "/", { timeout: 8000 });
  const share = await page.locator("body").innerText();
  check(share.includes("Leaderboard"), `${label}: old share link opens the leaderboard`);
  check(!share.includes("Export share PNG"), `${label}: participant view hides the PNG export`);
  check(!share.includes("Export share CSV"), `${label}: participant view hides the share CSV export`);
  for (const person of PEOPLE) check(share.includes(person.name), `${label}: redirected leaderboard lists ${person.name}`);

  const adminState = await page.request.get(`${BASE}/api/admin/state`);
  check(adminState.status() === 401 || adminState.status() === 403, `${label}: admin state blocked for participant`);
  const backup = await page.request.get(`${BASE}/api/admin/backup`);
  check(backup.status() === 401 || backup.status() === 403, `${label}: backup blocked for participant`);
  const csv = await page.request.get(`${BASE}/api/export/leaderboard`);
  check(csv.status() === 401 || csv.status() === 403, `${label}: csv export blocked for participant`);

  await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Ref panel" }).waitFor();
  const gate = await page.locator("body").innerText();
  check(gate.includes("Admin password"), `${label}: /admin asks for the admin password`);
  check(!gate.includes("Private weigh-in entry"), `${label}: /admin does not show weights to a participant`);

  await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
  await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
}

async function recordDrawings(page) {
  await openAdmin(page);
  for (const week of [1, 2, 3, 4]) {
    await visible(page.getByRole("button", { name: `Week ${week}` })).click();
    const eligible = expectedQualifiers(week, 6);
    const text = await page.locator("body").innerText();
    for (const name of eligible) check(text.includes(name), `drawing week ${week} lists ${name}`);
    await visible(page.getByRole("button", { name: /Run animated draw|Re-draw/ })).click();
    await visible(page.getByText(/pending /)).waitFor({ timeout: 8000 });
    await visible(page.getByRole("button", { name: "Record official winner" })).click();
    await page.waitForTimeout(400);
    const after = await page.locator("body").innerText();
    const winnerLine = after.split("Official winner:")[1]?.split("\n")[0] ?? "";
    const winner = winnerLine.replace("Not recorded", "").trim();
    check(eligible.includes(winner), `drawing week ${week} winner ${winner} was eligible`);
  }
}

async function main() {
  const dataDir = await mkdtemp(path.join(os.tmpdir(), "challenge-e2e-"));
  let server = startServer(dataDir);
  await waitForServer(server);
  const browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await context.newPage();

  try {
    // Rate limit uses a separate client key so the browser session is unaffected.
    for (let i = 0; i < 8; i += 1) {
      const response = await fetch(`${BASE}/api/unlock`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: BASE,
          "x-forwarded-for": "198.51.100.20",
        },
        body: JSON.stringify({ code: "wrong-password" }),
      });
      check(response.status === 401, `failed unlock ${i + 1} returns 401`);
    }
    const blocked = await fetch(`${BASE}/api/unlock`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: BASE,
        "x-forwarded-for": "198.51.100.20",
      },
      body: JSON.stringify({ code: GROUP }),
    });
    check(blocked.status === 429, "ninth attempt is rate limited");

    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Enter the password" }).waitFor();
    const loginText = await page.locator("body").innerText();
    check(loginText.includes("Password"), "first screen has one password field");
    check(await page.getByRole("button", { name: "Sign in" }).count() > 0, "first screen has a Sign in button");
    check((await page.locator("#access-code").count()) === 1, "first screen has one password box");
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: path.join(ARTIFACTS, "participant_login_phone.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.screenshot({ path: path.join(ARTIFACTS, "participant_login_desktop.png"), fullPage: true });

    await login(page, "wrong-password");
    check(
      (await page.locator("body").innerText()).includes("That password didn't work. Please try again."),
      "wrong password shows a friendly error",
    );

    await login(page, ADMIN);
    await page.waitForURL("**/admin", { timeout: 8000 });
    await page.getByRole("heading", { name: "Participants and fees" }).waitFor();
    check(page.url().includes("/admin"), "admin password on the first screen opens the ref panel");
    const adminChrome = await page.locator("body").innerText();
    check(adminChrome.includes("Ref access"), "admin header shows Ref access");
    check(/group challenge/i.test(adminChrome), "admin header keeps the original group challenge label");
    check(adminChrome.includes("Raw weights stay with the refs"), "admin header keeps the raw-weights note");
    check(await page.getByRole("link", { name: "Share" }).count() > 0, "admin navigation includes Share");
    check(await page.getByRole("link", { name: "Weekly Winners" }).count() > 0, "admin navigation includes Weekly Winners");
    check(await page.getByRole("link", { name: "Ref Panel" }).count() > 0, "admin navigation includes Ref Panel");
    check(await page.getByRole("button", { name: "Participant view" }).count() > 0, "admin header keeps Participant view");
    const adminCookie = await sessionCookie(context);
    const adminRemaining = (adminCookie?.expires ?? 0) - Date.now() / 1000;
    check(adminRemaining > 60 * 60 && adminRemaining < 2 * 24 * 60 * 60, "admin session is shorter than two days");

    await addParticipants(page);
    await enterWeek(page, 0);
    const adminText = await page.locator("body").innerText();
    for (const person of PEOPLE) check(adminText.includes(person.name), `admin list includes ${person.name}`);

    await logOut(page);
    await login(page, GROUP);
    await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
    const participantCookie = await sessionCookie(context);
    const participantRemaining = (participantCookie?.expires ?? 0) - Date.now() / 1000;
    check(participantRemaining > 40 * 24 * 60 * 60, "participant session lasts through the challenge");
    await assertParticipantView(page, 0, "after starting weights");

    for (const week of [1, 2, 3, 4, 5, 6]) {
      await visible(page.getByRole("link", { name: "Ref login" })).first().click();
      await login(page, ADMIN);
      await openAdmin(page);
      await enterWeek(page, week);
      await logOut(page);
      await login(page, GROUP);
      await assertParticipantView(page, week, `after week ${week}`);
      if (week === 3) {
        await page.setViewportSize({ width: 390, height: 844 });
        await assertParticipantView(page, 3, "week 3 phone");
        await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
        await page.screenshot({ path: path.join(ARTIFACTS, "e2e_participant_week3_phone.png"), fullPage: true });
        await page.screenshot({ path: path.join(ARTIFACTS, "participant_leaderboard_phone.png"), fullPage: true });
        await page.screenshot({ path: path.join(ARTIFACTS, "participant_leaderboard_phone_top.png") });
        await page.locator("header").screenshot({ path: path.join(ARTIFACTS, "participant_nav_phone.png") });
        await page.goto(`${BASE}/rules`, { waitUntil: "networkidle" });
        await page.screenshot({ path: path.join(ARTIFACTS, "participant_rules_phone.png"), fullPage: true });
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
        await page.screenshot({ path: path.join(ARTIFACTS, "e2e_participant_week3_desktop.png"), fullPage: true });
        await page.screenshot({ path: path.join(ARTIFACTS, "participant_leaderboard_desktop.png"), fullPage: true });
        await page.locator("header").screenshot({ path: path.join(ARTIFACTS, "participant_nav_desktop.png") });
        await page.goto(`${BASE}/rules`, { waitUntil: "networkidle" });
        await page.screenshot({ path: path.join(ARTIFACTS, "participant_rules_desktop.png"), fullPage: true });

        await visible(page.getByRole("link", { name: "Ref login" })).first().click();
        await login(page, ADMIN);
        await openAdmin(page);
        const refsInput = visible(page.locator("#weigh-in-refs"));
        const startInput = visible(page.locator("#challenge-start-date"));
        const cutoffInput = visible(page.locator("#cutoff-time"));
        const overrideInput = visible(page.locator("label").filter({ hasText: "Week 2 override" }).locator("input"));
        const feeForm = page.locator("form").filter({ has: page.getByRole("button", { name: "Save entry fee" }) });
        const feeInput = feeForm.locator("input");
        const feeStatus = feeForm.locator("xpath=following-sibling::p[1]");

        await feeInput.fill("0");
        await visible(page.getByRole("button", { name: "Save entry fee" })).click();
        await feeStatus.filter({ hasText: "Enter an entry fee between $1 and $500." }).waitFor({ timeout: 8000 });
        check(true, "invalid entry fee shows an error beside its save button");

        await refsInput.fill("Tereasa or Jordan");
        await startInput.fill("2027-01-06");
        await cutoffInput.fill("13:00");
        await overrideInput.fill("2027-01-21");
        await feeInput.fill("25");
        const refreshed = page.waitForResponse((response) => response.url().includes("/api/admin/state"));
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await refreshed;
        await page.waitForTimeout(300);
        check(
          (await refsInput.inputValue()) === "Tereasa or Jordan" &&
            (await startInput.inputValue()) === "2027-01-06" &&
            (await cutoffInput.inputValue()) === "13:00" &&
            (await overrideInput.inputValue()) === "2027-01-21" &&
            (await feeInput.inputValue()) === "25",
          "unsaved settings survive a background refresh",
        );

        for (const [index, label] of ["Save weigh-in refs", "Save schedule", "Save entry fee"].entries()) {
          await visible(page.getByRole("button", { name: label })).click();
          await page.getByRole("status").filter({ hasText: "Saved." }).nth(index).waitFor({ timeout: 8000 });
          check(true, `${label} confirms the save`);
          if (index === 0) check((await feeInput.inputValue()) === "25", "saving one setting keeps unsaved edits in the others");
        }

        await page.goto(`${BASE}/rules`, { waitUntil: "networkidle" });
        await page.getByRole("heading", { name: "Rules" }).waitFor();
        const adminRules = await page.locator("body").innerText();
        const adminFeeLine = await page.locator("ol li").nth(1).innerText();
        check(adminFeeLine.includes("The $25.00 entry fee is due before the first weigh-in."), "ref rules line 2 shows the updated fee");
        check(!adminFeeLine.includes("$20"), "ref rules line 2 drops the old $20 fee");
        check(adminRules.includes("The entry fee is $25.00"), "ref rules intro shows the updated fee");
        check(adminRules.includes("Tereasa or Jordan"), "ref rules show the updated weigh-in refs");
        check(adminRules.includes("Wednesday, Jan 6, 2027"), "ref rules show the updated start date");
        check(adminRules.includes("1:00 PM MT"), "ref rules show the updated cutoff");
        check(adminRules.includes("Thu, Jan 21, 2027"), "ref rules show the week 2 override date");
        check(adminRules.includes("on each scheduled date"), "ref rules word mixed weigh-in days from the override");
        check(!adminRules.includes("Weigh in each Wednesday"), "ref rules do not claim every week is Wednesday after the override");

        await logOut(page);
        await login(page, GROUP);
        await page.goto(`${BASE}/rules`, { waitUntil: "networkidle" });
        await page.getByRole("heading", { name: "Rules" }).waitFor();
        const rules = await page.locator("body").innerText();
        const feeLine = await page.locator("ol li").nth(1).innerText();
        check(feeLine.includes("The $25.00 entry fee is due before the first weigh-in."), "participant rules line 2 shows the updated fee");
        check(!feeLine.includes("$20"), "participant rules line 2 drops the old $20 fee");
        check(rules.includes("The entry fee is $25.00"), "participants see the updated fee in the rules intro");
        check(rules.includes("Tereasa or Jordan"), "participants see the updated weigh-in refs");
        check(rules.includes("Wednesday, Jan 6, 2027"), "participants see the updated start date");
        check(rules.includes("1:00 PM MT"), "participants see the updated cutoff");
        check(rules.includes("Thu, Jan 21, 2027"), "participants see the week 2 override date");
        check(rules.includes("on each scheduled date"), "participant rules word mixed weigh-in days from the override");
        check(rules.includes(potFor(9, 2500).weekly), "participant rules show the weekly prize from the updated fee");
        check(rules.includes(potFor(9, 2500).grand), "participant rules show the grand prize from the updated fee");

        await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
        await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
        const boardBefore = await page.locator("body").innerText();
        check(boardBefore.includes(`Pot ${potFor(9, 2500).total}`), "participant leaderboard shows the pot from the updated fee");

        await page.goto(`${BASE}/rules`, { waitUntil: "networkidle" });
        await page.getByRole("heading", { name: "Rules" }).waitFor();
        const adminContext = await browser.newContext({ viewport: { width: 1280, height: 900 } });
        const adminPage = await adminContext.newPage();
        await adminPage.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
        await login(adminPage, ADMIN);
        await adminPage.getByRole("heading", { name: "Participants and fees" }).waitFor();
        const feeSave = await adminPage.request.patch(`${BASE}/api/admin/settings`, {
          headers: { origin: BASE, "content-type": "application/json" },
          data: { entryFeeDollars: 30 },
        });
        check(feeSave.ok(), "admin can change the fee while a participant keeps Rules open");
        await page.bringToFront();
        await page.evaluate(() => {
          window.dispatchEvent(new Event("focus"));
          document.dispatchEvent(new Event("visibilitychange"));
        });
        const liveFeeLine = page.locator("ol li").nth(1);
        await liveFeeLine.filter({ hasText: "The $30.00 entry fee is due before the first weigh-in." }).waitFor({ timeout: 12000 });
        check((await liveFeeLine.innerText()).includes("The $30.00 entry fee is due before the first weigh-in."), "open participant Rules page updates line 2 after the fee changes");
        check(page.url().includes("/rules"), "participant stayed on Rules while line 2 updated");

        await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
        await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
        const feeRestore = await adminPage.request.patch(`${BASE}/api/admin/settings`, {
          headers: { origin: BASE, "content-type": "application/json" },
          data: { entryFeeDollars: 20 },
        });
        check(feeRestore.ok(), "admin can restore the $20 fee");
        await page.bringToFront();
        await page.evaluate(() => {
          window.dispatchEvent(new Event("focus"));
          document.dispatchEvent(new Event("visibilitychange"));
        });
        await page.getByText(`Pot ${potFor(9).total}`).waitFor({ timeout: 12000 });
        check((await page.locator("body").innerText()).includes(`Pot ${potFor(9).total}`), "open participant leaderboard updates the pot after the fee changes");

        const scheduleRestore = await adminPage.request.patch(`${BASE}/api/admin/settings`, {
          headers: { origin: BASE, "content-type": "application/json" },
          data: { startDate: "2027-01-06", cutoffTime: "12:00", weekDateOverrides: {} },
        });
        check(scheduleRestore.ok(), "admin can restore the cutoff and clear the week override");
        await adminContext.close();

        await logOut(page);
        await login(page, ADMIN);
        await page.getByRole("heading", { name: "Participants and fees" }).waitFor();
        check(page.url().includes("/admin"), "admin login still works after settings changes");
        const adminBeforeSwitch = await sessionCookie(context);
        await visible(page.getByRole("button", { name: "Participant view" })).click();
        await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
        await visible(page.getByRole("link", { name: "Ref login" })).first().waitFor();
        const switched = await page.locator("body").innerText();
        check(!switched.includes("Ref Panel"), "participant view drops admin rights");
        check(!switched.includes("Share"), "participant view hides the Share tab");
        check(!switched.includes("Weekly Winners"), "participant view hides Weekly Winners");
        check(switched.includes("Green means that person is in that week's drawing."), "participant view shows the simplified leaderboard");
        check(!switched.includes("Group challenge"), "participant view drops the admin header");
        const revokedAdmin = await dashboardWithCookie(adminBeforeSwitch);
        check(revokedAdmin.status === 401, "switching to participant view revokes the old admin session");
        const adminStateAfterSwitch = await fetch(`${BASE}/api/admin/state`, {
          headers: { cookie: `wl_session=${adminBeforeSwitch.value}` },
        });
        check(adminStateAfterSwitch.status === 401 || adminStateAfterSwitch.status === 403, "copied admin cookie cannot open the ref panel after the switch");
      }
    }

    await visible(page.getByRole("link", { name: "Ref login" })).first().click();
    await login(page, ADMIN);
    await recordDrawings(page);

    const backupResponse = await page.request.get(`${BASE}/api/admin/backup`);
    check(backupResponse.ok(), "admin can download the JSON backup");
    const backup = await backupResponse.json();
    check(backup.participants.length === PEOPLE.length, "backup contains every participant");
    check(JSON.stringify(backup).includes("196"), "backup includes private weights");
    const csvResponse = await page.request.get(`${BASE}/api/export/leaderboard`);
    const csv = await csvResponse.text();
    check(csvResponse.ok(), "admin can download the percent CSV");
    check(csv.includes("Avery Chen"), "CSV includes participant names");
    check(!csv.includes("196"), "CSV does not include raw weights");
    const adminCsv = await page.request.get(`${BASE}/api/admin/export`);
    const adminCsvText = await adminCsv.text();
    check(adminCsv.ok() && adminCsvText.includes("196"), "admin backup CSV includes weights");

    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    await page.getByRole("heading", { name: "Backup and exports" }).waitFor();
    const adminPanel = await page.locator("body").innerText();
    check(adminPanel.includes("Download leaderboard % CSV"), "ref panel keeps the leaderboard CSV export");
    check(adminPanel.includes("The share CSV has names and percentages only"), "ref panel export copy matches the original");
    check(!adminPanel.includes("Leaderboard snapshot"), "ref panel does not show the inline snapshot preview");
    check(!adminPanel.includes("Export leaderboard PNG"), "PNG export stays on the Share tab");
    await page.screenshot({ path: path.join(ARTIFACTS, "ref_panel_desktop.png"), fullPage: true });

    await page.goto(`${BASE}/share`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Export share PNG" }).waitFor();
    const shareText = await page.locator("body").innerText();
    check(shareText.includes("Names and percentages only"), "admin Share tab says percentages only");
    check(shareText.includes("Export share CSV"), "admin Share tab keeps the CSV export");
    check(!shareText.includes("196"), "admin Share tab hides raw weights");
    for (const person of PEOPLE) check(shareText.includes(person.name), `admin Share tab lists ${person.name}`);
    await page.screenshot({ path: path.join(ARTIFACTS, "admin_share_desktop.png"), fullPage: true });
    const downloadPromise = page.waitForEvent("download", { timeout: 15000 }).catch(() => null);
    await visible(page.getByRole("button", { name: "Export share PNG" })).click();
    const download = await downloadPromise;
    check(download?.suggestedFilename() === "challenge-share.png", "admin Share tab downloads the share PNG");

    await page.request.post(`${BASE}/api/admin/participants`, {
      headers: { "content-type": "application/json", origin: BASE },
      data: { name: "Temporary Person" },
    });
    const restore = await page.request.post(`${BASE}/api/admin/backup`, {
      headers: { "content-type": "application/json", origin: BASE },
      data: backup,
    });
    check(restore.ok(), "admin can restore the JSON backup");
    const restored = await (await page.request.get(`${BASE}/api/admin/state`)).json();
    check(restored.participants.length === PEOPLE.length, "backup restore removes the temporary participant");
    check(restored.participants.some((person) => person.name === "Avery Chen"), "backup restore keeps Avery Chen");

    await visible(page.getByRole("button", { name: "Participant view" })).click();
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.waitForURL((url) => url.pathname === "/", { timeout: 8000 });
    const finalWinners = await page.locator("section").filter({ has: page.getByRole("heading", { name: "Winners" }) }).innerText();
    const best = Math.max(
      ...PEOPLE.filter((person) => person.paid && person.weeks[5] != null && onTimeAt(person, 6, 6)).map((person) => {
        const latest = latestWeight(person, 6);
        return roundPercent(((person.start - latest) / person.start) * 100);
      }),
    );
    const winners = PEOPLE.filter((person) => {
      if (!person.paid || person.weeks[5] == null || !onTimeAt(person, 6, 6)) return false;
      return roundPercent(((person.start - latestWeight(person, 6)) / person.start) * 100) === best;
    }).map((person) => person.name);
    for (const name of winners) check(finalWinners.includes(name), `final winner ${name} is shown`);
    check(finalWinners.includes(potFor(9).grand), `grand prize ${potFor(9).grand} is shown`);
    check(!finalWinners.includes("Week 5"), "final winners block still has no week 5 drawing");
    check(finalWinners.includes("Overall winner"), "final leaderboard shows the overall winner");
    await page.screenshot({ path: path.join(ARTIFACTS, "e2e_participant_final_desktop.png"), fullPage: true });
    await page.screenshot({ path: path.join(ARTIFACTS, "participant_final_leaderboard_desktop.png"), fullPage: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await assertParticipantView(page, 6, "final phone");
    await page.goto(`${BASE}/`, { waitUntil: "networkidle" });
    await page.screenshot({ path: path.join(ARTIFACTS, "e2e_participant_final_phone.png"), fullPage: true });
    await page.screenshot({ path: path.join(ARTIFACTS, "participant_final_leaderboard_phone.png"), fullPage: true });
    await page.screenshot({ path: path.join(ARTIFACTS, "participant_final_leaderboard_phone_top.png") });
    await page.setViewportSize({ width: 1280, height: 900 });

    // Role switching, reload, back button, and server restart.
    for (let i = 0; i < 4; i += 1) {
      await logOut(page);
      await login(page, GROUP);
      await visible(page.getByRole("link", { name: "Ref login" })).first().click();
      await login(page, ADMIN);
      await visible(page.getByRole("button", { name: "Participant view" })).click();
      await page.waitForURL((url) => url.pathname === "/", { timeout: 8000 });
      await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
      check(new URL(page.url()).pathname === "/", `role switch ${i + 1} lands on the participant leaderboard`);
    }
    await page.reload({ waitUntil: "networkidle" });
    const keptSession = await page.getByRole("heading", { name: "Leaderboard" }).waitFor({ timeout: 8000 }).then(() => true, () => false);
    check(keptSession, "reload keeps the participant session");

    const other = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const otherPage = await other.newPage();
    await otherPage.goto(BASE, { waitUntil: "networkidle" });
    await login(otherPage, GROUP);
    await otherPage.getByRole("heading", { name: "Leaderboard" }).waitFor();
    const copied = await sessionCookie(context);
    await logOut(page);
    const reused = await dashboardWithCookie(copied);
    check(reused.status === 401, "logout revokes a copied participant cookie");
    await otherPage.reload({ waitUntil: "networkidle" });
    check(await otherPage.getByRole("heading", { name: "Leaderboard" }).count() > 0, "logout does not sign out another person with the same password");
    await other.close();

    await page.goBack({ waitUntil: "networkidle" });
    await page.waitForTimeout(500);
    const afterBack = await page.locator("body").innerText();
    check(afterBack.includes("Enter the password") || afterBack.includes("Password"), "back button after logout does not restore a private session");

    await login(page, ADMIN);
    await stopServer(server);
    server = startServer(dataDir);
    await waitForServer(server);
    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    const afterRestart = await page.locator("body").innerText();
    check(afterRestart.includes("Participants and fees"), "admin session survives a server restart");
    await logOut(page);
    await login(page, GROUP);
    await page.getByRole("heading", { name: "Leaderboard" }).waitFor();
    check((await page.locator("body").innerText()).includes("Avery Chen"), "challenge data survives a server restart");

    // Group password must not open admin.
    await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    await login(page, GROUP);
    check((await page.locator("body").innerText()).includes("That password didn't work. Please try again."), "group password cannot open the ref panel");
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
    console.error(error);
  } finally {
    await browser.close();
    await stopServer(server);
    await rm(dataDir, { recursive: true, force: true });
  }

  const report = failures.length === 0 ? "ALL CHECKS PASSED" : `FAILED ${failures.length}\n${failures.join("\n")}`;
  await writeFile(path.join(ARTIFACTS, "e2e-challenge-report.txt"), `${report}\n`);
  console.log(report);
  if (failures.length) process.exit(1);
}

await main();
