// What the editor preview needs to draw pages the way the site does: the templates themselves, the other content files and
// every photo's size. Built to /admin/site-data.json; all of it is already public.
import fs from "node:fs";
import path from "node:path";
import { photoSize } from "../eleventy.config.js";

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
  entry.isDirectory() ? walk(path.join(dir, entry.name)) : [path.join(dir, entry.name)]);

export default class {
  data() {
    return { permalink: "/admin/site-data.json", eleventyExcludeFromCollections: true };
  }

  render({ innerPages }) {
    const templates = {};
    for (const dir of ["src/_includes", "src/_layouts"]) {
      for (const name of fs.readdirSync(dir).filter((file) => file.endsWith(".njk"))) templates[name] = fs.readFileSync(path.join(dir, name), "utf8");
    }
    // `files` are the uploads already on the site: anything else in an entry is a new upload the editor has to hand over
    const files = walk("src/assets").map((file) => "/" + path.relative("src", file).split(path.sep).join("/"));
    const photoSizes = {};
    for (const src of files.filter((name) => /\.(png|jpe?g|webp)$/i.test(name))) {
      const size = photoSize(src);
      if (size) photoSizes[src] = size;
    }
    return JSON.stringify({
      templates,
      files,
      photoSizes,
      site: readJson("content/site.json"),
      settings: readJson("content/settings.json"),
      homepage: readJson("content/homepage.json"),
      ourStory: readJson("content/our-story.json"),
      calendar: readJson("content/calendar.json"),
      fees: readJson("content/fees.json"),
      pages: innerPages,
    });
  }
}
