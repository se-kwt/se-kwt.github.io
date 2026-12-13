import fs from "node:fs";
import { CATEGORIES, tidyEvents, monthsBetween, monthGrid, monthTitle, dateLabel, longDate, dayCount, upcoming, startMonth, isoDate } from "../js/calendar-math.js";

// The School Calendar's dates (content/calendar.json, edited as "School Life · Calendar dates"), laid out for page-calendar.njk.
// Every month is built into the page; src/js/calendar.js shows one at a time and moves "upcoming" on with the visitor's date.
export default () => {
  const data = JSON.parse(fs.readFileSync("content/calendar.json", "utf8"));
  // `id` ties everything that can be clicked to the event's details in the popup
  const events = tidyEvents(data.events).map((e, id) => ({
    ...e, id, label: dateLabel(e.start, e.end), when: longDate(e.start, e.end), days: dayCount(e.start, e.end), kind: CATEGORIES[e.category],
  }));
  const terms = (data.terms || []).filter((t) => t && t.name);
  const today = isoDate();
  const keys = monthsBetween(events, terms);
  const months = keys.map((key) => ({
    key,
    title: monthTitle(key),
    weeks: monthGrid(key, events),
    events: events.filter((e) => e.start.slice(0, 7) <= key && e.end.slice(0, 7) >= key),
    starting: events.filter((e) => e.start.slice(0, 7) === key),
  }));
  const next = new Set(upcoming(events, today, 3));
  return {
    events,
    upcomingHeading: data.upcomingHeading || "Upcoming key dates",
    months,
    start: startMonth(keys, today),
    startTitle: keys.length ? monthTitle(startMonth(keys, today)) : "",
    cards: events.filter((e) => e.key).map((e) => ({ ...e, shown: next.has(e) })),
    hasUpcoming: next.size > 0,
    terms: terms.map((t) => {
      const start = String(t.start || "").slice(0, 10);
      const end = String(t.end || "").slice(0, 10);
      const known = Boolean(start && end);
      return { name: t.name, label: known ? dateLabel(start, end) : "", events: known ? events.filter((e) => e.start <= end && e.end >= start) : [] };
    }),
  };
};
