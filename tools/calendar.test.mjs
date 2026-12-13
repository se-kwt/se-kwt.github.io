// The dates behind the School Calendar page (src/js/calendar-math.js), used by the build and by the page in the browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CATEGORIES, tidyEvents, monthsBetween, monthGrid, dateLabel, longDate, dayCount, tipPosition, upcoming, startMonth } from "../src/js/calendar-math.js";

const ev = (title, start, end, extra) => ({ title, start, end, category: "event", ...extra });

test("events are put in date order, and a missing end date means one day", () => {
  const list = tidyEvents([ev("Later", "2026-12-14", ""), ev("Sooner", "2026-12-02")]);
  assert.deepEqual(list.map((e) => [e.title, e.start, e.end]), [["Sooner", "2026-12-02", "2026-12-02"], ["Later", "2026-12-14", "2026-12-14"]]);
});

test("a half-filled entry from the editor never breaks the page", () => {
  const list = tidyEvents([ev("", "2026-12-02"), ev("No date", ""), ev("Nonsense", "soon"), ev("Backwards", "2026-12-10", "2026-12-01"), null]);
  assert.deepEqual(list.map((e) => [e.title, e.end]), [["Backwards", "2026-12-10"]]);
});

test("a date saved with a time is read as that day", () => {
  assert.equal(tidyEvents([ev("A", "2026-12-02T00:00:00.000Z")])[0].start, "2026-12-02");
});

test("an unknown category is shown as an ordinary event", () => {
  assert.equal(tidyEvents([ev("A", "2026-12-02", "", { category: "zzz" })])[0].category, "event");
});

test("the months run without gaps from the first date to the last", () => {
  const events = tidyEvents([ev("Fee", "2026-11-01"), ev("Break", "2026-12-20", "2027-01-02")]);
  assert.deepEqual(monthsBetween(events, []), ["2026-11", "2026-12", "2027-01"]);
  assert.deepEqual(monthsBetween([], [{ start: "2027-02-01", end: "2027-03-30" }]), ["2027-02", "2027-03"]);
  assert.deepEqual(monthsBetween([], []), []);
});

test("December 2026 is laid out Sunday first, over five weeks", () => {
  const weeks = monthGrid("2026-12", []);
  assert.equal(weeks.length, 5);
  assert.ok(weeks.every((week) => week.length === 7));
  assert.deepEqual(weeks[0].map((d) => d && d.day), [null, null, 1, 2, 3, 4, 5]);
  assert.deepEqual(weeks[4].map((d) => d && d.day), [27, 28, 29, 30, 31, null, null]);
});

test("Friday and Saturday are marked as the weekend", () => {
  const week = monthGrid("2026-12", [])[1];
  assert.deepEqual(week.map((d) => d.weekend), [false, false, false, false, false, true, true]);
});

test("an event of several days sits on each of them", () => {
  const events = tidyEvents([ev("Break", "2026-12-30", "2027-01-02", { category: "vacation" })]);
  const on = (month) => monthGrid(month, events).flat().filter((d) => d && d.events.length).map((d) => d.day);
  assert.deepEqual(on("2026-12"), [30, 31]);
  assert.deepEqual(on("2027-01"), [1, 2]);
  assert.equal(monthGrid("2026-12", events).flat().find((d) => d && d.day === 31).off, true);
});

test("date labels name each month once", () => {
  assert.equal(dateLabel("2026-12-14", "2026-12-14"), "Dec 14");
  assert.equal(dateLabel("2026-12-10", "2026-12-12"), "Dec 10–12");
  assert.equal(dateLabel("2026-12-20", "2027-01-02"), "Dec 20 – Jan 2");
});

test("upcoming key dates: only those marked, still running or ahead, soonest first", () => {
  const events = tidyEvents([
    ev("Over", "2026-12-01", "", { key: true }),
    ev("Running", "2026-12-10", "2026-12-14", { key: true }),
    ev("Ordinary", "2026-12-15"),
    ev("Third", "2027-01-20", "", { key: true }),
    ev("Second", "2026-12-20", "", { key: true }),
    ev("Fourth", "2027-02-01", "", { key: true }),
  ]);
  assert.deepEqual(upcoming(events, "2026-12-13", 3).map((e) => e.title), ["Running", "Second", "Third"]);
});

test("the calendar opens on today's month, or the nearest month it has", () => {
  const months = ["2026-11", "2026-12", "2027-01"];
  assert.equal(startMonth(months, "2026-12-13"), "2026-12");
  assert.equal(startMonth(months, "2026-04-01"), "2026-11");
  assert.equal(startMonth(months, "2027-06-01"), "2027-01");
});

test("the editor offers exactly the categories the page can colour", () => {
  const config = fs.readFileSync("src/admin/config.yml", "utf8");
  const field = config.slice(config.indexOf("name: category"));
  const offered = [...field.slice(0, field.indexOf("]")).matchAll(/value: ([a-z]+)/g)].map((m) => m[1]);
  assert.deepEqual(offered, Object.keys(CATEGORIES));
  const css = fs.readFileSync("src/css/calendar.css", "utf8");
  for (const name of Object.keys(CATEGORIES)) assert.ok(css.includes(`.cal-cat--${name}`), name);
});

test("the popup spells the date out in full", () => {
  assert.equal(longDate("2026-12-14", "2026-12-14"), "Monday, 14 December 2026");
  assert.equal(longDate("2026-12-10", "2026-12-12"), "Thursday, 10 December – Saturday, 12 December 2026");
  assert.equal(longDate("2026-12-20", "2027-01-02"), "Sunday, 20 December 2026 – Saturday, 2 January 2027");
});

test("the popup says how many days a longer event runs", () => {
  assert.equal(dayCount("2026-12-14", "2026-12-14"), 1);
  assert.equal(dayCount("2026-12-10", "2026-12-12"), 3);
  assert.equal(dayCount("2026-12-20", "2027-01-02"), 14);
});

// rectangles as the browser gives them: the calendar starts 100px in, the card is 300 by 160
const calendarBox = { left: 100, top: 50, width: 1000, height: 700 };
const card = { width: 300, height: 160 };

test("the hover card sits centred above the event", () => {
  const at = tipPosition({ left: 500, top: 400, width: 120, height: 30 }, card, calendarBox, 100);
  assert.deepEqual(at, { left: 310, top: 180, below: false, arrow: 150 });
});

test("it drops under the event when there is no room above", () => {
  const at = tipPosition({ left: 500, top: 200, width: 120, height: 30 }, card, calendarBox, 100);
  assert.equal(at.below, true);
  assert.equal(at.top, 190);
});

test("at the edges it stays inside the calendar, still pointing at the event", () => {
  const first = tipPosition({ left: 105, top: 400, width: 100, height: 30 }, card, calendarBox, 100);
  assert.deepEqual([first.left, first.arrow], [0, 55]);
  const last = tipPosition({ left: 995, top: 400, width: 100, height: 30 }, card, calendarBox, 100);
  assert.deepEqual([last.left, last.arrow], [700, 245]);
});
