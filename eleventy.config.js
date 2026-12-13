import fs from "node:fs";
import path from "node:path";
import MarkdownIt from "markdown-it";
import "./src/admin/list-icons.js";

// Inner-page content lives in `content/pages/*.md` — a plain directory Decap
// CMS edits directly, outside Eleventy's "src" input dir. `src/_data/innerPages.js`
// reads those files fresh on every build and `src/inner-pages.njk` paginates over
// them, so `npm run dev` picks up edits to them just like the content/*.json files.
const PAGES_DIR = "content/pages";

// `html: true` lets inner-page content author raw HTML (e.g. the literal
// `<br>` the Chairman's Message sign-off needs); `typographer: true` turns
// plain straight quotes/dashes typed by a content editor into their
// typographic Unicode equivalents (smart quotes, em/en dashes) so markdown
// source can stay plain ASCII.
const markdownIt = new MarkdownIt({ html: true, typographer: true });

// markdown-it decodes named HTML entities (and its own typographer output)
// to literal Unicode characters, per the CommonMark spec. The hand-built
// baseline site instead uses the literal named-entity text everywhere
// (`&rsquo;`, `&mdash;`, etc.) — re-encode the common typographic
// characters back to that form so migrated content stays byte-identical to
// the baseline. Extend this map if a later inner page needs an entity not
// yet covered here.
const TYPOGRAPHIC_ENTITIES = {
  "‘": "&lsquo;",
  "’": "&rsquo;",
  "“": "&ldquo;",
  "”": "&rdquo;",
  "–": "&ndash;",
  "—": "&mdash;",
  " ": "&nbsp;",
  "©": "&copy;",
  "→": "&rarr;",
  "·": "&middot;",
};
const TYPOGRAPHIC_ENTITIES_RE = new RegExp(`[${Object.keys(TYPOGRAPHIC_ENTITIES).join("")}]`, "g");

function reencodeTypographicEntities(html) {
  return html.replace(TYPOGRAPHIC_ENTITIES_RE, (ch) => TYPOGRAPHIC_ENTITIES[ch]);
}

