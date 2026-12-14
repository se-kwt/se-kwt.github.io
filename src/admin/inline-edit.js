// Typing on the preview. `editablePieces` lists every run of words in an entry and where it sits in its field. `mark` tags each
// with an invisible character, so the page drawn from the marked entry says where each word came from; `makeEditable` reads
// those tags, removes them and makes the words editable; `rewrite` puts an edit back into the field, leaving the rest exactly
// as it was. Words that are not shown as written, or could not be saved without losing something, are left to the form.

// fields that hold settings, addresses or files, never words to edit on the page
const NOT_TEXT = /^(type|style|src|url|link|path|href|linkHref|buttonPath|icon|pageVariant|amenityStyle|sectionStyle|category|video|videoUrl|poster|file|cover|email|placeholder|raw|blankLineBefore|origin|pending|head[A-Z].*|.*DataK)$/;
const ADDRESS = /^(\/|https?:|mailto:|tel:|assets\/|\d{4}-\d{2}-\d{2})/; // addresses and dates

export const plain = (text) => String(text).replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/\.\.\./g, "…").replace(/\s+/g, " ").trim();
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " ", mdash: "-", ndash: "-", rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', middot: "·", copy: "©", rarr: "→", hellip: "…" };
const textOf = (html) => plain(html.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, "").replace(/&(#?\w+);/g, (whole, name) => ENTITIES[name] ?? whole));

function stringPieces(value, markdownIt) {
  const found = [];
  const lineStart = [0];
  for (let i = 0; i < value.length; i++) if (value[i] === "\n") lineStart.push(i + 1);
  let from = 0;
  const read = (a, b) => ({ start: a, end: b, text: textOf(markdownIt.renderInline(value.slice(a, b).replace(/==/g, ""))) });
  const said = (part) => /[\p{L}\p{N}]/u.test(part.text);
  const add = (start, end) => {
    from = end;
    // "[AIIS to confirm: …]" notes are for the school and some pages leave them out, so a run holding one is known both
    // whole and as the words either side of it; whichever the page shows is edited.
    const note = value.slice(start, end).search(NOTE) >= 0;
    const parts = shownParts(value, start, end).map(([a, b]) => read(a, b)).filter(said);
    if (!note) found.push(...parts);
    else if (parts.length) found.push({ ...parts[0], whole: read(start, end) }, ...parts.slice(1));
    else found.push(...[read(start, end)].filter(said));
  };
  for (const token of markdownIt.parse(value, {})) {
    if (token.map) from = Math.max(from, lineStart[token.map[0]] ?? from);
    if (token.type === "inline" && token.content) {
      const lines = token.content.split("\n");
      const start = value.indexOf(lines[0], from);
      if (start < 0) continue;
      let end = start + lines[0].length;
      for (const line of lines.slice(1)) {
        const at = value.indexOf(line, end);
        if (at >= 0) end = at + line.length;
      }
      add(start, end);
    } else if (token.type === "html_block") {
      for (const match of token.content.matchAll(/(?<=>|^)[^<>]*[^<>\s][^<>]*(?=<|$)/g)) {
        const words = match[0].trim();
        const start = value.indexOf(words, from);
        if (start >= 0) add(start, start + words.length);
      }
    }
  }
  return found;
}

const NOTE = /:?\s*\[AIIS to [^\]]*\]/g;
// Notation around a whole run (italics, a link, an underline) stays where it is; only the words inside are replaced.
const WRAPPERS = [/^(<(em|strong|span|b|i)\b[^>]*>)((?:(?!<\/?\2\b)[\s\S])+)<\/\2>$/, /^(\[)()([^\]]+)\]\([^)\s]*\)$/, /^(\*\*|==|\*)()((?:(?!\1)[\s\S])+)\1$/];

function shownParts(value, start, end) {
  const source = value.slice(start, end);
  const spans = [];
  let at = 0;
  for (const note of source.matchAll(NOTE)) { spans.push([at, note.index]); at = note.index + note[0].length; }
  spans.push([at, source.length]);
  return spans.map(([a, b]) => {
    // the punctuation left behind by a note stays where it is
    let text = a ? source.slice(a, b).replace(/^\s*[.,;:]/, (mark) => " ".repeat(mark.length)) : source.slice(a, b);
    let from = start + a + (text.length - text.trimStart().length);
    text = text.trim();
    for (let i = 0; i < WRAPPERS.length; i++) {
      const wrapped = text.match(WRAPPERS[i]);
      if (!wrapped) continue;
      from += wrapped[1].length;
      text = wrapped[3];
      i = -1;
    }
    return [from, from + text.length];
  }).filter(([a, b]) => b > a);
}

