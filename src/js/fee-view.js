import { quote, busAreas } from "./fee-math.js";

// The fee figures (content/fees.json) with the totals added, for page-fees.njk in the site build and the editor preview.
export function feesView(fees) {
  // CBSE is the figures at the top level; IGCSE is optional and appears only once it has classes.
  // `index` numbers the classes across both, so the finder can mark the matching table row.
  let index = 0;
  const curricula = [["cbse", "CBSE", fees], ["igcse", "IGCSE", fees.igcse || {}]]
    .map(([key, name, set]) => ({
      key,
      name,
      instalmentDates: set.instalmentDates || [],
      tuitionText: set.tuitionText,
      notIncluded: set.notIncluded || [],
      classes: (set.classes || []).map((cls) => ({ ...cls, ...quote(cls, 0), index: index++ })),
    }))
    .filter((curriculum) => curriculum.key === "cbse" || curriculum.classes.length);
  return { ...fees, curricula, areas: busAreas(fees.transport || []) };
}
