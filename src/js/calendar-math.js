// The School Calendar's dates, shared by the build (src/_data/calendar.js) and the page (src/js/calendar.js).
// Dates are "YYYY-MM-DD" text throughout: they sort as text, and no time zone can move them a day.

// The kinds of date the editor can choose. Keys match the "Kind" list in src/admin/config.yml and the colours in src/css/calendar.css.
export const CATEGORIES = {
  exam: "Tests & exams",
  event: "School events",
  celebration: "Celebrations",
  activity: "Fairs & activities",
  meeting: "Meetings & briefings",
  holiday: "Holidays",
  vacation: "Vacation",
  fee: "Fee dates",
};

// days the school is closed: their squares are tinted
const OFF = new Set(["holiday", "vacation"]);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const day = (value) => {
  const text = String(value || "").slice(0, 10);
  return /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(text) ? text : "";
};

// What the editor typed, made safe: entries with no title or start date are left out.
export function tidyEvents(list) {
  return (list || [])
    .filter((e) => e && e.title && day(e.start))
    .map((e) => {
      const start = day(e.start);
      const end = day(e.end) > start ? day(e.end) : start;
      return { ...e, start, end, category: CATEGORIES[e.category] ? e.category : "event", key: Boolean(e.key) };
    })
    .sort((a, b) => a.start.localeCompare(b.start) || a.title.localeCompare(b.title));
}

export function monthTitle(month) {
  return `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;
}

export function monthsBetween(events, terms) {
  const dates = [...events, ...(terms || [])].flatMap((e) => [day(e.start), day(e.end)]).filter(Boolean).sort();
  if (!dates.length) return [];
  const months = [];
  let [year, month] = dates[0].split("-").map(Number);
  const last = dates[dates.length - 1].slice(0, 7);
  for (;;) {
    const key = `${year}-${String(month).padStart(2, "0")}`;
    months.push(key);
    if (key >= last || months.length >= 36) return months; // a mistyped year must not build hundreds of months
    if (++month > 12) { month = 1; year += 1; }
  }
}

// One month as weeks of seven, Sunday first; the squares outside the month are null. Friday and Saturday are Kuwait's weekend.
export function monthGrid(month, events) {
  const [year, number] = month.split("-").map(Number);
  const lead = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const squares = Array(lead).fill(null);
  for (let d = 1; d <= length; d++) {
    const date = `${month}-${String(d).padStart(2, "0")}`;
    const here = events.filter((e) => e.start <= date && e.end >= date);
    const weekday = (lead + d - 1) % 7;
    squares.push({ date, day: d, weekend: weekday >= 5, off: here.some((e) => OFF.has(e.category)), events: here });
  }
  while (squares.length % 7) squares.push(null);
  return Array.from({ length: squares.length / 7 }, (_, i) => squares.slice(i * 7, i * 7 + 7));
}

export function dateLabel(start, end) {
  const short = (date) => `${MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3)} ${Number(date.slice(8, 10))}`;
  if (!end || end === start) return short(start);
  if (start.slice(0, 7) === end.slice(0, 7)) return `${short(start)}–${Number(end.slice(8, 10))}`;
  return `${short(start)} – ${short(end)}`;
}

// "Thursday, 10 December – Saturday, 12 December 2026": the year is said once unless the event runs into the next one.
export function longDate(start, end) {
  const spell = (date) => `${WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]}, ${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
  const year = (date) => date.slice(0, 4);
  if (!end || end === start) return `${spell(start)} ${year(start)}`;
  return `${spell(start)}${year(start) === year(end) ? "" : ` ${year(start)}`} – ${spell(end)} ${year(end)}`;
}

export function dayCount(start, end) {
  return Math.round((Date.parse(end || start) - Date.parse(start)) / 86400000) + 1;
}

// Where the hover card goes, measured from the calendar's corner: centred over the event, under it when the card would run into
// the header (`headroom`, from the top of the screen). `arrow` is how far along the card its pointer sits.
export function tipPosition(anchor, tip, box, headroom) {
  const gap = 10;
  const centre = anchor.left + anchor.width / 2 - box.left;
  const left = Math.round(Math.min(Math.max(centre - tip.width / 2, 0), box.width - tip.width));
  const below = anchor.top - tip.height - gap < headroom;
  const top = Math.round((below ? anchor.top + anchor.height + gap : anchor.top - tip.height - gap) - box.top);
  return { left, top, below, arrow: Math.round(Math.min(Math.max(centre - left, 16), tip.width - 16)) };
}

export function upcoming(events, today, count) {
  return events.filter((e) => e.key && e.end >= today).slice(0, count);
}

export function startMonth(months, today) {
  const now = today.slice(0, 7);
  return months.find((m) => m >= now) || months[months.length - 1] || "";
}

// the visitor's (or the build machine's) calendar date
export function isoDate(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
