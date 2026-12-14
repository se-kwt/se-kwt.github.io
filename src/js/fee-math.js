// Fee sums, shared by the build (src/_data/fees.js) and the fee finder (src/js/fees.js). Figures come from content/fees.json;
// the editor stores numbers, but anything typed as text is still added as a number.
export function quote(cls, busFee) {
  const instalments = [cls.first, cls.second, cls.third].map(Number);
  const tuition = instalments.reduce((sum, n) => sum + n, 0);
  const bus = Number(busFee) || 0;
  return { instalments, tuition, bus, total: tuition + bus };
}

// Every bus area on its own, alphabetically, with the fee and the index of the area group it belongs to.
export function busAreas(transport) {
  return transport
    .flatMap((group, i) => group.areas.map((area) => ({ area, fee: Number(group.fee), group: i })))
    // the editor preview tags words with invisible characters (admin/inline-edit.js); they must not change the order
    .sort((a, b) => a.area.replace(/[\ue100-\uf8ff]/g, "").localeCompare(b.area.replace(/[\ue100-\uf8ff]/g, "")));
}