// Some layouts show one line of text as two or more things: "Name: a, b, c" as a heading and a list, "Report 2023–2024" as a
// title and large years. Each is edited on its own.
function splitPieces(piece, parent) {
  const source = piece.value.slice(piece.start, piece.end);
  let cuts = [];
  if (parent?.type === "points" && parent.style === "groups" && source.includes(":")) {
    const colon = source.indexOf(":");
    cuts = [[colon, colon + 1], ...[...source.matchAll(/,/g)].filter((m) => m.index > colon).map((m) => [m.index, m.index + 1])];
  } else if (parent?.type === "points") {
    const years = source.match(/(\s+)\d{4}\s*[–-]\s*\d{4}$/);
    if (years) cuts = [[years.index, years.index + years[1].length]];
  }
  if (!cuts.length) return [piece];
  const parts = [];
  let at = 0;
  for (const [from, to] of [...cuts, [source.length, source.length]]) {
    const words = source.slice(at, from);
    const start = piece.start + at + (words.length - words.trimStart().length);
    const text = textOf(words);
    if (text) parts.push({ ...piece, start, end: start + words.trim().length, text });
    at = to;
  }
  return parts;
}

export function editablePieces(data, markdownIt) {
  const pieces = [];
  const walk = (value, path, key, parent) => {
    if (typeof value === "string") {
      if (NOT_TEXT.test(key) || ADDRESS.test(value)) return;
      for (const piece of stringPieces(value, markdownIt)) pieces.push(...splitPieces({ ...piece, path, value, raw: Boolean(parent?.raw) }, parent));
    } else if (Array.isArray(value)) value.forEach((item, i) => walk(item, [...path, i], key, parent));
    else if (value && typeof value === "object") for (const name of Object.keys(value)) walk(value[name], [...path, name], name, value);
  };
  walk(data, [], "");
  return pieces;
}

const samePath = (a, b) => a.length === b.length && a.every((part, i) => part === b[i]);

// The new value of the piece's field. The other pieces of that field move with it, so a second edit keeps the first.
export function rewrite(pieces, piece, replacement) {
  const value = piece.value.slice(0, piece.start) + replacement + piece.value.slice(piece.end);
  const moved = replacement.length - (piece.end - piece.start);
  for (const other of pieces) {
    if (!samePath(other.path, piece.path)) continue;
    other.value = value;
    if (other !== piece && other.start >= piece.end) { other.start += moved; other.end += moved; }
  }
  piece.value = value;
  piece.end += moved;
  return value;
}

