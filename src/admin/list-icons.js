/* Bulleted lists on inner pages: each point gets a ringed icon chosen from its words.
 * One copy for both renderers: eleventy.config.js imports it, and the editor preview loads it before preview.js.
 * Icons are the <symbol>s in src/assets/art/list-icons.svg. */
(function (global) {
  // First match wins, so the narrower phrases sit above the broader ones.
  var RULES = [
    // Classrooms has its own set, drawn large with nothing behind it
    ["room-board", /multimedia-enabled teaching/], ["room-feedback", /learning feedback/],
    ["room-resources", /curated digital resources/], ["room-layout", /student-centred layout/],
    // the Amenities cards (amenity.css), matched on the whole title
    ["pool-skill", /^a life skill$/], ["pool-fitness", /^fitness$/], ["pool-stamina", /^stamina$/],
    ["star", /^(annual day|skill|confidence)$/], ["trophy", /^award ceremonies$/], ["people", /^(training sessions|team spirit|working together)$/],
    ["flag", /^(competitions|leadership)$/], ["person", /^(coordination|balance)$/], ["shield", /^discipline$/], ["dumbbell", /^(strength|hard work)$/],
    ["blocks", /^motor skills$/], ["puzzle", /^taking turns$/], ["clock", /^waiting patiently$/], ["sprout", /^flexibility$/],
    ["eye", /^focus$/], ["bulb", /^(concentration|decision-making)$/], ["chat", /^communication$/], ["heart", /^sportsmanship$/], ["compass", /^strategy$/],
    ["chef", /kitchen|culinary/], ["bowl", /meals for/], ["drop", /hydration|water test/], ["cup", /cup of kindness/],
    ["sun", /affirmation/], ["gift", /joy of giving/], ["tools", /do it yourself|labour|life skills/], ["eye", /eye &|sensor/],
    ["send", /send us/], ["bus", /transport|\bbus\b|parking/], ["clock", /timings/], ["screen", /portal/], ["chart", /weekly tests/], ["cross", /health & wellness/], ["clock", /deadline|office hours|\d:\d\d/],
    ["book", /read the|^core:/], ["compass", /electives|choose the division|counselling and|stream counselling|mentor/],
    ["globe", /global|united nations/], ["door", /welcome|joining us/], ["people", /counselling team|names and roles/],
    ["coin", /fee (structure|payment)|non-refundable/], ["calendar", /calendar|april|september|dates can/],
    ["people", /pta|committee|council|parent association|personal &|medical staff|buddy|time with/],
    ["pin", /^address|campus visit|private visit|school tour|a walk/], ["cake", /birth certificate/], ["camera", /passport-size/], ["id", /passport|civil id|date of birth/],
    ["phone", /^phone|contact number|write or call|contact the school/], ["mail", /email|affiliation letter/],
    ["building", /structural|heritage|additional rooms/], ["shield", /fire and safety|monitors/],
    ["cross", /health card|clinic|first aid/], ["certificate", /certificate|licence|\bnoc\b|self-certification/],
    ["camera", /photograph|photography/], ["form", /admission forms|applications|student medical records/],
    ["trophy", /board results|athletics|full potential/], ["screen", /smart classroom|multimedia|digital|display board|online|workshops and talks/],
    ["ball", /^sport|soccer/], ["palette", /arts? (&|and)|^art\b/], ["dumbbell", /gymnasium/], ["waves", /swimming pool/],
    ["flask", /science|\blabs?\b/], ["robot", /robot/], ["leaf", /environment|earth day/], ["stairs", /transition/],
    ["person", /yoga|coordination|physical/], ["note", /music|dance/], ["heart", /volunteer|community service|mother|warmth|support|check-ups|medic.*health/],
    ["star", /beyond the classroom/], ["chat", /language|french|feedback|talks|expression|communication|debat|questions/],
    ["mic", /radio|assembl/], ["mask", /dramatic/], ["pen", /calligraphy|writing/], ["scissors", /embroidery/],
    ["blocks", /model making|foundation|flexible/], ["film", /film/], ["calculator", /math/], ["chart", /business|annual report|csr report/],
    ["flag", /national day|republic|student-led/], ["moon", /\beid\b/], ["cake", /birthday/], ["apple", /teacher/],
    ["balloon", /children/], ["bell", /updates/], ["pill", /medicine/], ["sprout", /comprehensive development/],
    ["cap", /graduation|academic|grade and curriculum/], ["puzzle", /\bplay\b/], ["bulb", /creativity|innovation/],
    ["book", /book|subject|learning|magazine|digest/], ["star", /confidence/]
  ];

  function plain(label) {
    return String(label)
      .replace(/<[^>]+>/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&rsquo;|&#8217;|’/g, "'")
      .replace(/&[a-z]+;/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // The icon for one point, or "" when no words match (the page then shows a star).
  function iconFor(label) {
    label = String(label || "").replace(/[\ue100-\uf8ff]/g, ""); // the editor preview's invisible word tags
    var text = plain(label).toLowerCase();
    for (var i = 0; i < RULES.length; i++) if (RULES[i][1].test(text)) return RULES[i][0];
    return "";
  }

  var LIST = /<ul(?: class="page-points")?>([\s\S]*?)<\/ul>/g;
  var ITEM = /<li(?: class="page-points__item")?>([\s\S]*?)<\/li>/g;

  // Rewrites every bulleted list in a piece of rendered HTML; numbered lists are left alone.
  function transform(markup) {
    return String(markup).replace(LIST, function (whole, inner) {
      var items = [];
      inner.replace(ITEM, function (li, label) { items.push(label.replace(/^\s*<p>|<\/p>\s*$/g, "").trim()); return li; });
      if (!items.length) return whole;
      // short points are set as titles; more than eight use small icons beside the words
      var titles = items.every(function (label) { return plain(label).length <= 40; });
      var classes = "page-icons " + (titles ? "page-icons--titles" : "page-icons--text") + (items.length > 8 ? " page-icons--many" : "");
      return '<ul class="' + classes + '">' + items.map(function (label) {
        return '<li class="page-icons__item"><span class="page-icons__disc" aria-hidden="true"><svg class="page-icons__icon"><use href="/assets/art/list-icons.svg#' +
          (iconFor(label) || "star") + '"></use></svg></span><span class="page-icons__label">' + label + "</span></li>";
      }).join("") + "</ul>";
    });
  }

  global.aiisListIcons = { iconFor: iconFor, transform: transform };
})(globalThis);
