// The sums behind the Fees & Schedules page (src/js/fee-math.js), used by the build and by the fee finder in the browser.
import { test } from "node:test";
import assert from "node:assert/strict";
import { quote, busAreas } from "../src/js/fee-math.js";
import fs from "node:fs";
import { feesView } from "../src/js/fee-view.js";

const grade = { first: 240, second: 230, third: 230 };

test("a year without the bus is the three tuition instalments", () => {
  assert.deepEqual(quote(grade, 0), { instalments: [240, 230, 230], tuition: 700, bus: 0, total: 700 });
});

test("the bus fee for the year is added to the total, not to the instalments", () => {
  assert.deepEqual(quote(grade, 170), { instalments: [240, 230, 230], tuition: 700, bus: 170, total: 870 });
});

test("figures typed as text in the editor still add up as numbers", () => {
  assert.equal(quote({ first: "195", second: "190", third: "190" }, "120").total, 695);
});

test("every bus area is listed once, in alphabetical order, with its area group's fee", () => {
  const transport = [{ fee: 120, areas: ["Jleeb", "Abbasiya"] }, { fee: 230, areas: ["Fintas"] }];
  assert.deepEqual(busAreas(transport), [
    { area: "Abbasiya", fee: 120, group: 0 },
    { area: "Fintas", fee: 230, group: 1 },
    { area: "Jleeb", fee: 120, group: 0 },
  ]);
});

test("IGCSE appears only once it has classes, numbered on from the CBSE ones", () => {
  const cbse = { instalmentDates: ["1 April"], classes: [{ name: "LKG", ...grade }, { name: "UKG", ...grade }] };
  assert.deepEqual(feesView(cbse).curricula.map((c) => c.name), ["CBSE"]);
  assert.deepEqual(feesView({ ...cbse, igcse: { classes: [] } }).curricula.map((c) => c.name), ["CBSE"]);
  const both = feesView({ ...cbse, igcse: { instalmentDates: ["1 September"], classes: [{ name: "Year 1", first: 3, second: 2, third: 1 }] } });
  assert.deepEqual(both.curricula.map((c) => c.name), ["CBSE", "IGCSE"]);
  assert.equal(both.curricula[1].classes[0].index, 2);
  assert.equal(both.curricula[1].classes[0].total, 6);
});

// A bare stand-in for the parts of the page fees.js touches, enough to run init() and change the choices.
function fakePage() {
  globalThis.window = { location: { hash: "" }, addEventListener: () => {} };
  const el = (dataset = {}) => {
    const classes = new Set();
    return { dataset, textContent: "", hidden: true, classes, classList: { toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)) } };
  };
  const radio = { value: "0", dataset: { name: "LKG", first: "195", second: "190", third: "190", note: "" } };
  const options = [{ value: "0", textContent: "No school bus", dataset: {} }, { value: "170", textContent: "Khaitan", dataset: { group: "1" } }];
  const select = { options, selectedIndex: 0 };
  const rows = [el({ class: "0" }), el({ class: "1" })];
  const cards = [el({ group: "0" }), el({ group: "1" })];
  const parts = {};
  let change;
  const form = { querySelector: (s) => (s.includes("fee-curriculum") ? null : radio), addEventListener: (type, fn) => { if (type === "change") change = fn; } };
  const instalments = [el(), el(), el()];
  const root = {
    hidden: true,
    querySelector: (s) => (s === "form" ? form : s === "select" ? select : (parts[s] ||= el())),
    querySelectorAll: () => instalments,
  };
  globalThis.document = { querySelector: (s) => (s.includes("tabs") ? null : root), querySelectorAll: (s) => (s.includes("bus") ? cards : rows) };
  const chosen = (list) => list.map((item) => item.classes.has("is-chosen"));
  return { root, select, rows, cards, chosen, change: () => change(), text: (key) => parts[`[data-fee="${key}"]`].textContent };
}

test("choosing no school bus marks no bus area", async () => {
  const { init } = await import("../src/js/fees.js");
  const page = fakePage();
  init();
  assert.equal(page.root.hidden, false);
  assert.deepEqual(page.chosen(page.cards), [false, false]);
  assert.deepEqual(page.chosen(page.rows), [true, false]);
});

test("choosing an area marks its card only and adds its fee", async () => {
  const { init } = await import("../src/js/fees.js");
  const page = fakePage();
  init();
  page.select.selectedIndex = 1;
  page.change();
  assert.deepEqual(page.chosen(page.cards), [false, true]);
  assert.equal(page.text("total"), "KD 745");
  assert.equal(page.text("area"), "Bus from Khaitan");
});

test("the fee tabs show one panel at a time and open the one named in the address", async () => {
  const { init } = await import("../src/js/fees.js");
  const panels = { cbse: {}, igcse: {} };
  const handlers = {};
  const tabs = Object.keys(panels).map((id) => {
    const attrs = { "aria-controls": id };
    const tab = { attrs, getAttribute: (k) => attrs[k], setAttribute: (k, v) => { attrs[k] = v; }, closest: () => tab };
    return tab;
  });
  const list = { hidden: true, querySelectorAll: () => tabs, addEventListener: (type, fn) => { handlers[type] = fn; } };
  globalThis.document = { querySelector: (s) => (s.includes("tabs") ? list : null), getElementById: (id) => panels[id] };
  globalThis.window = { location: { hash: "#igcse" }, addEventListener: () => {} };
  init();
  assert.equal(list.hidden, false);
  assert.deepEqual([panels.cbse.hidden, panels.igcse.hidden], [true, false]);
  handlers.click({ target: tabs[0] });
  assert.deepEqual([panels.cbse.hidden, panels.igcse.hidden], [false, true]);
  assert.equal(tabs[0].attrs["aria-selected"], "true");
});

test("each bus fee is the sum of its three instalments", () => {
  const { transport } = JSON.parse(fs.readFileSync("content/fees.json", "utf8"));
  for (const group of transport) assert.equal(group.instalments.reduce((sum, n) => sum + n, 0), group.fee, `KD ${group.fee}`);
});