// What an edited element now says, in the notation its field already uses: the form's marks (**bold**, [link](address)), or
// HTML where the field is written that way. `source` is what the words were before; `raw` fields are HTML through and through.
export function serialize(node, source = "", raw = false) {
  const written = (...tags) => raw || tags.some((tag) => new RegExp("<" + tag + "\\b", "i").test(source));
  const asHtml = (child, tag, inner) => "<" + tag + Array.from(child.attributes, (one) => " " + one.name + '="' + one.value.replace(/"/g, "&quot;") + '"').join("") + ">" + inner + "</" + tag + ">";
  const read = (parent) => {
    let out = "";
    for (const child of parent.childNodes) {
      if (child.nodeType === 3) { out += child.nodeValue.replace(/\u00a0/g, " ").replace(/</g, "&lt;"); continue; }
      if (child.nodeType !== 1 || /^(svg|img|style|script)$/i.test(child.tagName)) continue;
      const inner = read(child);
      const tag = child.tagName.toLowerCase();
      if (tag === "br") out += "<br>";
      else if (tag === "strong" || tag === "b") out += written("strong", "b") ? asHtml(child, tag, inner) : "**" + inner + "**";
      else if (tag === "em" || tag === "i") out += !inner ? "" : written("em", "i") ? asHtml(child, tag, inner) : "*" + inner + "*";
      else if (tag === "code") out += written("code") ? asHtml(child, tag, inner) : "`" + inner + "`";
      else if (tag === "a") out += written("a") ? asHtml(child, tag, inner) : "[" + inner + "](" + child.getAttribute("href") + ")";
      else if (source.includes("==") && child.classList.contains("hl")) out += "==" + inner + "==";
      else out += inner;
    }
    return out;
  };
  return read(node);
}

// one private-use character per piece
const FIRST_MARK = 0xe100;
const MARKS = /[\ue100-\uf8ff]/g;
const ENCODED_MARKS = /%E[EF]%[89AB][0-9A-F]%[89AB][0-9A-F]/g; // the same, inside a link address
const BEFORE_WORDS = /^(?:&#?\w+;|<[^>]*>|[^\p{L}\p{N}&<])*/u;

// A copy of `data` with piece number n tagged just before its first letter, where it cannot upset the notation.
export function mark(data, pieces) {
  const copy = JSON.parse(JSON.stringify(data));
  const fields = new Map();
  pieces.forEach((piece, n) => {
    if (n > MARKS_AVAILABLE) return;
    const source = piece.value.slice(piece.start, piece.end);
    const skip = source.match(BEFORE_WORDS)[0].length;
    const at = piece.start + (skip < source.length ? skip : source.length);
    const key = JSON.stringify(piece.path);
    if (!fields.has(key)) fields.set(key, { path: piece.path, value: piece.value, inserts: [] });
    fields.get(key).inserts.push([at, String.fromCharCode(FIRST_MARK + n)]);
  });
  for (const { path, value, inserts } of fields.values()) {
    let marked = value;
    for (const [at, character] of inserts.sort((a, b) => b[0] - a[0])) marked = marked.slice(0, at) + character + marked.slice(at);
    let holder = copy;
    for (const part of path.slice(0, -1)) holder = holder[part];
    holder[path[path.length - 1]] = marked;
  }
  return copy;
}
const MARKS_AVAILABLE = 0xf8ff - FIRST_MARK;

export const unmark = (text) => text.replace(MARKS, "").replace(ENCODED_MARKS, "");

const SKIP = "nav, .page-crumbs, svg, select, option, template, script, style";

// The words under `root` as one run, spelled as `plain` spells them, with where each character sits.
function readWords(root) {
  let text = "";
  const starts = [];
  const ends = [];
  const put = (characters, node, from, to) => {
    if (characters === " " && (!text || text.endsWith(" "))) return;
    text += characters;
    starts.push([node, from]);
    ends.push([node, to]);
  };
  const walk = (element) => {
    for (const node of element.childNodes) {
      if (node.nodeType === 3) {
        const raw = node.nodeValue;
        for (let i = 0; i < raw.length; i++) {
          if (raw.startsWith("...", i)) { put("…", node, i, i + 3); i += 2; continue; }
          const one = raw[i];
          put(/\s/.test(one) ? " " : /[‘’]/.test(one) ? "'" : /[“”]/.test(one) ? '"' : /[–—]/.test(one) ? "-" : one, node, i, i + 1);
        }
      } else if (node.nodeType === 1 && !node.matches(SKIP)) {
        if (node.tagName === "BR") put(" ", node, 0, 0);
        walk(node);
      }
    }
  };
  walk(root);
  return { text, starts, ends };
}

const wordsOf = (element) => readWords(element).text.trim();
const bare = (text) => !text.replace(/\s/g, "");

// The element that holds exactly the words from `start` to `end`: one already there, or a new one put around them when they
// share their box with something else. Null when the words cannot be boxed without cutting through other markup.
function box(root, start, end, words) {
  let holder = start[0].parentNode;
  while (holder !== root && !holder.contains(end[0])) holder = holder.parentNode;
  if (wordsOf(holder) === words) return { element: holder, undo: () => {} };

  const childOf = (node) => { while (node.parentNode !== holder) node = node.parentNode; return node; };
  let first = childOf(start[0]);
  let last = childOf(end[0]);
  const doc = root.ownerDocument;
  // nothing but space may come before the words inside the first child, or after them inside the last
  const range = doc.createRange();
  if (first !== start[0]) {
    range.setStart(first, 0);
    range.setEnd(start[0], start[1]);
    if (!bare(range.toString())) return null;
  }
  if (last !== end[0]) {
    range.setStart(end[0], end[1]);
    range.setEnd(last, last.childNodes.length);
    if (!bare(range.toString())) return null;
  }
  if (last === end[0] && end[1] < last.nodeValue.length) last.splitText(end[1]);
  if (first === start[0] && start[1] > 0) {
    const rest = first.splitText(start[1]);
    if (last === first) last = rest;
    first = rest;
  }
  // a made-up tag name, so no style of the website's applies to it
  const element = doc.createElement("edit-words");
  holder.insertBefore(element, first);
  while (element.nextSibling) {
    const node = element.nextSibling;
    element.appendChild(node);
    if (node === last) break;
  }
  return { element, undo: () => element.replaceWith(...element.childNodes) };
}

// Browsers show every space and line break of editable text, and no style can stop them: drop the ones a page's code has for
// its own layout, which a visitor never sees.
function tidy(element) {
  const walk = (parent) => {
    for (const node of parent.childNodes) {
      if (node.nodeType === 1) { walk(node); continue; }
      if (node.nodeType !== 3) continue;
      let text = node.nodeValue.replace(/[ \t\r\n]+/g, " ");
      const before = node.previousSibling;
      if (before ? before.nodeName === "BR" : parent === element && /^\s*\n/.test(node.nodeValue)) text = text.replace(/^ /, "");
      if (parent === element && !node.nextSibling && /\n\s*$/.test(node.nodeValue)) text = text.replace(/ $/, "");
      if (text !== node.nodeValue) node.nodeValue = text;
    }
  };
  walk(element);
}

// Makes the words of `pieces` editable where they appear under `root`, which was drawn from `mark(data, pieces)`, and takes the
// tags out again. Each editable element gets data-edit="n"; returns a map from element to piece.
export function makeEditable(root, pieces, markdownIt) {
  const doc = root.ownerDocument;
  // how a piece of notation is drawn, to check that saving an element's words would lose nothing
  const drawn = (markup) => {
    const holder = doc.createElement("div");
    holder.innerHTML = markdownIt.renderInline(markup.replace(/==/g, ""));
    return plain(holder.innerHTML.replace(/\s*<br>\s*/g, "<br>"));
  };

  const places = [];
  const attributes = [];
  for (const element of [root, ...root.querySelectorAll("*")]) {
    for (const attribute of element.attributes) if (unmark(attribute.value) !== attribute.value) attributes.push(attribute);
    for (const node of element.childNodes) {
      if (node.nodeType !== 3 || !node.nodeValue.match(MARKS)) continue;
      let at = 0;
      for (const part of node.nodeValue.split(/([\ue100-\uf8ff])/)) {
        if (part.length === 1 && part >= "\ue100" && part <= "\uf8ff") places.push({ node, at, piece: pieces[part.charCodeAt(0) - FIRST_MARK] });
        else at += part.length;
      }
      node.nodeValue = unmark(node.nodeValue);
    }
  }
  for (const attribute of attributes) attribute.value = unmark(attribute.value);
  // a <template> keeps its content apart from the page, out of reach of the walk above
  for (const template of root.querySelectorAll("template")) template.innerHTML = unmark(template.innerHTML);

  // where each tag now falls in the page's words
  const page = readWords(root);
  const firsts = new Map(page.starts.map(([node], i) => [node, i]).reverse()); // reversed, so the first one wins
  for (const place of places) {
    let i = firsts.get(place.node) ?? -1;
    while (i >= 0 && i < page.text.length && page.starts[i][0] === place.node && page.starts[i][1] < place.at) i++;
    place.index = i;
  }

  // a run shown with its note is taken whole, and the words either side of the note with it
  const taken = new Set();
  for (const { piece, index } of places) {
    if (!piece?.whole || index < 0) continue;
    const from = page.text.lastIndexOf(piece.whole.text, index);
    if (from < 0 || from + piece.whole.text.length <= index) continue;
    const { whole } = piece;
    for (const other of pieces) {
      if (other !== piece && JSON.stringify(other.path) === JSON.stringify(piece.path) && other.start >= whole.start && other.end <= whole.end) taken.add(other);
    }
    Object.assign(piece, whole);
    delete piece.whole;
  }

  const chosen = new Map();
  // last first: cutting a text in two leaves everything before the cut where it was
  for (const { piece, index } of places.reverse()) {
    if (!piece || index < 0 || taken.has(piece)) continue;
    const length = piece.text.length;
    let from = page.text.lastIndexOf(piece.text, index);
    if (from < 0 || from + length <= index) {
      from = page.text.indexOf(piece.text, index);
      if (from < 0 || !bare(page.text.slice(index, from))) continue;
    }
    const found = box(root, page.starts[from], page.ends[from + length - 1], piece.text);
    if (!found) continue;
    const { element, undo } = found;
    const source = piece.value.slice(piece.start, piece.end);
    if (element.closest(SKIP) || [...chosen.keys()].some((other) => other.contains(element) || element.contains(other))
      || drawn(serialize(element, source, piece.raw)) !== drawn(source)) {
      undo();
      continue;
    }
    tidy(element);
    element.setAttribute("contenteditable", "plaintext-only");
    element.setAttribute("spellcheck", "true");
    chosen.set(element, piece);
  }
  // numbered in page order
  const sorted = new Map([...chosen].reverse());
  [...sorted.keys()].forEach((element, n) => element.setAttribute("data-edit", String(n)));
  return sorted;
}
