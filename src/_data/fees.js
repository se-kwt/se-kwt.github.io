import fs from "node:fs";
import { feesView } from "../js/fee-view.js";

// The Fees & Schedules figures (content/fees.json, edited as "Admissions · Fee figures"). Totals are added here, never typed.
export default () => feesView(JSON.parse(fs.readFileSync("content/fees.json", "utf8")));
