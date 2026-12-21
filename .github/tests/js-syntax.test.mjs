import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const javascriptFiles = [
  "tree-core.js",
  "tree-data.js",
  "tree-edit-auth-guard.js",
  "tree-inline-actions.js",
  "tree-interactions.js",
  "tree-onboarding.js",
  "smart-inline-member-add.js",
  "name-review.js"
];

function parseAsModule(source, label) {
  execFileSync(process.execPath, ["--input-type=module", "--check"], {
    input: source,
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"]
  });
}

for (const file of javascriptFiles) {
  test("JavaScript syntax: " + file, () => {
    parseAsModule(readFileSync(file, "utf8"), file);
  });
}

const html = readFileSync("index.html", "utf8");
const inlineScripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
  .map((match, index) => ({
    index: index + 1,
    attributes: match[1] || "",
    source: match[2] || ""
  }))
  .filter(item => item.source.trim().length > 0);

for (const item of inlineScripts) {
  test("Inline JavaScript in index.html #" + item.index, () => {
    parseAsModule(item.source, "index.html script #" + item.index);
  });
}
