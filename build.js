"use strict";

const fs = require("fs");
const path = require("path");

const ROOT_DIR = __dirname;
const MELODII_DIR = path.join(ROOT_DIR, "Melodii");
const DIST_DIR = path.join(ROOT_DIR, "dist");
const DIST_MELODII_DIR = path.join(DIST_DIR, "Melodii");
const INDEX_FILE = path.join(ROOT_DIR, "index.html");

fs.rmSync(DIST_DIR, { recursive: true, force: true });
fs.mkdirSync(DIST_MELODII_DIR, { recursive: true });
fs.mkdirSync(MELODII_DIR, { recursive: true });

fs.copyFileSync(INDEX_FILE, path.join(DIST_DIR, "index.html"));

const entries = fs.readdirSync(MELODII_DIR, { withFileTypes: true });
const files = entries
  .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".mp3"))
  .map((entry) => entry.name)
  .sort((a, b) => a.localeCompare(b, "ro", { numeric: true, sensitivity: "base" }));

for (const filename of files) {
  fs.copyFileSync(path.join(MELODII_DIR, filename), path.join(DIST_MELODII_DIR, filename));
}

const tracks = files.map((filename, idx) => ({
  number: idx + 1,
  label: "Melodia Nr. " + (idx + 1),
  filename,
  url: "/Melodii/" + encodeURIComponent(filename),
}));

fs.writeFileSync(
  path.join(DIST_DIR, "melodii.json"),
  JSON.stringify({ tracks }, null, 2) + "\n",
  "utf8"
);

console.log(`Build complet: ${tracks.length} melodii MP3 pregatite in dist/`);
