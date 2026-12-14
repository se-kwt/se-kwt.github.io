import fs from "node:fs";
import { calendarView } from "../js/calendar-view.js";

export default () => calendarView(JSON.parse(fs.readFileSync("content/calendar.json", "utf8")));
