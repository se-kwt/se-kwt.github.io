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

  var WIDE_TYPES = { features: 1, points: 1, steps: 1, stats: 1, buttons: 1 };
  function isWide(b) {
    return !!WIDE_TYPES[b.type] || (b.type === "richtext" && /<table[\s>]/i.test(String(b.body || "")));
  }
  function headingOf(b) {
    if (b.type !== "richtext" || b.raw) return null;
    var m = String(b.body || "").trim().match(/^##[ \t]+([^#\n][^\n]*)\n?([\s\S]*)$/);
    return m ? { text: m[1].trim(), rest: m[2].trim() } : null;
  }

  // Same grouping as the `pageSections` filter in eleventy.config.js: hero photo, intro, then one section per "## Heading".
  function pageSections(rawBlocks) {
    var all = (rawBlocks || []).filter(function (b) { return b.type !== "image" || b.src; });
    var heroAt = -1;
    all.forEach(function (b, i) { if (heroAt < 0 && b.type === "image" && b.src) heroAt = i; });
    var hero = heroAt >= 0 ? all.splice(heroAt, 1)[0] : null;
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

  function Block(block, i) {
    var items = block.items || [];
    switch (block.type) {
      case "richtext":
        // `raw` blocks hold hand-written HTML; everything else is markdown.
        return html(wrapTables(block.raw ? block.body || "" : blockMd(block.body)), "div", { key: i });
      case "image":
        return block.src
          ? h("figure", { className: "tp", key: i }, h("img", { src: assetUrl(block.src), alt: block.description || "" }))
          : h("figure", { className: "tp", key: i, "data-temp-photo": "" }, h("span", { className: "sr" }, block.description || ""));
      case "features":
        return h("ul", { className: "page-features", key: i }, items.map(function (item, n) {
          return h("li", { className: "page-features__item", key: n }, html(inlineMd(item.heading), "h3"), html(inlineMd(item.text), "p"));
        }));
      case "points":
        return h("ul", { className: "page-points", key: i }, items.map(function (item, n) {
          return html(inlineMd(typeof item === "string" ? item : item && item.point), "li", { className: "page-points__item", key: n });
        }));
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
          return h("li", { key: n }, html(inlineMd(item.label), "a", { className: "page-btn", href: "#" }));
        }));
      case "divider":
        return h("div", { className: "page-divider", role: "separator", key: i }, h("img", { src: "/assets/logos/crest-web.png", alt: "" }));
      default:
        return null;
    }
  }

  var SWIRL = '<svg class="page-section__swirl" viewBox="0 0 100 100" fill="none" aria-hidden="true" focusable="false"><path d="M50 90c-22 0-36-16-36-36 0-18 14-32 32-32 15 0 27 11 27 25 0 12-9 21-21 21-9 0-16-7-16-16 0-7 6-12 12-12" stroke="currentColor" stroke-width="2"/></svg>';

  function Section(sec, n, flip, alt) {
    return h("section", { className: "page-section" + (alt ? " page-section--alt" : "") + (flip ? " page-section--flip" : ""), key: n },
      html(SWIRL, "div", { style: { display: "contents" } }),
      h("div", { className: "page__wrap page-section__grid" + (sec.media ? " page-section__grid--media" : "") },
        h("div", { className: "page-section__copy" },
          sec.heading ? html(inlineMd(sec.heading), "h2", { className: "page-section__heading" }) : null,
          h("div", { className: "page-content" }, sec.blocks.map(Block))),
        sec.media ? h("div", { className: "page-section__media" }, Block(sec.media, 0)) : null));
  }

  // Message pages (pageVariant: message): same split as the `messageSplit` filter in eleventy.config.js and the markup of
  // src/_layouts/page-message.njk: opening paragraph beside the portrait, crest divider, body, sign-off.
  function messageSplit(rawBlocks) {
    var all = (rawBlocks || []).filter(function (b) { return b.type !== "image" || b.src; });
    function plain(b) { return String(b.body || "").replace(/<[^>]+>/g, "").trim(); }
    var last = all[all.length - 1];
    var signoff = last && last.type === "richtext" && /<br\s*\/?>/i.test(String(last.body || "")) ? last : null;
    var rest = signoff ? all.slice(0, -1) : all;
    var cut = -1;
    rest.forEach(function (b, i) { if (cut < 0 && (b.type !== "richtext" || plain(b).length > 100)) cut = i; });
    cut = cut < 0 ? rest.length : cut + 1;
    return { opening: rest.slice(0, cut), body: rest.slice(cut), signoff: signoff };
  }

  function MessageIntro(data) {
    var msg = messageSplit(data.blocks);
    var portrait = data.portrait && data.portrait.src ? data.portrait : null;
    return h("section", { className: "page-intro page-message" },
      h("div", { className: "page__wrap" },
        data.lead ? html(accentHeading(data.lead), "h2", { className: "page-intro__heading" }) : null,
        data.intro ? h("div", { className: "page-lead" }, html(inlineMd(data.intro), "p")) : null,
        h("div", { className: "page-message__duo" + (portrait ? " page-message__duo--portrait" : "") },
          h("div", { className: "page-message__open page-content" }, msg.opening.map(Block)),
          portrait ? h("figure", { className: "page-message__portrait tp" }, h("img", { src: assetUrl(portrait.src), alt: portrait.alt || "" })) : null),
        msg.body.length || msg.signoff ? h("div", { className: "page-divider page-message__divider", role: "separator" }, h("img", { src: "/assets/logos/crest-web.png", alt: "" })) : null,
        msg.body.length || msg.signoff ? h("div", { className: "page-message__body page-content" },
          msg.body.map(Block),
          msg.signoff ? h("div", { className: "page-message__signoff" }, Block(msg.signoff, "signoff")) : null) : null));
  }

  function PagePreview(props) {
    var data = props.entry.get("data").toJS();
    var closing = data.closing || [];
    var sectioned = pageSections(data.blocks);
    var heroPhoto = data.heroImage && data.heroImage.src ? data.heroImage : sectioned.hero && { src: sectioned.hero.src, alt: sectioned.hero.description };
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
    var introRest = firstConsumed ? intro.blocks.slice(1) : intro.blocks;
    var hasBody = openingHtml.trim() || introRest.length || intro.media;
    var notch = h("span", { className: heroPhoto ? "page-hero__notch" : "page-masthead__notch", "aria-hidden": "true" });

    return h("div", { className: "page", style: { "--page-top": "28px" } },
      h("div", { className: "page-masthead page-masthead--" + (heroPhoto ? "hero" : "plain") },
        data.eyebrow ? html(inlineMd(data.eyebrow), "p", { className: "page-masthead__eyebrow" }) : null,
        html(inlineMd(data.title), "h1", { className: "page-masthead__title" }),
        heroPhoto
          ? h("div", { className: "page-hero page-hero--wide" },
              h("div", { className: "page-hero__frame" }, notch,
                h("figure", { className: "tp" }, h("img", { src: assetUrl(heroPhoto.src), alt: heroPhoto.alt || "" }))))
          : notch),
      data.pageVariant === "message" ? MessageIntro(data) : h("section", { className: "page-intro" },
        h("div", { className: "page__wrap" },
          data.lead ? html(accentHeading(data.lead), "h2", { className: "page-intro__heading" }) : null,
          leadHtml ? html(leadHtml, "div", { className: "page-lead" + (leadHtml.replace(/<[^>]+>/g, "").length > 240 ? " page-lead--long" : "") }) : null,
          hasBody ? h("div", { className: "page-section__grid page-intro__body" + (intro.media ? " page-section__grid--media" : "") },
            h("div", { className: "page-section__copy" },
              h("div", { className: "page-content" },
                openingHtml.trim() ? html(wrapTables(openingHtml), "div") : null,
                introRest.map(Block))),
            intro.media ? h("div", { className: "page-section__media" }, Block(intro.media, 0)) : null) : null)),
      h("div", { className: "page-sections" }, sectioned.sections.map(function (sec, n) { return Section(sec, n, (n + 1) % 2 === 0, (n + 1) % 2 === 1); })),
      closing.length ? h("section", { className: "page-closing" + (sectioned.sections.length && sectioned.sections.length % 2 === 0 ? " page-closing--flush" : "") },
        h("div", { className: "page__wrap" },
          h("ul", { className: "page-buttons" }, closing.map(function (link, i) {
            return h("li", { key: i }, html(inlineMd(link.label || ""), "a", { className: "page-btn", href: "#" }));
          })))) : null);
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

  CMS.registerPreviewStyle("https://fonts.googleapis.com/css2?family=Anton&family=Fraunces:ital,opsz,wght@0,9..144,400..700;1,9..144,400..700&family=Geologica:wght@100..900&display=swap");
  ["tokens", "base", "page"].forEach(function (name) { CMS.registerPreviewStyle("/css/" + name + ".css"); });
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
    "our-history", "our-team", "our-campus", "outcomes", "inquire", "visit-campus", "how-to-apply",
    "admissions-events", "parent-life", "calendar", "contact", "careers"
  ];
  INNER_PAGES.forEach(function (file) {
    CMS.registerPreviewTemplate(file, PagePreview);
  });
  ["homepage", "our-story", "settings", "site"].forEach(function (file) {
    CMS.registerPreviewTemplate(file, Outline);
  });
})();
