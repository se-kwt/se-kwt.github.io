import fs from "node:fs";
import { quote, busAreas } from "../js/fee-math.js";

// The Fees & Schedules figures (content/fees.json, edited as "Admissions · Fee figures"). Totals are added here, never typed.
export default () => {
  const fees = JSON.parse(fs.readFileSync("content/fees.json", "utf8"));
  return {
    ...fees,
    classes: fees.classes.map((cls) => ({ ...cls, ...quote(cls, 0) })),
    areas: busAreas(fees.transport),
  };
};