// Minimal HTML-escaping shared by the `hl`/`words` filters below. They must
// do their own escaping (rather than relying on Nunjucks autoescape) because
// every call site applies `| safe` to the filter's return value, trusting it
// already escaped any plain text it emits.
const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const HTML_ESCAPE_RE = /[&<>"']/g;
function escapeHtml(str) {
  return String(str).replace(HTML_ESCAPE_RE, (ch) => HTML_ESCAPES[ch]);
}

// Inner pages: which photo goes in the title band and which stays under the intro. An editor's Banner photo (heroImage) always
// takes the band. Without one, the page's first photo moves there when it is wide enough to fill it (3:1 and 1200px or more).
export function pageArt(heroImage, firstPhoto, sizeOf) {
  if (heroImage && heroImage.src) return { banner: heroImage.src, photo: firstPhoto && firstPhoto.src !== heroImage.src ? firstPhoto : null };
  const size = firstPhoto ? sizeOf(firstPhoto.src) : null;
  if (size && size.w >= 1200 && size.w / size.h >= 3) return { banner: firstPhoto.src, photo: null };
  return { banner: "", photo: firstPhoto || null };
}

export default function (eleventyConfig) {
  eleventyConfig.addPassthroughCopy("src/css");
  eleventyConfig.addPassthroughCopy("src/js");
  eleventyConfig.addPassthroughCopy("src/assets");
  eleventyConfig.addPassthroughCopy("src/admin");
  // The Decap preview renders markdown with the same library as the build.
  eleventyConfig.addPassthroughCopy({ "node_modules/markdown-it/dist/markdown-it.min.js": "admin/vendor/markdown-it.min.js" });
  // PDF.js draws the report book on the CSR page (js/report.js loads it from here, only when the book is near the screen).
  for (const [from, to] of [["legacy/build/pdf.min.mjs", "pdf.min.mjs"], ["legacy/build/pdf.worker.min.mjs", "pdf.worker.min.mjs"],
    ["cmaps", "cmaps"], ["standard_fonts", "standard_fonts"]]) {
    eleventyConfig.addPassthroughCopy({ [`node_modules/pdfjs-dist/${from}`]: `js/vendor/pdfjs/${to}` });
  }
  // src/assets contains plain-prose *.md documentation files (asset
  // provenance notes, not content pages) that would otherwise be picked up
  // and rendered as Nunjucks/Markdown templates since they live under the
  // Eleventy input directory. Keep them as passthrough-copied static files.
  eleventyConfig.ignores.add("src/assets/**/*.md");

  // Exposes the shared `escapeHtml` helper above as a filter, for call sites
  // that build an attribute value from plain editor-entered text (e.g. an
  // image's `alt`) under this project's `| escapeHtml | safe` convention:
  // escape first, then mark safe, same as the `hl`/`words` filters below.
  eleventyConfig.addFilter("escapeHtml", escapeHtml);

  // Block-level markdown -> HTML, for a `richtext` content block's `body`.
  eleventyConfig.addFilter("markdown", (str) => {
    if (str === null || str === undefined) return "";
    return reencodeTypographicEntities(markdownIt.render(String(str)));
  });

  // Inline-only markdown -> HTML (no wrapping <p>), for short strings such
  // as a page's `title`/`crumbLabel`/`lead` that need the same smart-quote
  // and ampersand handling as richtext but must never gain a block wrapper.
  eleventyConfig.addFilter("iconLists", (markup) => globalThis.aiisListIcons.transform(markup));

  eleventyConfig.addFilter("markdownInline", (str) => {
    if (str === null || str === undefined) return "";
    return reencodeTypographicEntities(markdownIt.renderInline(String(str)));
  });

  // Highlights a sub-phrase within a sentence, for prose like the homepage
  // promise headings ("...so your child can ==discover== who they want to
  // ==become==."). `input` is a plain string an editor can type with no
  // HTML knowledge: text is split on `==...==` pairs, every literal segment
  // is HTML-escaped, and each marked phrase becomes a
  // `<span class="hl" data-hl>` (matching the baseline markup exactly). The
  // optional `dataK` is applied, uniformly, as a `data-k` attribute on every
  // `<span>` this call produces — the baseline repeats the same `data-k` on
  // each highlighted word within one heading (e.g. both "discover" and
  // "become" carry `data-k="promise1-highlight1"`). Caller applies `| safe`,
  // since this filter has already escaped everything it returns.
  eleventyConfig.addFilter("hl", (input, dataK) => {
    if (input === null || input === undefined) return "";
    const dataKAttr = dataK ? ` data-k="${escapeHtml(dataK)}"` : "";
    // Splitting on a regex with one capture group yields
    // [plain, marked, plain, marked, ..., plain] — even indices are literal
    // text, odd indices are the `==...==` phrases themselves (markers already
    // stripped by the capture group).
    return String(input)
      .split(/==(.+?)==/g)
      .map((part, i) => (i % 2 === 1 ? `<span class="hl"${dataKAttr} data-hl>${escapeHtml(part)}</span>` : escapeHtml(part)))
      .join("");
  });

  // Wraps every space-separated word of `input` in its own
  // `<span class="word">`, for headings the baseline reveals word-by-word
  // (e.g. the hero's `<span class="word">IGNITING</span> <span
  // class="word">YOUNG</span> <span class="word">MINDS</span>`). Unlike
  // `hl`, there is no partial selection: every word is wrapped, none is
  // "plain". The optional `firstWordDataK` attaches a `data-k` to the FIRST
  // word's span only, matching the one baseline heading (the hero title)
  // that tags just its first `.word` span this way. Caller applies `| safe`.
  eleventyConfig.addFilter("words", (input, firstWordDataK) => {
    if (input === null || input === undefined) return "";
    return String(input)
      .split(" ")
      .filter((word) => word.length > 0)
      .map((word, i) => {
        const attr = i === 0 && firstWordDataK ? ` data-k="${escapeHtml(firstWordDataK)}"` : "";
        return `<span class="word"${attr}>${escapeHtml(word)}</span>`;
      })
      .join(" ");
  });

  // Renders a content field's `data-placeholder="<reason>"` hook exactly
  // where the baseline has one, for a field authored as `{text, placeholder}`
  // rather than a plain string. Used as `{{ field | placeholderAttr | safe }}`
  // immediately after the tag name; a plain string (no `.placeholder`) is a
  // no-op, so this is safe to apply uniformly across every field.
  eleventyConfig.addFilter("placeholderAttr", (field) => (field && field.placeholder ? ` data-placeholder="${field.placeholder}"` : ""));

  // Inner pages: the title band's eyebrow defaults to the name of the top-level menu section that links to the page
  // (e.g. "ABOUT US" above "Vision and Mission"), so editors only set `eyebrow` to override it.
  eleventyConfig.addFilter("menuSection", (url, menu) => {
    const target = String(url || "").replace(/\/+$/, "");
    for (const section of menu || []) {
      if ((section.links || []).some((link) => String(link.path || "").replace(/\/+$/, "") === target)) return section.title;
    }
    return "";
  });

  // Inner pages: the pages of the menu section that links to `url`, for the breadcrumbs and the "In this section" dropdown
  // (under 1000px). Returns { title, path, links: [{ label, path, parent, current }], current } or null
  // when the page is not in the menu. Grouped links (Amenities > Sports) stay in the flat list, tagged with their `parent`.
  eleventyConfig.addFilter("sectionNav", (url, menu) => {
    const target = String(url || "").replace(/\/+$/, "");
    for (const section of menu || []) {
      const links = (section.links || []).map((link) => ({
        label: link.label,
        path: link.path,
        parent: link.parent || "",
        current: String(link.path || "").replace(/\/+$/, "") === target,
      }));
      const current = links.find((link) => link.current);
      if (current) return { title: section.title, path: section.path, links, current };
    }
    return null;
  });

  // Inner pages: the page `lead` as the Anton accent heading. Editors may mark words with ==double equals==; with no marks the
  // last word is highlighted and, in a heading of five or more words, the longest other word too, so every heading gets the
  // Sky marker bars without anyone having to learn markup. Inline markdown and entities in the text are kept.
  eleventyConfig.addFilter("accentHeading", (str) => {
    if (str === null || str === undefined) return "";
    let html = reencodeTypographicEntities(markdownIt.renderInline(String(str)));
    if (/==.+?==/.test(html)) return html.replace(/==(.+?)==/g, '<span class="hl">$1</span>');
    const parts = html.split(/(<[^>]+>)/);
    const words = [];
    parts.forEach((part, p) => {
      if (p % 2) return;
      for (const m of part.matchAll(/\S+/g)) {
        const core = m[0].replace(/(?:[.,;:!?]|&[a-z]+;)+$/i, "");
        if (core && /[\p{L}\p{N}]/u.test(core)) words.push({ p, at: m.index, core });
      }
    });
    if (!words.length) return html;
    const marked = new Set([words.length - 1]);
    if (words.length >= 5) {
      let best = -1;
      words.forEach((w, i) => { if (i < words.length - 1 && (best < 0 || w.core.length > words[best].core.length)) best = i; });
      if (best >= 0) marked.add(best);
    }
    [...marked].sort((a, b) => b - a).forEach((i) => {
      const w = words[i];
      const part = parts[w.p];
      // the word reveal sets each word as its own box, so a comma or full stop is tied to its word or it can start the next line
      const tail = part.slice(w.at + w.core.length).match(/^(?:[.,;:!?]|&[a-z]+;)*/i)[0];
      const marked = '<span class="hl">' + w.core + "</span>";
      parts[w.p] = part.slice(0, w.at) + (tail ? '<span style="white-space:nowrap">' + marked + tail + "</span>" : marked) + part.slice(w.at + w.core.length + tail.length);
    });
    return parts.join("");
  });

  // Inner pages: splits rendered HTML into its opening paragraph and the rest, so the first intro paragraph can be set in the
  // lead-paragraph style. { lead: "<p>..</p>" | "", rest } - nothing is split off when the HTML does not open with a paragraph.
  eleventyConfig.addFilter("splitLead", (html) => {
    const str = String(html || "").replace(/^\s+/, "");
    const m = str.match(/^<p>[\s\S]*?<\/p>\s*/);
    return m ? { lead: m[0].trim(), rest: str.slice(m[0].length) } : { lead: "", rest: str };
  });

  // Message pages (pageVariant: message): splits the text blocks into the opening (everything up to and including the first full
  // paragraph, e.g. "Dear Parents," + the first paragraph), the body, a short closing line (the last text block before the
  // sign-off, under 90 characters), and the sign-off (a last block that sets lines with <br>).
  eleventyConfig.addFilter("messageSplit", (blocks) => {
    const all = (blocks || []).filter((b) => b.type !== "image" || b.src);
    const plain = (b) => String(b.body || "").replace(/<[^>]+>/g, "").trim();
    const last = all[all.length - 1];
    const signoff = last && last.type === "richtext" && /<br\s*\/?>/i.test(String(last.body || "")) ? last : null;
    const rest = signoff ? all.slice(0, -1) : all;
    let cut = rest.findIndex((b) => b.type !== "richtext" || plain(b).length > 100);
    cut = cut < 0 ? rest.length : cut + 1;
    const tail = rest.slice(cut);
    const end = tail[tail.length - 1];
    const closing = end && end.type === "richtext" && plain(end).length < 90 ? end : null;
    return { opening: rest.slice(0, cut), body: closing ? tail.slice(0, -1) : tail, closing, signoff };
  });

  // Inner pages: groups a page's flat `blocks` list into the sections of the Our Story layout.
  //  - hero:     the first photo that has a real file, shown content-width under the intro (removed from the flow)
  //  - intro:    everything before the first "## Heading" text block (the lead-in copy)
  //  - sections: one per "## Heading" block, holding the blocks up to the next heading
  // A section that has a photo and nothing wide in it (cards, point lists, steps, fact tiles, buttons, tables) gets that photo as its `media`,
  // shown beside the copy; otherwise the photo stays in the flow as a full-width figure.
  const WIDE_TYPES = new Set(["features", "points", "milestones", "photocards", "panels", "steps", "stats", "buttons"]);
  const isWide = (b) => WIDE_TYPES.has(b.type) || (b.type === "richtext" && /<table[\s>]/i.test(String(b.body || "")));
  const headingOf = (b) => {
    if (b.type !== "richtext" || b.raw) return null;
    const m = String(b.body || "").trim().match(/^##[ \t]+([^#\n][^\n]*)\n?([\s\S]*)$/);
    return m ? { text: m[1].trim(), rest: m[2].trim() } : null;
  };
  const groupByHeading = (blocks) => {
    const intro = { heading: "", blocks: [] };
    const sections = [];
    let current = intro;
    for (const b of blocks) {
      const h = headingOf(b);
      if (h) {
        current = { heading: h.text, blocks: [] };
        sections.push(current);
        if (h.rest) current.blocks.push({ ...b, body: h.rest });
      } else {
        current.blocks.push(b);
      }
    }
    return { intro, sections };
  };
  //  - A photo block with no file yet (just a `description` of the photo wanted) never enters the flow: the title band shows a
  //    designed fallback instead, so a page never carries empty grey tiles. `heroNote` keeps the first such description.
  eleventyConfig.addFilter("pageSections", (blocks) => {
    const all = (blocks || []).slice();
    const heroNote = (all.find((b) => b.type === "image" && !b.src) || {}).description || "";
    const kept = all.filter((b) => b.type !== "image" || b.src);
    all.length = 0;
    all.push(...kept);
    const heroAt = all.some((b) => b.type === "story") ? -1 : all.findIndex((b) => b.type === "image" && b.src);
    const hero = heroAt >= 0 ? all.splice(heroAt, 1)[0] : null;
    const { intro, sections } = groupByHeading(all);
    for (const s of [intro, ...sections]) {
      s.wide = s.blocks.some(isWide);
      s.media = null;
      if (!s.wide) {
        const at = s.blocks.findIndex((b) => b.type === "image");
        if (at >= 0) s.media = s.blocks.splice(at, 1)[0];
      }
    }
    return { hero, heroNote, intro, sections };
  });

  // Admissions pages (pageVariant: admissions): one group per "## Heading" (the opening is page.njk's), each with its first
  // photo set aside and a kind that picks its layout. Neighbouring "tile" sections share a row.
  eleventyConfig.addFilter("admissionSections", (blocks) => {
    const { sections } = groupByHeading((blocks || []).filter((b) => b.type !== "image" || b.src));
    for (const s of sections) {
      const at = s.blocks.findIndex((b) => b.type === "image");
      s.media = at >= 0 ? s.blocks.splice(at, 1)[0] : null;
      // buttons beside steps are the card that ends the journey
      if (s.blocks.some((b) => b.type === "steps")) {
        s.start = s.blocks.filter((b) => b.type === "buttons").flatMap((b) => b.items);
        s.blocks = s.blocks.filter((b) => b.type !== "buttons");
      }
    }
    // the documents tracker offers the same first button as the journey
    const start = sections.find((s) => s.start)?.start;
    for (const s of sections) if (s.blocks.some((b) => b.type === "points" && b.style === "checklist")) s.start = start;
    const groups = [];
    for (const s of sections) {
      const has = (type, style) => s.blocks.some((b) => b.type === type && (!style || b.style === style));
      // photo cards, or feature items with an icon, are a row of cards; a policy is feature cards with a flow
      const pictured = s.blocks.some((b) => b.type === "photocards" || (b.type === "features" && b.items.some((i) => i.icon)));
      s.kind = has("steps") ? "journey" : has("points", "checklist") ? "checklist" : has("points", "flow") && has("features") && !s.media ? "policy"
        : s.media ? "split" : has("buttons") ? "contact" : pictured ? "cards" : "tile";
      s.icon = globalThis.aiisListIcons.iconFor(s.heading) || globalThis.aiisListIcons.iconFor(s.blocks.flatMap((b) => (b.type === "features" ? b.items.map((i) => i.text) : b.type === "points" ? b.items : [])).join(" "));
      const last = groups[groups.length - 1];
      if (s.kind === "tile" && last?.kind === "tile") last.sections.push(s);
      else groups.push({ kind: s.kind, sections: [s] });
    }
    return { groups };
  });

  // Clubs page (pageVariant: clubs): the opening (words, photo, facts), then under the "## Heading" one group per text block that
  // is a "### Name" line followed by a list. The first photo there and any other text are the closing pair.
  eleventyConfig.addFilter("clubPage", (blocks) => {
    const { intro, sections } = groupByHeading((blocks || []).filter((b) => b.type !== "image" || b.src));
    const [first] = sections;
    const page = {
      text: intro.blocks.filter((b) => b.type === "richtext"),
      photo: intro.blocks.find((b) => b.type === "image"),
      facts: intro.blocks.filter((b) => b.type === "stats").flatMap((b) => b.items),
      heading: first ? first.heading : "",
      groups: [], closing: [], closingPhoto: null, total: 0,
    };
    for (const b of sections.flatMap((s) => s.blocks)) {
      const group = b.type === "richtext" && String(b.body || "").trim().match(/^###[ \t]+([^\n]+)\n([\s\S]*)$/);
      if (group) {
        const clubs = group[2].split("\n").map((line) => line.replace(/^\s*[-*]\s+/, "").trim()).filter(Boolean);
        page.groups.push({ title: group[1].trim(), clubs });
        page.total += clubs.length;
      } else if (b.type === "image" && !page.closingPhoto) page.closingPhoto = b;
      else page.closing.push(b);
    }
    return page;
  });

  // Parent Life (pageVariant: family): the opening words and photo, then each "## Heading" sorted into its words, photo, cards
  // (a features block) and list. The layout picks a design from what a section holds, so the school can reorder or add sections.
  eleventyConfig.addFilter("familyPage", (blocks) => {
    const { intro, sections } = groupByHeading((blocks || []).filter((b) => b.type !== "image" || b.src));
    const sort = (heading, list) => ({
      heading,
      text: list.filter((b) => b.type === "richtext"),
      photo: list.find((b) => b.type === "image"),
      cards: list.filter((b) => b.type === "features").flatMap((b) => b.items),
      points: list.filter((b) => b.type === "points").flatMap((b) => b.items),
      rest: list.filter((b, i) => !["richtext", "features", "points"].includes(b.type) && !(b.type === "image" && list.findIndex((x) => x.type === "image") === i)),
    });
    // card sections that follow one another share a band, so two of them sit side by side
    const groups = [];
    for (const { heading, blocks: list } of sections) {
      const section = sort(heading, list);
      const kind = section.cards.length ? "cards" : section.points.length ? "join" : "story";
      if (kind === "cards" && groups.at(-1)?.kind === "cards") groups.at(-1).sections.push(section);
      else groups.push({ kind, sections: [section] });
    }
    return { intro: sort("", intro.blocks), groups };
  });

  // Community pages (pageVariant: community): the opening and each "## Heading" sorted by block type, with a kind that picks the
  // section's design. A "### Name" text block followed by a list is one group of documents; a list line may be a markdown link.
  eleventyConfig.addFilter("communityPage", (blocks) => {
    const { intro, sections } = groupByHeading((blocks || []).filter((b) => b.type !== "image" || b.src));
    const itemsOf = (list, type) => list.filter((b) => b.type === type).flatMap((b) => b.items);
    const groupOf = (b) => b.type === "richtext" && String(b.body || "").trim().match(/^###[ \t]+([^\n]+)\n([\s\S]*)$/);
    const sort = (heading, list) => {
      const groups = list.map(groupOf).filter(Boolean).map((m) => ({
        title: m[1].trim(),
        items: m[2].split("\n").map((line) => line.replace(/^\s*[-*]\s+/, "").trim()).filter(Boolean).map((line) => {
          const link = line.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
          return link ? { label: link[1], url: link[2] } : { label: line, url: "" };
        }),
      }));
      const points = itemsOf(list, "points");
      const stats = itemsOf(list, "stats");
      const buttons = itemsOf(list, "buttons");
      const photo = list.find((b) => b.type === "image") || null;
      return {
        heading, groups, points, stats, buttons, photo,
        facts: itemsOf(list, "features"),
        text: list.filter((b) => b.type === "richtext" && !groupOf(b)),
        // "CSR Report 2023–2024" is a cover titled "CSR Report" with the years large
        covers: points.map((name) => {
          const m = String(name).match(/^(.*?)\s*(\d{4}\s*[–-]\s*\d{4})$/);
          return m ? { name, title: m[1], year: m[2] } : { name, title: name, year: "" };
        }),
        rest: list.filter((b) => b !== photo && !["richtext", "features", "points", "stats", "buttons"].includes(b.type)),
        kind: groups.length ? "register" : stats.length ? "figures" : points.length ? "covers" : buttons.length ? "join" : "story",
      };
    };
    return { intro: sort("", intro.blocks), sections: sections.map((s) => sort(s.heading, s.blocks)) };
  });

  // "[AIIS to confirm: …]" notes are for the school: the Admissions and School Life pages leave them out (the content editor still shows them).
  // A line or list item that is only its label once the note is gone ("Parking —") goes with it.
  const NOTE = /\s*\[AIIS to (?:confirm|link|supply)[^\]]*\]/g;
  const onlyALabel = (markup) => {
    const words = markup.replace(/<[^>]+>/g, "").replace(/&mdash;/g, "—").replace(/&nbsp;/g, " ").trim();
    return !words || /[:—]$/.test(words);
  };
  eleventyConfig.addFilter("hideNotes", (html) => String(html)
    // a table row with a cell that is only a note has nothing to say yet
    .replace(/<tr\b(?:(?!<\/tr>)[\s\S])*?<\/tr>\s*/g, (row) => (/<td\b[^>]*>\s*\[AIIS to [^\]]*\]\s*<\/td>/.test(row) ? "" : row))
    .replace(/:\s*\[AIIS to (?:confirm|link|supply)[^\]]*\](?=\.)/g, "")
    .replace(/(<(p|li)\b[^>]*>)((?:(?!<\/?(?:p|li)\b)[\s\S])*?)(<\/\2>)/g, (whole, open, tag, inner, close) => {
      if (!inner.includes("[AIIS to")) return whole;
      const lines = inner.split(/<br\s*\/?>/).map((line) => line.replace(NOTE, "")).filter((line) => !onlyALabel(line));
      return lines.length ? open + lines.join("<br>") + close : "";
    })
    .replace(NOTE, ""));

  eleventyConfig.addFilter("linkIcon", (href) => {
    const at = String(href || "");
    const found = [[/^tel:/, "phone"], [/^mailto:/, "mail"], [/^http|how-to-apply/, "form"], [/visit/, "pin"], [/inquire/, "chat"],
      [/events|calendar/, "calendar"], [/fees/, "coin"], [/contact/, "send"]].find(([pattern]) => pattern.test(at));
    return found ? found[1] : "star";
  });

  eleventyConfig.addFilter("listIcon", (words) => globalThis.aiisListIcons.iconFor(words || ""));

  // Ordinary pages (no page style of their own) share one standard design:
  //  - pair: the opening text in a card beside the page's first opening photo (the banner photo is never repeated)
  //  - each section: its opening text (`lead`) beside its photo, anything wide (cards, lists, tables, steps) full width below (`wide`)
  const hasList = (b) => b.type === "richtext" && /<(ul|ol|table)[\s>]|^\s*([-*]|\d+\.)\s/im.test(String(b.body || ""));
  const needsRoom = (b) => isWide(b) || hasList(b);
  // lists and steps still read well in the column beside a photo; card rows and tables do not
  const itemCount = (b) => (b.items ? b.items.length : (String(b.body || "").match(/<li[\s>]/gi) || []).length);
  const fitsColumn = (b) => itemCount(b) <= 8 && (b.type === "points" || b.type === "steps" || (hasList(b) && !/<table[\s>]/i.test(String(b.body || ""))));
  // The giant word behind a colour band: the section heading without its "education approach" ending; a long one gives one word.
  eleventyConfig.addFilter("bandWord", (heading) => {
    const word = String(heading || "").replace(/==/g, "").replace(/\s+(education\s+)?approach$/i, "").replace(/\s+and\s+/gi, " & ").trim();
    return word.length <= 24 ? word : word.split(" ").find((w) => w.length >= 5) || "";
  });
  eleventyConfig.addFilter("standardSections", (blocks, bannerSrc) => {
    const all = (blocks || []).filter((b) => b.type !== "image" || (b.src && b.src !== bannerSrc));
    const { intro, sections } = groupByHeading(all);
    let photo = null;
    // an enquiry form takes the photo's place beside the opening words
    const at = intro.blocks.findIndex((b) => b.type === "image" || b.type === "enquiry");
    if (at >= 0) photo = intro.blocks.splice(at, 1)[0];
    const text = intro.blocks.filter((b) => b.type === "richtext" && !needsRoom(b));
    const rest = intro.blocks.filter((b) => !text.includes(b));
    // a very wide picture (a poster, say) would lose its edges in the frame beside the card, so it is shown whole underneath
    const size = photo && photo.src && eleventyConfig.getFilter("photoInfo")(photo.src);
    if (size && size.w / size.h >= 1.9) {
      rest.push(photo);
      photo = null;
    }
    // a photo with no opening words to sit beside moves to the first section
    if (photo && !text.length && sections.length) {
      sections[0].blocks.push(photo);
      photo = null;
    }
    for (const sec of sections) {
      // a point list styled `band` turns its whole section into a navy colour band
      sec.band = sec.blocks.some((b) => b.type === "points" && b.style === "band");
      const own = sec.blocks.slice();
      const imageAt = own.findIndex((b) => b.type === "image");
      sec.media = imageAt >= 0 ? own.splice(imageAt, 1)[0] : null;
      const wideAt = own.findIndex(needsRoom);
      sec.lead = wideAt < 0 ? own : own.slice(0, wideAt);
      sec.wide = wideAt < 0 ? [] : own.slice(wideAt);
      // nothing to put beside the photo: keep lists with it; otherwise the photo follows the cards
      if (sec.media && !sec.lead.length) {
        if (sec.wide.every((b) => fitsColumn(b) || !needsRoom(b))) [sec.lead, sec.wide] = [sec.wide, []];
        else { sec.wide.push(sec.media); sec.media = null; }
      }
    }
    return { pair: text.length ? { text, photo } : null, photo: text.length ? null : photo, rest, sections };
  });

  // Pixel size of a photo under src/ (e.g. "/assets/photos/pages/x.jpg"), read from the file header. The page photo (under the
  // intro) uses it to keep the photo's own proportions and, for a small photo, to stop at a third larger than its real size
  // instead of being stretched across the content width and going soft.
  // Returns { w, h, ratio } (ratio clamped to 2:1 - 3.75:1) or null when the file is missing or not a JPEG/PNG/WebP.
  const photoSizes = new Map();
  const readPhotoSize = (file) => {
    let buf;
    try { buf = fs.readFileSync(file); } catch { return null; }
    if (buf.length > 30 && buf.readUInt32BE(0) === 0x89504e47) return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
    if (buf.length > 30 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") {
      const kind = buf.toString("ascii", 12, 16);
      if (kind === "VP8X") return { w: 1 + buf.readUIntLE(24, 3), h: 1 + buf.readUIntLE(27, 3) };
      if (kind === "VP8 ") return { w: buf.readUInt16LE(26) & 0x3fff, h: buf.readUInt16LE(28) & 0x3fff };
      if (kind === "VP8L") { const b = buf.readUInt32LE(21); return { w: 1 + (b & 0x3fff), h: 1 + ((b >> 14) & 0x3fff) }; }
      return null;
    }
    if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
      let i = 2;
      while (i + 9 < buf.length) {
        if (buf[i] !== 0xff) { i += 1; continue; }
        const marker = buf[i + 1];
        if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
        i += 2 + buf.readUInt16BE(i + 2);
      }
    }
    return null;
  };
  eleventyConfig.addFilter("photoInfo", (src) => {
    const key = String(src || "");
    if (!key.startsWith("/assets/")) return null;
    if (!photoSizes.has(key)) photoSizes.set(key, readPhotoSize(path.join("src", key)));
    const size = photoSizes.get(key);
    if (!size || !size.w || !size.h) return null;
    return { ...size, ratio: Math.min(3.75, Math.max(2, size.w / size.h)) };
  });

  eleventyConfig.addFilter("pageArt", (heroImage, firstPhoto) => pageArt(heroImage, firstPhoto, eleventyConfig.getFilter("photoInfo")));

  // Gallery page (pageVariant: gallery): the albums become filter buttons, and their photos are dealt out in turn so that
  // "All" mixes them. Each photo carries its own proportions (held between 0.9 and 2.2, so none is a sliver) for the rows.
  eleventyConfig.addFilter("galleryView", (blocks) => {
    const sizeOf = eleventyConfig.getFilter("photoInfo");
    const albums = (blocks || []).filter((b) => b.type === "gallery").flatMap((b) => b.albums || [])
      .map((a) => ({ title: a.title, photos: (a.photos || []).filter((p) => p.src) })).filter((a) => a.photos.length)
      .map((a, i) => ({ ...a, key: `album-${i + 1}` }));
    const photos = [];
    for (let i = 0; albums.some((a) => i < a.photos.length); i++) {
      for (const album of albums) {
        const photo = album.photos[i];
        if (!photo) continue;
        const size = sizeOf(photo.src);
        photos.push({ ...photo, album: album.title, key: album.key, w: size ? size.w : 0, shape: Math.round(Math.min(2.2, Math.max(0.9, size ? size.w / size.h : 4 / 3)) * 1000) / 1000 });
      }
    }
    return {
      albums: albums.map((a) => ({ title: a.title, key: a.key, count: a.photos.length })),
      photos,
      words: (blocks || []).filter((b) => b.type !== "gallery"),
    };
  });

  // Edits under content/pages/ and content/*.json sit outside "src", so watch them explicitly.
  eleventyConfig.addWatchTarget(`${PAGES_DIR}/**/*.md`);

  // content/*.json (homepage.json, our-story.json, settings.json, site.json)
  // are read fresh by src/_data/*.js on every build.
  eleventyConfig.addWatchTarget("content/*.json");

  return {
    dir: { input: "src", includes: "_includes", layouts: "_layouts", data: "_data", output: "_site" },
    htmlTemplateEngine: "njk",
    markdownTemplateEngine: "njk",
  };
}
