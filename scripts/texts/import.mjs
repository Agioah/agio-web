// Writes the translation of one language (src/texts/<lang>.json) from the answer of a translator.
// The list file is a JSON array of { i, en, es } (the texts to translate, numbered i). The answer file has one line per text:
// "number|translation". The file written is { English: translation }, in the order of the list, with the leading and trailing
// spaces of the English text restored. Nothing is written when a number is missing, when a number is given twice with other
// texts, or when problemsOf (check.mjs) finds a problem: all of them are printed. --allow-problems writes anyway.
// Usage: node scripts/texts/import.mjs <lang> <answer file> <list file> [--out folder] [--allow-problems]
//        (--out writes to another folder, e.g. a scratch folder outside the repository; the default is src/texts)
// Exit codes: 0 written, 1 problems (nothing written, unless --allow-problems), 2 wrong arguments.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { EXTRA_LANGS } from "../../src/config/paths.ts";
import { collect } from "./collect.mjs";
import { problemsOf } from "./check.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const USAGE =
  "usage: node scripts/texts/import.mjs <lang> <answer file> <list file> [--out folder] [--allow-problems]";

function fail(message, code = 2) {
  console.error(message);
  if (code === 2) console.error(USAGE);
  process.exit(code);
}

// The arguments: three positional ones and two options.
const args = process.argv.slice(2);
let out = null;
let allowProblems = false;
const positional = [];
for (let k = 0; k < args.length; k++) {
  if (args[k] === "--out") {
    out = args[++k];
    if (!out) fail("--out needs a folder");
  } else if (args[k] === "--allow-problems") allowProblems = true;
  else if (args[k].startsWith("--")) fail(`unknown option ${args[k]}`);
  else positional.push(args[k]);
}
if (positional.length !== 3) fail("three arguments are needed: the language, the answer file and the list file");
const [lang, answerPath, listPath] = positional;
if (!EXTRA_LANGS.includes(lang))
  fail(`${lang} is not a translated language (${EXTRA_LANGS.join(", ")})`);
const folder = resolve(out ?? join(ROOT, "src", "texts"));

// The list: [{ i, en, es }]. The numbers are unique.
let list;
try {
  list = JSON.parse(readFileSync(resolve(listPath), "utf8"));
} catch (error) {
  fail(`the list file cannot be read as JSON (${error.message})`, 2);
}
if (!Array.isArray(list)) fail("the list file is not a JSON array");
const problems = [];
const seen = new Set();
for (const item of list) {
  if (typeof item?.i !== "number" || typeof item?.en !== "string")
    fail(`a list item has no number i or no English text: ${JSON.stringify(item).slice(0, 90)}`);
  if (seen.has(item.i)) fail(`the list has the number ${item.i} twice`);
  seen.add(item.i);
}

// The answer: "number|translation" per line. The first line that repeats a number with other text is a problem.
const answers = new Map();
const lines = readFileSync(resolve(answerPath), "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
lines.forEach((line, at) => {
  if (!line.trim()) return;
  const bar = line.indexOf("|");
  const number = bar < 0 ? "" : line.slice(0, bar).trim();
  if (!/^\d+$/.test(number)) {
    problems.push(`answer line ${at + 1}: not "number|translation": ${line.slice(0, 90)}`);
    return;
  }
  const n = Number(number);
  const text = line.slice(bar + 1).trim();
  if (!seen.has(n)) {
    problems.push(`answer line ${at + 1}: the number ${n} is not in the list`);
    return;
  }
  if (answers.has(n)) {
    if (answers.get(n) !== text)
      problems.push(`number ${n} is given twice with other texts: "${answers.get(n)}" and "${text}"`);
    return;
  }
  answers.set(n, text);
});

// The file: the English text as the key, the translation with the English spaces restored.
const texts = {};
for (const item of list) {
  const translation = answers.get(item.i);
  if (translation === undefined) {
    problems.push(`number ${item.i} is missing in the answer: ${JSON.stringify(item.en).slice(0, 90)}`);
    continue;
  }
  if (translation === "") {
    problems.push(`number ${item.i} has an empty translation: ${JSON.stringify(item.en).slice(0, 90)}`);
    continue;
  }
  const lead = item.en.match(/^\s*/)[0];
  const trail = item.en.match(/\s*$/)[0];
  const value = `${lead}${translation}${trail}`;
  if (Object.hasOwn(texts, item.en)) {
    if (texts[item.en] !== value)
      problems.push(`the English text of number ${item.i} is in the list twice with other translations`);
    continue;
  }
  texts[item.en] = value;
}

// The sources decide what is checked: problemsOf reports the missing, empty and extra keys too.
process.chdir(ROOT);
problems.push(...problemsOf(lang, texts, collect()));

for (const problem of problems) console.error(problem);
if (problems.length && !allowProblems) {
  console.error(`import: ${problems.length} problem(s), nothing written. Fix the answer or pass --allow-problems.`);
  process.exit(1);
}

mkdirSync(folder, { recursive: true });
const file = join(folder, `${lang}.json`);
writeFileSync(file, `${JSON.stringify(texts, null, 2)}\n`);
console.log(
  `import: ${Object.keys(texts).length} texts written to ${file}` +
    (problems.length ? ` (${problems.length} problem(s), written with --allow-problems)` : ""),
);
