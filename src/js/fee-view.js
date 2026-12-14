import { quote, busAreas } from "./fee-math.js";

// The fee figures (content/fees.json) with the totals added, for page-fees.njk in the site build and the editor preview.
export function feesView(fees) {
  return {
    ...fees,
    classes: (fees.classes || []).map((cls) => ({ ...cls, ...quote(cls, 0) })),
    areas: busAreas(fees.transport || []),
  };
}
