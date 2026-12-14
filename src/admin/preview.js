/* Live preview for the Decap editor: the page is drawn with the website's own templates (site-preview.js) inside a frame as
 * wide as a computer or a phone screen, then scaled to fit, so editors see what visitors will see. Animations stay off.
 * Words on the page can be typed over (inline-edit.js); the form is a sidebar that stays closed until asked for.
 *
 * Loaded after decap-cms.js, so `CMS`, `h` (React.createElement) and `createClass` are globals. */
(function () {
  var WIDTHS = { computer: 1280, phone: 390 };
  var MEDIA = /\.(png|jpe?g|gif|webp|avif|svg|mp4|webm|mov|pdf)$/i;
  var IMAGE = /\.(png|jpe?g|gif|webp|avif|svg)$/i;
  var device = "computer"; // kept while moving between pages
  var sizes = {}; // pixel sizes of photos uploaded in this session
  var loading;
  var formOpen = false; // the form sidebar, kept while moving between pages
  var store;

  // Decap has no public way to change a field from the preview, so reach its store (the version is pinned in index.html). If
  // that ever fails the preview is simply not editable and the form still works.
  function findStore() {
    if (store) return store;
    var root = document.getElementById("nc-root");
    var key = root && Object.keys(root).find(function (name) { return name.indexOf("__reactContainer$") === 0; });
    var queue = key ? [root[key]] : [];
    for (var i = 0; i < queue.length && i < 500; i++) {
      var fiber = queue[i];
      var found = fiber.memoizedProps && fiber.memoizedProps.store;
      if (found && found.getState && found.dispatch) return (store = found);
      if (fiber.child) queue.push(fiber.child);
      if (fiber.sibling) queue.push(fiber.sibling);
    }
    return null;
  }

  // Puts `value` at `path` of the open entry, only if `previous` is still there.
  function writeField(slug, path, previous, value) {
    var state = findStore().getState();
    var entry = state.entryDraft.get("entry");
    if (entry.get("slug") !== slug || entry.getIn(["data"].concat(path)) !== previous) return false;
    var collection = entry.get("collection");
    var field = state.collections.getIn([collection, "files"]).find(function (file) { return file.get("name") === slug; })
      .get("fields").find(function (one) { return one.get("name") === path[0]; });
    var next = path.length > 1 ? entry.getIn(["data", path[0]]).setIn(path.slice(1), value) : value;
    var published = state.entries.getIn(["entities", collection + "." + slug]);
    store.dispatch({ type: "DRAFT_CHANGE_FIELD", payload: { field: field, value: next, metadata: {}, entries: published ? [published] : [] } });
    return true;
  }

  // The form's formatted-text boxes read their words only when they appear, so make its lists draw their rows again.
  var rows = 0;
  function refreshForm() {
    var lists = new Set();
    document.querySelectorAll('[class*="SortableListItem"]').forEach(function (element) {
      var key = Object.keys(element).find(function (name) { return name.indexOf("__reactFiber$") === 0; });
      for (var fiber = key && element[key]; fiber; fiber = fiber.return) {
        var node = fiber.stateNode;
        if (node && node.state && Array.isArray(node.state.keys)) { lists.add(node); break; }
      }
    });
    lists.forEach(function (list) { list.setState({ keys: list.state.keys.map(function () { return "redrawn-" + (rows += 1); }) }); });
  }

  // Decap cannot show a file before it is published, so keep the files picked here to draw them in the preview at once.
  var uploads = {}; // by the name Decap saves them under
  function savedName(name) { return name.toLowerCase().replace(/[^\p{L}\p{N}._~-]+/gu, "-"); }
  function remember(files) {
    Array.prototype.forEach.call(files || [], function (file) { uploads[savedName(file.name)] = URL.createObjectURL(file); });
  }
  document.addEventListener("change", function (event) { if (event.target && event.target.type === "file") remember(event.target.files); }, true);
  document.addEventListener("drop", function (event) { remember(event.dataTransfer && event.dataTransfer.files); }, true);

  function load() {
    if (!loading) {
      var markdownIt = window.markdownit({ html: true, typographer: true });
      loading = Promise.all([
        import("/admin/site-preview.js"),
        fetch("/admin/site-data.json", { cache: "no-cache" }).then(function (response) {
          if (!response.ok) throw new Error("site-data.json " + response.status);
          return response.json();
        }),
        import("/admin/inline-edit.js"),
      ]).then(function (loaded) {
        var data = loaded[1];
        return {
          edit: loaded[2],
          markdownIt: markdownIt,
          files: new Set(data.files),
          site: loaded[0].createSitePreview({
            nunjucks: window.nunjucks,
            markdownIt: markdownIt,
            data: data,
            readPhotoSize: function (src) { return sizes[src] || data.photoSizes[src] || null; },
          }),
        };
      });
      loading.catch(function () { loading = null; });
    }
    return loading;
  }

  function mediaPaths(value, found) {
    if (typeof value === "string") {
      if (MEDIA.test(value) && !/^(https?|data|blob):/.test(value)) found.add(value);
    } else if (value && typeof value === "object") {
      Object.keys(value).forEach(function (key) { mediaPaths(value[key], found); });
    }
    return found;
  }

  var FRAME_CSS = ".skip-link { display: none; } .hdr { position: absolute !important; }"
    + "[data-edit] { pointer-events: auto !important; user-select: text !important; cursor: text; border-radius: 3px; outline: 2px dashed transparent; outline-offset: 3px; }"
    + "[data-edit]:hover { outline-color: #5cb9eb; }"
    + "[data-edit]:focus { outline: 2px solid #ff6600; }";

  // The finished page, without scripts or the opening animation.
  function still(html) {
    return html
      .replace(/<script\b[\s\S]*?<\/script>/gi, "")
      .replace(/<noscript>[\s\S]*?<\/noscript>/gi, "")
      .replace(/media="print" data-late/g, "")
      .replace(/<div class="intro" data-section="intro"[\s\S]*?(?=<!-- build:header -->)/, "")
      .replace('<html lang="en">', '<html lang="en" data-intro="none" class="reveal-now intro-done">')
      .replace("<head>", '<head><base href="/">')
      .replace("</head>", "<style>" + FRAME_CSS + "</style></head>");
  }

  var Preview = createClass({
    getInitialState: function () { return { device: device, formOpen: formOpen, problem: "", hint: null }; },
    componentDidMount: function () {
      this.alive = true;
      this.props.window.addEventListener("resize", this.fit);
      this.props.window.addEventListener("scroll", this.pin, true);
      document.documentElement.classList.toggle("ed-form-open", formOpen);
      this.fit();
      this.schedule(0);
    },
    componentDidUpdate: function (previous) {
      this.fit();
      if (previous.entry !== this.props.entry) this.schedule(250);
    },
    componentWillUnmount: function () {
      this.alive = false;
      clearTimeout(this.timer);
      clearTimeout(this.typing);
      this.props.window.removeEventListener("resize", this.fit);
      this.props.window.removeEventListener("scroll", this.pin, true);
    },

    // typing near an edge makes the browser scroll everything around the frame too; only the page inside should move
    pin: function () {
      var pane = this.props.window.document;
      [pane.documentElement, pane.body, this.stage].forEach(function (element) {
        if (element && (element.scrollTop || element.scrollLeft)) { element.scrollTop = 0; element.scrollLeft = 0; }
      });
    },

    schedule: function (wait) {
      clearTimeout(this.timer);
      this.timer = setTimeout(this.draw, wait);
    },

    // the frame is as wide as the screen being shown and as tall as fills the pane, then scaled down to the pane's width
    fit: function () {
      if (!this.stage || !this.frame) return;
      var width = WIDTHS[this.state.device];
      var scale = Math.min(1, this.stage.clientWidth / width);
      var height = this.props.window.innerHeight - this.stage.getBoundingClientRect().top;
      Object.assign(this.frame.style, {
        width: width + "px",
        height: height / scale + "px",
        transform: "scale(" + scale + ")",
        left: Math.max(0, (this.stage.clientWidth - width * scale) / 2) + "px",
      });
      this.stage.style.height = height + "px";
    },

    draw: function () {
      var self = this;
      load().then(function (preview) {
        // while someone is typing on the page it is left alone; it is drawn again when they click away
        if (!self.alive || !self.ready || self.editing) return;
        var slug = self.props.entry.get("slug");
        var entry = self.props.entry.get("data").toJS();
        var swaps = [];
        mediaPaths(entry, new Set()).forEach(function (path) {
          var rooted = path.charAt(0) === "/" ? path : "/" + path;
          if (preview.files.has(rooted)) return;
          var url = uploads[savedName(path.split("/").pop())] || String(self.props.getAsset(path));
          if (!url || url === path) return;
          swaps.push([path, url]);
          if (IMAGE.test(path) && !sizes[rooted]) self.measure(rooted, url);
        });
        // the page is drawn from a tagged copy of the entry, which is how each word on it is traced back to its field
        var pieces = findStore() ? preview.edit.editablePieces(entry, preview.markdownIt) : [];
        var html = still(preview.site.render(slug, preview.edit.mark(entry, pieces)));
        swaps.forEach(function (swap) { html = html.split(swap[0]).join(swap[1]); });
        var next = new self.props.window.DOMParser().parseFromString(html, "text/html");
        var main = next.querySelector("main");
        var found = main ? preview.edit.makeEditable(main, pieces, preview.markdownIt) : new Map();
        self.show(next);
        // tags outside the page's main part (the tab title, say) are dropped too
        self.frame.contentDocument.title = preview.edit.unmark(self.frame.contentDocument.title);
        var editable = Array.from(found.values());
        self.chosen = new Map(Array.from(self.frame.contentDocument.querySelectorAll("[data-edit]"), function (element) {
          return [element, editable[element.getAttribute("data-edit")]];
        }));
        self.tools = preview.edit;
        self.pieces = editable;
        if (self.state.problem) self.setState({ problem: "" });
      }).catch(function (error) {
        console.error(error);
        if (self.alive) self.setState({ problem: "The preview could not be drawn. Your changes are safe and can still be saved." });
      });
    },

    // typing on the page: the words go into the entry as they are typed, and the page is redrawn on leaving them
    listen: function () {
      var self = this;
      var doc = this.frame.contentDocument;
      var editable = function (event) { return event.target.closest && event.target.closest("[data-edit]"); };
      doc.addEventListener("focusin", function (event) {
        var element = editable(event);
        var piece = element && self.chosen.get(element);
        if (piece) self.editing = { element: element, piece: piece, shown: element.textContent, html: element.innerHTML, source: piece.value.slice(piece.start, piece.end) };
      });
      doc.addEventListener("input", function () {
        clearTimeout(self.typing);
        self.typing = setTimeout(self.commit, 300);
      });
      doc.addEventListener("focusout", function () {
        if (!self.editing) return;
        clearTimeout(self.typing);
        self.commit();
        var changed = self.editing.changed;
        self.editing = null;
        if (changed) refreshForm();
        self.schedule(0);
      });
      doc.addEventListener("keydown", function (event) {
        if (!self.editing || (event.key !== "Enter" && event.key !== "Escape")) return;
        event.preventDefault();
        if (event.key === "Escape") self.editing.element.innerHTML = self.editing.html;
        self.editing.element.blur();
      });
      // links and buttons go nowhere in the preview; a click on words that cannot be typed on says where to change them
      doc.addEventListener("click", function (event) {
        event.preventDefault();
        if (!editable(event)) self.explain(event.target);
        else if (self.state.hint) self.setState({ hint: null });
      }, true);
      doc.addEventListener("submit", function (event) { event.preventDefault(); }, true);
    },

    // Where the words under a click come from, when they are not typed on here.
    explain: function (element) {
      var words = Array.from(element.childNodes).filter(function (node) { return node.nodeType === 3; })
        .map(function (node) { return node.nodeValue; }).join(" ").replace(/\s+/g, " ").trim();
      if (!words || !findStore()) return this.state.hint && this.setState({ hint: null });
      var slug = this.props.entry.get("slug");
      var inside = function (selector) { return element.closest(selector); };
      var elsewhere = null;
      if (inside("header, footer, nav, .page-crumbs")) elsewhere = ["site", "This is part of the menu or footer.", "Open Menu & footer"];
      else if (slug === "calendar" && inside('[class*="cal-"]')) elsewhere = ["calendar-dates", "Dates and events are kept in Calendar dates.", "Open Calendar dates"];
      else if (slug === "fees-schedules" && inside('[class*="fee"]')) elsewhere = ["fee-figures", "Fees and bus areas are kept in Fee figures.", "Open Fee figures"];
      var kept = JSON.stringify(this.props.entry.get("data").toJS()).indexOf(words) >= 0 || /\d/.test(words);
      if (elsewhere) this.setState({ hint: { text: elsewhere[1], button: elsewhere[2], slug: elsewhere[0] } });
      else if (slug === "fee-figures" && !kept) this.setState({ hint: { text: "These words belong to the Fees & Schedules page.", button: "Open that page", slug: "fees-schedules" } });
      else if (slug === "calendar-dates" && !kept) this.setState({ hint: { text: "These words belong to the School Calendar page.", button: "Open that page", slug: "calendar" } });
      else if (kept) this.setState({ hint: { text: "Change this one in the form.", button: formOpen ? "" : "Open form" } });
      else this.setState({ hint: { text: "This wording is built into the page design, so it cannot be changed here yet.", button: "" } });
    },

    followHint: function () {
      var slug = this.state.hint.slug;
      this.setState({ hint: null });
      if (!slug) return this.toggleForm();
      var found = findStore().getState().collections.valueSeq().find(function (collection) {
        return collection.get("files") && collection.get("files").some(function (file) { return file.get("name") === slug; });
      });
      if (!found) return;
      // the editor keeps the old page if sent straight from one to another, so go by way of the list
      var list = "#/collections/" + found.get("name");
      window.location.hash = list;
      setTimeout(function () {
        if (window.location.hash === list) window.location.hash = list + "/entries/" + slug; // unless the editor chose to stay
      }, 600);
    },

    commit: function () {
      var editing = this.editing;
      if (!editing) return;
      var piece = editing.piece;
      var element = editing.element;
      var words = element.textContent === editing.shown ? editing.source
        : this.tools.serialize(element, editing.source, piece.raw).replace(/\s*\n\s*/g, " ").trim();
      if (words === piece.value.slice(piece.start, piece.end)) return;
      var previous = piece.value;
      var value = this.tools.rewrite(this.pieces, piece, words);
      if (writeField(this.props.entry.get("slug"), piece.path, previous, value)) editing.changed = true;
    },

    toggleForm: function () {
      var self = this;
      formOpen = !formOpen;
      document.documentElement.classList.toggle("ed-form-open", formOpen);
      this.setState({ formOpen: formOpen }, function () { self.fit(); });
    },

    // a new photo's size decides where the page puts it, so learn it and draw again
    measure: function (path, url) {
      var self = this;
      var image = new this.props.window.Image();
      image.onload = function () {
        sizes[path] = { w: image.naturalWidth, h: image.naturalHeight };
        self.schedule(0);
      };
      image.src = url;
    },

    show: function (next) {
      var doc = this.frame.contentDocument;
      var scroll = doc.documentElement.scrollTop;
      if (this.head !== next.head.innerHTML) {
        this.head = next.head.innerHTML;
        doc.head.innerHTML = this.head;
      }
      Array.from(next.documentElement.attributes).forEach(function (attribute) { doc.documentElement.setAttribute(attribute.name, attribute.value); });
      doc.body.innerHTML = next.body.innerHTML;
      doc.documentElement.style.scrollBehavior = "auto";
      doc.documentElement.scrollTop = scroll;
    },

    choose: function (name) {
      var self = this;
      device = name;
      this.setState({ device: name }, function () { self.fit(); });
    },

    render: function () {
      var self = this;
      var button = function (name, label) {
        return h("button", {
          type: "button",
          className: "sp-device" + (self.state.device === name ? " is-on" : ""),
          "aria-pressed": self.state.device === name,
          onClick: function () { self.choose(name); },
        }, label);
      };
      return h("div", { className: "sp" },
        h("div", { className: "sp-bar" },
          h("button", { type: "button", className: "sp-device sp-form", "aria-pressed": this.state.formOpen, onClick: this.toggleForm },
            this.state.formOpen ? "Hide form" : "Open form"),
          button("computer", "Computer"), button("phone", "Phone"),
          h("span", { className: "sp-hint" }, "Click any text on the page to change it")),
        this.state.problem ? h("p", { className: "sp-problem", role: "alert" }, this.state.problem) : null,
        this.state.hint ? h("p", { className: "sp-note", role: "status" },
          this.state.hint.text,
          this.state.hint.button ? h("button", { type: "button", className: "sp-device", onClick: this.followHint }, this.state.hint.button) : null,
          h("button", { type: "button", className: "sp-device", "aria-label": "Close", onClick: function () { self.setState({ hint: null }); } }, "✕")) : null,
        h("div", { className: "sp-stage", ref: function (node) { self.stage = node; } },
          h("iframe", {
            className: "sp-frame",
            title: "Page preview",
            // no scripts run in the preview, whatever a page's text holds
            srcDoc: "<!doctype html><html><head><meta http-equiv=\"Content-Security-Policy\" content=\"script-src 'none'; object-src 'none'; frame-src https://www.youtube.com https://www.youtube-nocookie.com\"></head><body></body></html>",
            ref: function (node) { self.frame = node; },
            onLoad: function () { self.ready = true; self.head = null; self.editing = null; self.chosen = new Map(); self.listen(); self.fit(); self.schedule(0); },
          })));
    },
  });

  CMS.registerPreviewStyle("/admin/preview.css");

  // Decap looks up a preview by file name inside a files collection, so every file needs its own registration. Keep this list
  // in step with config.yml.
  var FILES = [
    "homepage", "our-story", "fee-figures", "calendar-dates",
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
  FILES.forEach(function (file) {
    CMS.registerPreviewTemplate(file, Preview);
  });
})();
