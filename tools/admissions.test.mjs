import { test } from "node:test";
import assert from "node:assert/strict";
import { progress, init } from "../src/js/admissions.js";
import { enquiryMail, init as startEnquiry } from "../src/js/enquiry.js";

test("the documents tracker says how far a parent has got", () => {
  assert.deepEqual(progress(0, 6), { share: 0, complete: false, message: "Tick what you already have." });
  assert.deepEqual(progress(4, 6), { share: 4 / 6, complete: false, message: "2 more to go." });
  assert.deepEqual(progress(5, 6).message, "1 more to go.");
  assert.deepEqual(progress(6, 6), { share: 1, complete: true, message: "All set. You are ready to register." });
});

// a stand-in for the few parts of the page the tracker touches
function page(saved) {
  const listeners = {};
  const on = (name) => (type, fn) => { listeners[`${name}:${type}`] = fn; };
  const boxes = ["Health card", "Birth certificate copy"].map((value) => ({ value, checked: false }));
  const style = {};
  const message = { textContent: "" };
  const reset = { hidden: true, addEventListener: on("reset") };
  const root = {
    classList: { list: new Set(), toggle(c, on) { on ? this.list.add(c) : this.list.delete(c); } },
    style: { setProperty: (k, v) => { style[k] = v; } },
    querySelectorAll: () => boxes,
    querySelector: (s) => (s === "[data-docs-message]" ? message : reset),
    addEventListener: on("root"),
  };
  const store = new Map(saved ? [["aiis-documents", JSON.stringify(saved)]] : []);
  globalThis.document = { querySelector: (s) => (s === "[data-docs]" ? root : null) };
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  return { boxes, style, message, reset, root, store, fire: (key) => listeners[key]() };
}

test("ticking a document updates the tracker and is remembered; Start again clears it", () => {
  const p = page();
  init();
  p.boxes[0].checked = true;
  p.fire("root:change");
  assert.equal(p.style["--done"], 0.5);
  assert.equal(p.message.textContent, "1 more to go.");
  assert.equal(p.reset.hidden, false);
  assert.deepEqual(JSON.parse(p.store.get("aiis-documents")), ["Health card"]);
  p.fire("reset:click");
  assert.equal(p.boxes[0].checked, false);
  assert.equal(p.reset.hidden, true);
  assert.equal(p.style["--done"], 0);
});

test("a returning parent finds their ticks, and a full set is marked complete", () => {
  const p = page(["Health card", "Birth certificate copy"]);
  init();
  assert.deepEqual(p.boxes.map((b) => b.checked), [true, true]);
  assert.ok(p.root.classList.list.has("is-complete"));
});

const FILLED = { child: "Sara & Ali", dob: "2019-03-05", current: "UKG", grade: "Grade 1", curriculum: "CBSE", parent: "Meera", phone: "+965 5000 0000", email: "meera@example.com", message: "" };

test("the enquiry becomes an email to the admissions office, in plain words", () => {
  const mail = enquiryMail(FILLED, "info@aiiskwt.com");
  assert.equal(mail.subject, "Admission enquiry: Grade 1, CBSE");
  for (const line of ["Child's name: Sara & Ali", "Date of birth: 5 March 2019", "Current grade: UKG", "Applying for: Grade 1", "Curriculum: CBSE", "Parent's name: Meera", "Phone: +965 5000 0000", "Email: meera@example.com"]) assert.ok(mail.body.includes(line), line);
  assert.doesNotMatch(mail.body, /Question:/); // nothing asked, nothing added
  assert.ok(mail.href.startsWith("mailto:info@aiiskwt.com?subject="));
  assert.equal(decodeURIComponent(mail.href.split("&body=")[1]), mail.body);
  assert.match(enquiryMail({ ...FILLED, message: "Is there a bus?" }, "x@y.z").body, /Question: Is there a bus\?/);
});

// a stand-in for the few parts of the form the script touches
function form() {
  const listeners = {};
  const field = (name, value, extra) => ({ name, value, valid: true, checked: false, reported: 0, checkValidity() { return this.valid; }, reportValidity() { this.reported += 1; return this.valid; }, focus() {}, ...extra });
  const fields = Object.entries(FILLED).map(([name, value]) => field(name, value, name === "curriculum" ? { type: "radio", checked: true } : {}));
  const steps = [fields.slice(0, 3), fields.slice(3, 5), fields.slice(5)].map((own) => ({ hidden: false, querySelectorAll: () => own }));
  const dots = steps.map(() => ({ attrs: {}, classList: { toggle() {} }, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } }));
  const parts = { "[data-done]": { hidden: true, focus() {} }, "[data-mail]": { href: "" }, "[data-steps]": { hidden: false }, "[data-copied]": { textContent: "" } };
  const root = {
    dataset: { to: "info@aiiskwt.com" }, classList: { add() {} },
    querySelectorAll: (s) => (s === "fieldset[data-step]" ? steps : dots),
    querySelector: (s) => parts[s],
    addEventListener: (type, fn) => { listeners[type] = fn; },
    reset() {},
  };
  globalThis.document = { querySelector: (s) => (s === "[data-enquiry]" ? root : null) };
  globalThis.window = { location: { href: "" } };
  const click = (name) => listeners.click({ target: { closest: (s) => (s === `[data-${name}]` ? {} : null) } });
  const submit = () => listeners.submit({ preventDefault() {} });
  return { fields, steps, dots, parts, click, submit };
}

test("the form moves on only when a step is filled in, and ends by opening the email", () => {
  const f = form();
  startEnquiry();
  assert.deepEqual(f.steps.map((s) => s.hidden), [false, true, true]);
  f.fields[0].valid = false;
  f.click("next");
  assert.equal(f.fields[0].reported, 1);
  assert.deepEqual(f.steps.map((s) => s.hidden), [false, true, true]);
  f.fields[0].valid = true;
  f.submit(); // Enter on an earlier step means "next", not "send"
  assert.deepEqual(f.steps.map((s) => s.hidden), [true, false, true]);
  assert.equal(window.location.href, "");
  f.click("back");
  assert.deepEqual(f.steps.map((s) => s.hidden), [false, true, true]);
  f.click("next");
  f.click("next");
  assert.equal(f.dots[2].attrs["aria-current"], "step");
  f.submit();
  assert.ok(window.location.href.startsWith("mailto:info@aiiskwt.com?subject=Admission%20enquiry"));
  assert.equal(f.parts["[data-mail]"].href, window.location.href);
  assert.equal(f.parts["[data-done]"].hidden, false);
  assert.equal(f.parts["[data-steps]"].hidden, true);
  f.click("restart");
  assert.equal(f.parts["[data-done]"].hidden, true);
  assert.deepEqual(f.steps.map((s) => s.hidden), [false, true, true]);
});
