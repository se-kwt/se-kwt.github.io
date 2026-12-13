/* Live previews for the Decap editor.
 *
 * Inner pages render with the real site stylesheet (src/css/page.css: masthead, intro, sections, every block type), so editors
 * see what visitors will see, minus the menu-driven parts (sub-nav, breadcrumbs).
 * Every other file (homepage, Our Story, settings, navigation) renders as a clean
 * outline of its content: the layouts are animation-driven and cannot be
 * reproduced in an iframe, so the outline shows the words and pictures in order.
 *
 * Loaded after decap-cms.js, so `CMS` and `h` (React.createElement) are globals. */
(function () {
  var md = window.markdownit ? window.markdownit({ html: true, typographer: true }) : null;

  // ---- helpers -------------------------------------------------------------

  // Stored strings carry HTML entities ("&mdash;", "&rsquo;"). Decode them to real
  // characters; a <textarea> decodes entities without ever parsing markup.
  var decoder = document.createElement("textarea");
  function decode(s) {
    decoder.innerHTML = String(s);
    return decoder.value;
  }

  function html(markup, tag, props) {
    return h(tag || "div", Object.assign({}, props, { dangerouslySetInnerHTML: { __html: markup } }));
  }

  function inlineMd(s) {
    return md ? md.renderInline(String(s || "")) : decode(s);
  }

  function blockMd(s) {
    return md ? md.render(String(s || "")) : "<p>" + decode(s) + "</p>";
  }

  // Content stores some paths without the leading slash ("assets/photos/x.jpg"); the admin
  // lives under /admin/, so make every local path root-relative.
  function assetUrl(src) {
    return /^(\/|https?:|data:)/.test(src) ? src : "/" + src;
  }

  var IMAGE_RE = /\.(png|jpe?g|gif|svg|webp|avif)$/i;
  var VIDEO_RE = /\.(mp4|webm|mov)$/i;

  // ---- inner pages ---------------------------------------------------------
  // Mirrors src/_layouts/page.njk + src/_includes/page-blocks.njk (same class names, so src/css/page.css styles it), with the
  // animations in their end state (marker bars filled, steps open, nothing waiting to fade in). The menu is not available in the
  // editor, so the sub-nav row, the breadcrumbs and the mobile dropdown are left out of the preview.

  var WIDE_TYPES = { features: 1, points: 1, milestones: 1, photocards: 1, panels: 1, steps: 1, stats: 1, buttons: 1 };
  function isWide(b) {
    return !!WIDE_TYPES[b.type] || (b.type === "richtext" && /<table[\s>]/i.test(String(b.body || "")));
  }
  function headingOf(b) {
    if (b.type !== "richtext" || b.raw) return null;
    var m = String(b.body || "").trim().match(/^##[ \t]+([^#\n][^\n]*)\n?([\s\S]*)$/);
    return m ? { text: m[1].trim(), rest: m[2].trim() } : null;
  }

  function groupByHeading(all) {
    var intro = { heading: "", blocks: [] };
    var sections = [];
    var current = intro;
    all.forEach(function (b) {
      var hd = headingOf(b);
      if (hd) {
        current = { heading: hd.text, blocks: [] };
        sections.push(current);
        if (hd.rest) current.blocks.push(Object.assign({}, b, { body: hd.rest }));
      } else {
        current.blocks.push(b);
      }
    });
    return { intro: intro, sections: sections };
  }

  // Same grouping as the `pageSections` filter in eleventy.config.js: hero photo, intro, then one section per "## Heading".
  function pageSections(rawBlocks) {
    var all = (rawBlocks || []).filter(function (b) { return b.type !== "image" || b.src; });
    var heroAt = -1;
    var paired = all.some(function (b) { return b.type === "story"; });
    all.forEach(function (b, i) { if (!paired && heroAt < 0 && b.type === "image" && b.src) heroAt = i; });
    var hero = heroAt >= 0 ? all.splice(heroAt, 1)[0] : null;
    var grouped = groupByHeading(all), intro = grouped.intro, sections = grouped.sections;
    [intro].concat(sections).forEach(function (sec) {
      sec.wide = sec.blocks.some(isWide);
      sec.media = null;
      if (!sec.wide) {
        var at = -1;
        sec.blocks.forEach(function (b, i) { if (at < 0 && b.type === "image") at = i; });
        if (at >= 0) sec.media = sec.blocks.splice(at, 1)[0];
      }
    });
    return { hero: hero, intro: intro, sections: sections };
  }

  // Same as the `accentHeading` filter: ==marked== words, else the last word (and the longest other word when there are 5+).
  function accentHeading(str) {
    var out = inlineMd(str);
    if (/==.+?==/.test(out)) return out.replace(/==(.+?)==/g, '<span class="hl">$1</span>');
    var parts = out.split(/(<[^>]+>)/);
    var words = [];
    parts.forEach(function (part, p) {
      if (p % 2) return;
      var re = /\S+/g, m;
      while ((m = re.exec(part))) {
        var core = m[0].replace(/(?:[.,;:!?]|&[a-z]+;)+$/i, "");
        if (core && /[A-Za-z0-9À-￿]/.test(core)) words.push({ p: p, at: m.index, core: core });
      }
    });
    if (!words.length) return out;
    var marked = [words.length - 1];
    if (words.length >= 5) {
      var best = -1;
      words.forEach(function (w, i) { if (i < words.length - 1 && (best < 0 || w.core.length > words[best].core.length)) best = i; });
      if (best >= 0) marked.push(best);
    }
    marked.sort(function (a, b) { return b - a; }).forEach(function (i) {
      var w = words[i];
      parts[w.p] = parts[w.p].slice(0, w.at) + '<span class="hl">' + w.core + "</span>" + parts[w.p].slice(w.at + w.core.length);
    });
    return parts.join("");
  }

  function wrapTables(markup) {
    return markup.replace(/<table/g, '<div class="page-table"><table').replace(/<\/table>/g, "</table></div>");
  }

  function Pill(label, key) {
    return h("li", { key: key }, h("a", { className: "large-button", href: "#" },
      h("span", { className: "inner" }, html(inlineMd(label), "span"), html(inlineMd(label), "span", { "aria-hidden": "true" })),
      h("span", { className: "plus", "aria-hidden": "true" }, h("span"))));
  }

  // A photo as a notched card with the "+" (design.css).
  function PhotoCard(block, key) {
    return h("div", { className: "ds-frame", key: key },
      h("figure", { className: "tp ds-frame__photo" }, block.src ? h("img", { src: assetUrl(block.src), alt: block.description || "" }) : null),
      h("span", { className: "plus", "aria-hidden": "true" }, h("span")));
  }

  function Block(block, i) {
    var items = block.items || [];
    switch (block.type) {
      case "richtext":
        // `raw` blocks hold hand-written HTML; everything else is markdown.
        return html(aiisListIcons.transform(wrapTables(block.raw ? block.body || "" : blockMd(block.body))), "div", { key: i });
      case "image":
        return block.src
          ? h("figure", { className: "tp", key: i }, h("img", { src: assetUrl(block.src), alt: block.description || "" }))
          : h("figure", { className: "tp", key: i, "data-temp-photo": "" }, h("span", { className: "sr" }, block.description || ""));
      case "features":
        return h("ul", { className: "page-features", key: i }, items.map(function (item, n) {
          return h("li", { className: "page-features__item", key: n }, html(inlineMd(item.heading), "h3"), html(inlineMd(item.text), "p"));
        }));
      case "points":
        if (block.style === "groups") return h("ul", { className: "page-groups", key: i }, items.map(function (item, n) {
          var parts = String((typeof item === "string" ? item : item && item.point) || "").split(":");
          return h("li", { className: "page-groups__row", key: n },
            parts.length > 1 ? h("h3", { className: "page-groups__name" },
              h("svg", { "aria-hidden": "true" }, h("use", { href: "/assets/art/list-icons.svg#" + ["book", "compass", "globe"][n % 3] })),
              html(inlineMd(parts[0]), "span")) : null,
            h("ul", { className: "page-groups__tags" }, parts[parts.length - 1].split(",").map(function (tag, t) {
              return h("li", { key: t }, html(inlineMd(tag.trim()), "span"));
            })));
        }));
        return html(aiisListIcons.transform('<ul class="page-points">' + items.map(function (item) {
          return '<li class="page-points__item">' + inlineMd(typeof item === "string" ? item : item && item.point) + "</li>";
        }).join("") + "</ul>"), "div", { key: i });
      case "gallery":
        return h("div", { key: i }, (block.albums || []).map(function (album, a) {
          return h("div", { key: a },
            h("h2", null, album.title || "Untitled album"),
            h("ul", { style: { display: "flex", flexWrap: "wrap", gap: "8px", padding: 0, listStyle: "none" } }, (album.photos || []).map(function (photo, n) {
              return h("li", { key: n }, photo.src ? h("img", { src: assetUrl(photo.src), alt: photo.caption || "", style: { width: "120px", height: "90px", objectFit: "cover", borderRadius: "10px" } }) : "No photo chosen yet");
            })));
        }));
      case "pdf":
        return h("div", { className: "page-pdf", key: i }, html(inlineMd(block.title), "h2", { className: "page-pdf__title" }), h("p", null, "PDF shown in the page: " + (block.file || "no file chosen yet")));
      case "steps":
        return h("div", { className: "page-steps", key: i }, items.map(function (item, n) {
          return h("div", { className: "page-steps__item", key: n },
            h("h3", { className: "page-steps__header" },
              h("button", { className: "page-steps__trigger", type: "button", "aria-expanded": "false" },
                html(inlineMd(item.title), "span", { className: "page-steps__label" }),
                h("span", { className: "page-steps__icon", "aria-hidden": "true" }))),
            h("div", { className: "page-steps__panel" },
              h("div", { className: "page-steps__body" }, html(blockMd(item.body), "div", { className: "page-content page-steps__inner" }))));
        }));
      case "milestones":
        return h("ul", { className: "page-milestones", key: i }, (block.items || []).map(function (item, n) {
          return h("li", { className: "page-milestones__item", key: n },
            h("img", { className: "shape shape--mark page-milestones__mark", src: "/assets/art/shapes/mark.svg", alt: "" }),
            item.year ? html(inlineMd(item.year), "p", { className: "page-milestones__year" }) : h("p", { className: "page-milestones__tbc" }, "Year to be confirmed"),
            html(inlineMd(item.title), "h3", { className: "page-milestones__title" }),
            html(inlineMd(item.text), "p", { className: "page-milestones__text" }));
        }));
      case "photocards":
        return h("ul", { className: "page-cards", key: i }, (block.items || []).map(function (item, n) {
          return h("li", { className: "page-cards__item", key: n },
            h("div", { className: "ds-frame", tabIndex: 0 },
              item.photo && item.photo.src
                ? h("figure", { className: "tp ds-frame__photo" }, h("img", { src: assetUrl(item.photo.src), alt: item.photo.alt || "" }))
                : h("div", { className: "ds-frame__photo page-cards__blank" }),
              h("div", { className: "page-cards__over" },
                html(inlineMd(item.title), "h3", { className: "page-cards__title" }),
                h("div", { className: "page-cards__more" }, h("div", null, html(inlineMd(item.text), "p", { className: "page-cards__text" })))),
              h("span", { className: "plus", "aria-hidden": "true" }, h("span"))));
        }));
      case "panels":
        return h("div", { className: "page-panels", key: i },
          h("ul", { className: "page-panels__list" }, (block.items || []).map(function (item, n) {
            return h("li", { className: "page-panels__item" + (n === 1 ? " is-open" : ""), key: n },
              item.photo && item.photo.src ? h("img", { className: "page-panels__img", src: assetUrl(item.photo.src), alt: item.photo.alt || "" }) : null,
              h("div", { className: "page-panels__cap" },
                html(inlineMd(item.title), "h3", { className: "page-panels__title" }),
                h("div", { className: "page-panels__more" }, h("div", null, html(inlineMd(item.text), "p", { className: "page-panels__text" })))),
              h("span", { className: "plus", "aria-hidden": "true" }, h("span")));
          })),
          block.footText ? h("div", { className: "page-panels__bar" },
            h("div", null,
              block.footLabel ? h("p", { className: "page-panels__label" }, block.footLabel) : null,
              html(inlineMd(block.footText), "p", { className: "page-panels__foot" })),
            block.button && block.button.url ? h("a", { className: "page-panels__button", href: block.button.url }, block.button.label) : null) : null);
      case "story":

        return h("div", { className: "ds-intro__grid", key: i },
          h("div", { className: "ds-promise" },
            block.title ? html(inlineMd(block.title), "p", { className: "ds-eyebrow" }) : null,
            html(blockMd(block.body), "div", { className: "ds-promise__quote" }),
            block.footTitle || block.footText ? h("div", { className: "ds-promise__foot" },
              h("p", null, html(inlineMd(block.footTitle), "strong"), html(inlineMd(block.footText), "span")),
              h("span", { className: "ds-promise__mark", "aria-hidden": "true" }, "AIIS")) : null),
          block.photo && block.photo.src ? h("div", { className: "ds-frame ds-frame--campus" },
            h("figure", { className: "tp ds-frame__photo" }, h("img", { src: assetUrl(block.photo.src), alt: block.photo.alt || "" })),
            block.label ? html(inlineMd(block.label), "p", { className: "ds-frame__pill" }) : null) : null);
      case "callout":
        return h("aside", { className: "page-callout", key: i },
          block.title ? html(inlineMd(block.title), "p", { className: "page-callout__title" }) : null,
          html(blockMd(block.body), "div", { className: "page-callout__body" }));
      case "stats":
        return h("ul", { className: "page-stats", key: i }, items.map(function (item, n) {
          return h("li", { className: "page-stats__item", key: n },
            html('<span class="hl">' + inlineMd(item.figure) + "</span>", "span", { className: "page-stats__figure" }),
            html(inlineMd(item.label), "span", { className: "page-stats__label" }));
        }));
      case "buttons":
        return h("ul", { className: "page-buttons", key: i }, items.map(function (item, n) {
          return Pill(item.label, n);
        }));
      case "divider":
        return h("div", { className: "page-divider", role: "separator", key: i }, h("img", { src: "/assets/logos/crest-web.png", alt: "" }));
      default:
        return null;
    }
  }

  function Section(sec, n, flip, alt) {
    return h("section", { className: "page-section" + (alt ? " page-section--alt" : "") + (flip ? " page-section--flip" : ""), key: n },
      h("div", { className: "page__wrap page-section__grid" + (sec.media ? " page-section__grid--media" : "") },
        h("div", { className: "page-section__copy" },
          sec.heading ? html(accentHeading(sec.heading), "h2", { className: "page-section__heading" }) : null,
          h("div", { className: "page-content" }, sec.blocks.map(Block))),
        sec.media ? h("div", { className: "page-section__media" }, PhotoCard(sec.media)) : null));
  }

  // Ordinary pages (no page style, no story block): the standard design. Same rules as the `standardSections` filter in
  // eleventy.config.js and the `pairCards` / `standardSection` macros in page-blocks.njk.
  function hasList(b) { return b.type === "richtext" && /<(ul|ol|table)[\s>]|^\s*([-*]|\d+\.)\s/im.test(String(b.body || "")); }
  function needsRoom(b) { return isWide(b) || hasList(b); }
  function fitsColumn(b) {
    var count = b.items ? b.items.length : (String(b.body || "").match(/<li[\s>]/gi) || []).length;
    return count <= 8 && (b.type === "points" || b.type === "steps" || (hasList(b) && !/<table[\s>]/i.test(String(b.body || ""))));
  }

  // `banner` is the photo behind the title (never repeated); `poster` is a very wide picture, shown whole under the opening.
  function standardSections(rawBlocks, banner, poster) {
    var all = (rawBlocks || []).filter(function (b) { return b.type !== "image" || (b.src && assetUrl(b.src) !== banner); });
    var grouped = groupByHeading(all), intro = grouped.intro, sections = grouped.sections;
    var photo = null, at = -1;
    intro.blocks.forEach(function (b, i) { if (at < 0 && b.type === "image") at = i; });
    if (at >= 0) photo = intro.blocks.splice(at, 1)[0];
    var text = intro.blocks.filter(function (b) { return b.type === "richtext" && !needsRoom(b); });
    var rest = intro.blocks.filter(function (b) { return text.indexOf(b) < 0; });
    if (photo && assetUrl(photo.src) === poster) { rest.push(photo); photo = null; }
    if (photo && !text.length && sections.length) { sections[0].blocks.push(photo); photo = null; }
    sections.forEach(function (sec) {
      sec.band = sec.blocks.some(function (b) { return b.type === "points" && b.style === "band"; });
      var own = sec.blocks.slice(), imageAt = -1, wideAt = -1;
      own.forEach(function (b, i) { if (imageAt < 0 && b.type === "image") imageAt = i; });
      sec.media = imageAt >= 0 ? own.splice(imageAt, 1)[0] : null;
      own.forEach(function (b, i) { if (wideAt < 0 && needsRoom(b)) wideAt = i; });
      sec.lead = wideAt < 0 ? own : own.slice(0, wideAt);
      sec.wide = wideAt < 0 ? [] : own.slice(wideAt);
      if (sec.media && !sec.lead.length) {
        if (sec.wide.every(function (b) { return fitsColumn(b) || !needsRoom(b); })) { sec.lead = sec.wide; sec.wide = []; }
        else { sec.wide.push(sec.media); sec.media = null; }
      }
    });
    return { pair: text.length ? { text: text, photo: photo } : null, photo: text.length ? null : photo, rest: rest, sections: sections };
  }

  function Wide(blocks) {
    return h("div", { className: "page-section__wide" }, h("div", { className: "page-content" }, blocks.map(function (b, i) { return b.type === "image" ? PhotoCard(b, i) : Block(b, i); })));
  }

  function StandardIntro(data, std, measure) {
    var pair = std.pair;
    var below = std.rest.concat(std.photo ? [std.photo] : []);
    return h("section", { className: "page-intro" },
      h("div", { className: "page__wrap" },
        data.lead ? html(accentHeading(data.lead), "h2", { className: "page-intro__heading" }) : null,
        pair ? h("div", { className: "ds-intro__grid page-pair" },
          h("div", { className: "ds-promise" },
            h("img", { className: "shape shape--mark ds-promise__shape", src: "/assets/art/shapes/mark.svg", alt: "" }),
            html(inlineMd(data.title), "p", { className: "ds-eyebrow" }),
            h("div", { className: "ds-promise__quote page-content" }, pair.text.map(Block)),
            // the same two lines as site.labels.cardPlace / cardLine
            h("div", { className: "ds-promise__foot" },
              h("p", null, h("strong", null, "Abbasiya, Kuwait"), h("span", null, "CBSE and Cambridge IGCSE, from Pre-KG")),
              h("span", { className: "ds-promise__mark", "aria-hidden": "true" }, "AIIS"))),
          pair.photo ? h("div", { className: "ds-frame ds-frame--campus" },
            h("figure", { className: "tp ds-frame__photo" }, h("img", { src: assetUrl(pair.photo.src), alt: pair.photo.description || "", onLoad: measure })),
            h("span", { className: "plus", "aria-hidden": "true" }, h("span"))) : null) : null,
        below.length ? Wide(below) : null));
  }

  function StandardSection(sec, n) {
    var alt = (n + 1) % 2 === 1, flip = (n + 1) % 2 === 0;
    return h("section", { className: "page-section" + (alt ? " page-section--alt" : "") + (flip ? " page-section--flip" : ""), key: n },
      h("div", { className: "page__wrap" },
        h("div", { className: "page-section__grid" + (sec.media ? " page-section__grid--media" : "") },
          h("div", { className: "page-section__copy" },
            html(accentHeading(sec.heading), "h2", { className: "page-section__heading" }),
            sec.lead.length ? h("div", { className: "page-content" }, sec.lead.map(Block)) : null),
          sec.media ? h("div", { className: "page-section__media" }, PhotoCard(sec.media)) : null),
        sec.wide.length ? Wide(sec.wide) : null));
  }

  // `sectionStyle: bands`: same markup as the `bandSection` macro, same word as the `bandWord` filter.
  function bandWord(heading) {
    var word = String(heading || "").replace(/==/g, "").replace(/\s+(education\s+)?approach$/i, "").replace(/\s+and\s+/gi, " & ").trim();
    return word.length <= 24 ? word : word.split(" ").filter(function (w) { return w.length >= 5; })[0] || "";
  }
  function BandSection(sec, n, navy) {
    var word = bandWord(sec.heading);
    var blocks = sec.lead.concat(sec.wide, sec.media ? [sec.media] : []);
    return h("section", { className: "page-band" + (navy ? " page-band--navy" : ""), key: n },
      word ? html(inlineMd(word), "p", { className: "page-band__word", "aria-hidden": "true" }) : null,
      h("div", { className: "page__wrap" },
        html(accentHeading(sec.heading), "h2", { className: "page-section__heading" }),
        h("div", { className: "page-content" }, blocks.map(Block))));
  }

  // `sectionStyle: showcase` (the last three sections): same markup as the `showcaseSection` macro.
  function ShowcaseSection(sec, n) {
    var blocks = sec.lead.concat(sec.wide, sec.media ? [sec.media] : []);
    return h("section", { className: "page-showcase", key: n },
      h("div", { className: "page__wrap" },
        html(accentHeading(sec.heading), "h2", { className: "page-showcase__heading" }),
        h("div", { className: "page-content" }, blocks.map(function (b, i) { return b.type === "image" ? PhotoCard(b, i) : Block(b, i); }))));
  }

  // Message pages (pageVariant: message): same split as the `messageSplit` filter in eleventy.config.js and the markup of
  // src/_layouts/page-message.njk: the portrait beside the letter (opening, body, closing line, sign-off).
  function messageSplit(rawBlocks) {
    var all = (rawBlocks || []).filter(function (b) { return b.type !== "image" || b.src; });
    function plain(b) { return String(b.body || "").replace(/<[^>]+>/g, "").trim(); }
    var last = all[all.length - 1];
    var signoff = last && last.type === "richtext" && /<br\s*\/?>/i.test(String(last.body || "")) ? last : null;
    var rest = signoff ? all.slice(0, -1) : all;
    var cut = -1;
    rest.forEach(function (b, i) { if (cut < 0 && (b.type !== "richtext" || plain(b).length > 100)) cut = i; });
    cut = cut < 0 ? rest.length : cut + 1;
    var tail = rest.slice(cut);
    var end = tail[tail.length - 1];
    var closing = end && end.type === "richtext" && plain(end).length < 90 ? end : null;
    return { opening: rest.slice(0, cut), body: closing ? tail.slice(0, -1) : tail, closing: closing, signoff: signoff };
  }

  function MessageIntro(data) {
    var msg = messageSplit(data.blocks);
    var portrait = data.portrait && data.portrait.src ? data.portrait : null;
    return h("section", { className: "page-intro page-message" },
      h("div", { className: "page__wrap" },
        data.lead ? html(accentHeading(data.lead), "h2", { className: "page-intro__heading" }) : null,
        data.intro ? h("div", { className: "page-lead" }, html(inlineMd(data.intro), "p")) : null,
        h("div", { className: "page-message__split" + (portrait ? " page-message__split--portrait" : "") },
          portrait ? h("div", { className: "page-message__side" },
            h("div", { className: "ds-frame page-message__portrait" },
              h("img", { className: "shape shape--dots ds-frame__dots", src: "/assets/art/shapes/dots.svg", alt: "" }),
              h("figure", { className: "tp ds-frame__photo" }, h("img", { src: assetUrl(portrait.src), alt: portrait.alt || "" })),
              h("span", { className: "plus", "aria-hidden": "true" }, h("span")))) : null,
          h("div", { className: "page-message__text page-content" },
            h("div", { className: "page-message__open" }, msg.opening.map(function (b, i) {
              return h("div", { className: i === msg.opening.length - 1 ? "page-message__lead" : "page-message__greet", key: i }, Block(b, i));
            })),
            msg.body.length ? h("div", { className: "page-message__body" }, msg.body.map(Block)) : null,
            msg.closing ? h("div", { className: "page-message__closing" }, Block(msg.closing, "closing")) : null,
            msg.signoff ? h("div", { className: "page-message__signoff" }, Block(msg.signoff, "signoff")) : null))));
  }

  // The `pageArt` rule in eleventy.config.js: an editor's Banner photo takes the title band; otherwise the page's first photo does
  // when it is wide enough. The editor only learns a photo's size once it has loaded, hence the state.
  var PagePreview = createClass({
    getInitialState: function () { return { wide: "", poster: "" }; },
    render: function () { return renderPage(this.props, this.state.wide, this.measure, this.state.poster); },
    measure: function (e) {
      var img = e.target;
      if (img.naturalWidth >= 1200 && img.naturalWidth / img.naturalHeight >= 3) this.setState({ wide: img.getAttribute("src") });
      else if (img.naturalWidth / img.naturalHeight >= 1.9) this.setState({ poster: img.getAttribute("src") });
    },
  });

  function renderPage(props, wideSrc, measure, posterSrc) {
    var data = props.entry.get("data").toJS();
    var sectioned = pageSections(data.blocks);
    var first = sectioned.hero && { src: assetUrl(sectioned.hero.src), alt: sectioned.hero.description };
    var chosen = data.heroImage && data.heroImage.src ? assetUrl(data.heroImage.src) : "";
    var banner = chosen || (first && first.src === wideSrc ? wideSrc : "");
    var heroPhoto = first && first.src === banner ? null : first;
    var intro = sectioned.intro;

    // the first intro paragraph becomes the lead paragraph, like the site (the `splitLead` filter)
    var leadHtml = "", openingHtml = "", firstConsumed = false;
    if (intro.blocks.length && intro.blocks[0].type === "richtext") {
      var rendered = intro.blocks[0].raw ? String(intro.blocks[0].body || "") : blockMd(intro.blocks[0].body);
      var m = rendered.replace(/^\s+/, "").match(/^<p>[\s\S]*?<\/p>\s*/);
      leadHtml = m ? m[0].trim() : "";
      openingHtml = m ? rendered.replace(/^\s+/, "").slice(m[0].length) : rendered;
      firstConsumed = true;
    }
    var isPair = function (b) { return b.type === "story"; };
    var pairs = intro.blocks.filter(isPair);
    var introRest = (firstConsumed ? intro.blocks.slice(1) : intro.blocks).filter(function (b) { return !isPair(b); });
    var hasBody = openingHtml.trim() || introRest.length || intro.media;

    var isStandard = !data.pageVariant && !(data.blocks || []).some(isPair);
    var std = isStandard ? standardSections(data.blocks, banner, posterSrc) : null;
    // until the first photo has loaded its width is unknown, so it is measured off screen (it may belong behind the title)
    var probe = isStandard && first && !chosen && !banner
      ? h("img", { src: first.src, alt: "", onLoad: measure, style: { display: "none" } }) : null;

    return h("div", { className: "page" + (data.pageVariant ? " page--" + data.pageVariant : "") + (isStandard ? " page--standard" : "") + (data.sectionStyle === "showcase" ? " page--showcase" : "") + (banner ? " page--banner" : ""), style: { "--page-top": "28px" } },
      h("div", { className: "page-masthead", style: banner ? { "--banner": "url('" + banner + "')", "--hdr": "0px" } : {} },
        data.eyebrow ? html(inlineMd(data.eyebrow), "p", { className: "page-masthead__eyebrow" }) : null,
        html(inlineMd(data.title), "h1", { className: "page-masthead__title" }),
        h("span", { className: "page-masthead__notch", "aria-hidden": "true" })),
      probe,
      isStandard ? StandardIntro(data, std, measure) : data.pageVariant === "message" ? MessageIntro(data) : h("section", { className: "page-intro" },
        h("div", { className: "page__wrap" },
          data.lead ? html(accentHeading(data.lead), "h2", { className: "page-intro__heading" }) : null,
          leadHtml ? html(leadHtml, "div", { className: "page-lead" + (leadHtml.replace(/<[^>]+>/g, "").length > 240 ? " page-lead--long" : "") }) : null,
          data.pageVariant === "fees" ? h("p", { className: "page-lead" }, "The fee finder, tables and notes on this page are filled from Admissions · Fee figures.") : null,
          data.pageVariant === "calendar" ? h("p", { className: "page-lead" }, "The calendar and key date cards on this page are filled from School Life · Calendar dates.") : null,
          data.pageVariant === "anthem" ? h("p", { className: "page-lead" }, "On this page the first block is the letterhead, the second the anthem and the third the video, which stays beside the lyrics.") : null,
          data.pageVariant === "amenity" ? h("p", { className: "page-lead" }, "On the site, the callout becomes the highlight card beside the opening, and the feature cards or list become a row of cards under it.") : null,
          data.pageVariant === "community" ? h("p", { className: "page-lead" }, "On the site, each section’s design follows what it holds: “### Name” lists become a document register, a point list becomes report covers, fact tiles a figures band and buttons the closing box.") : null,
          data.pageVariant === "gallery" ? h("p", { className: "page-lead" }, "On the site, each album of the Photo gallery block becomes a filter button above rows of photos.") : null,
          data.pageVariant === "clubs" ? h("p", { className: "page-lead" }, "On the site, each “### Group name” list below becomes a tab and a set of club tiles.") : null,
          hasBody ? h("div", { className: "page-section__grid page-intro__body" + (intro.media ? " page-section__grid--media" : "") },
            h("div", { className: "page-section__copy" },
              h("div", { className: "page-content" },
                openingHtml.trim() ? html(wrapTables(openingHtml), "div") : null,
                introRest.map(Block))),
            intro.media ? h("div", { className: "page-section__media" }, PhotoCard(intro.media)) : null) : null,
          pairs.map(Block))),
      heroPhoto && !isStandard ? h("div", { className: "page-photo" },
        h("div", { className: "page__wrap" },
          h("div", { className: "ds-frame page-photo__frame" },
            h("figure", { className: "tp ds-frame__photo" }, h("img", { src: heroPhoto.src, alt: heroPhoto.alt || "", onLoad: measure })),
            h("span", { className: "plus", "aria-hidden": "true" }, h("span"))))) : null,
      h("div", { className: "page-sections" }, isStandard ? std.sections.map(function (sec, n) {
        if (data.sectionStyle === "bands") return BandSection(sec, n, (n + 1) % 2 === 0);
        if (data.sectionStyle === "showcase" && n >= std.sections.length - 3 && !(sec.wide[0] && sec.wide[0].type === "photocards")) return ShowcaseSection(sec, n);
        if (sec.band || (data.sectionStyle === "last-band" && n === std.sections.length - 1)) return BandSection(sec, n, true);
        return StandardSection(sec, n);
      })
        : sectioned.sections.map(function (sec, n) { return Section(sec, n, (n + 1) % 2 === 0, (n + 1) % 2 === 1); })));
  }

  // ---- outline preview for the structured files ----------------------------

  // Keys that are plumbing rather than content.
  function isHidden(key) {
    return key.charAt(0) === "_" || key === "placeholder" || /DataK$/.test(key);
  }

  function label(key) {
    var spaced = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[-_]/g, " ");
    return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
  }

  function visibleKeys(obj) {
    return Object.keys(obj).filter(function (k) { return !isHidden(k); });
  }

  // Renders ==highlight== markers the way the site does.
  function text(s) {
    var parts = decode(s).split("==");
    return parts.map(function (part, i) {
      return i % 2 ? h("mark", { key: i }, part) : part;
    });
  }

  function Value(value, key) {
    if (value === null || value === undefined || value === "") return h("span", { className: "ol-empty" }, "empty");
    if (typeof value === "boolean") return value ? "Yes" : "No";
    if (typeof value === "number") return String(value);

    if (typeof value === "string") {
      if (IMAGE_RE.test(value) && /^(\/|https?:|assets\/)/.test(value)) {
        return h("img", { className: "ol-img", src: assetUrl(value), alt: "" });
      }
      if (VIDEO_RE.test(value)) return h("span", { className: "ol-chip" }, "Video file: " + value.split("/").pop());
      if (/^https?:\/\//.test(value) || /^\/[\w\-\/#?=&.]*$/.test(value)) return h("span", { className: "ol-link" }, value);
      return h("span", null, text(value));
    }

    if (Array.isArray(value)) {
      if (value.every(function (v) { return typeof v === "string"; })) {
        return h("ul", { className: "ol-lines" }, value.map(function (v, i) { return h("li", { key: i }, text(v)); }));
      }
      return h("div", { className: "ol-cards" }, value.map(function (item, i) {
        return h("div", { className: "ol-card", key: i }, Value(item, key));
      }));
    }

    // Objects: { text, placeholder } collapses to just the text; { src, alt } is a picture.
    var keys = visibleKeys(value);
    if (keys.length === 1 && keys[0] === "text") return Value(value.text, key);
    if (value.src !== undefined && keys.every(function (k) { return k === "src" || k === "alt"; })) {
      return h("figure", { className: "ol-photo" },
        value.src ? h("img", { className: "ol-img", src: assetUrl(value.src), alt: value.alt || "" }) : h("div", { className: "ol-nophoto" }, "No image yet"),
        value.alt ? h("figcaption", null, value.alt) : null);
    }
    return h("dl", { className: "ol-fields" }, keys.map(function (k) {
      return [h("dt", { key: k + "t" }, label(k)), h("dd", { key: k + "d" }, Value(value[k], k))];
    }));
  }

  function Outline(props) {
    var data = props.entry.get("data").toJS();
    return h("div", { className: "ol" }, visibleKeys(data).map(function (key) {
      return h("section", { className: "ol-section", key: key },
        h("h2", null, label(key)),
        Value(data[key], key));
    }));
  }

  // ---- registration --------------------------------------------------------

  CMS.registerPreviewStyle("https://fonts.googleapis.com/css2?family=Anton&family=Inter:wght@100..900&family=Montserrat:ital,wght@0,400..800;1,400..800&display=swap");
  ["tokens", "base", "shapes", "page", "divisions", "closing", "design"].forEach(function (name) { CMS.registerPreviewStyle("/css/" + name + ".css"); });
  CMS.registerPreviewStyle("/admin/preview.css");

  // Decap looks up a preview by file name inside a files collection, so every inner page
  // needs its own registration. Keep this list in step with the `file: content/pages/*.md`
  // entries under the "pages" collection in config.yml.
  var INNER_PAGES = [
    "chairmans-message", "principals-message", "vision-mission", "vice-principal-message",
    "kindergarten-school", "primary-school", "middle-school", "student-leadership-program",
    "curriculum-choices", "weekly-test-curriculum", "subject-enrichment-activities",
    "best-igcse-cambridge-school-in-kuwait", "fees-schedules", "admission-process", "clubs",
    "student-article-magazine", "health-wellness", "after-school-activities", "achievements",
    "celebrations", "assembly", "aspire-indian-international-school-timings",
    "special-assemblies", "school-anthem", "classrooms", "auditorium", "open-ground",
    "swimming-pool", "gymnasium", "play-area", "badminton", "cricket", "basket-ball", "soccer",
    "das-trailblazer", "csr-reports", "mandatory-public-disclosure",
    "our-history", "our-campus", "outcomes", "inquire", "visit-campus", "how-to-apply",
    "admissions-events", "parent-life", "calendar", "contact", "careers", "gallery"
  ];
  INNER_PAGES.forEach(function (file) {
    CMS.registerPreviewTemplate(file, PagePreview);
  });
  ["homepage", "our-story", "site", "fee-figures", "calendar-dates"].forEach(function (file) {
    CMS.registerPreviewTemplate(file, Outline);
  });
})();
