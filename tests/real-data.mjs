// Checks the module against the real databases: loads Automated Animations' and Sequencer's own code and a JB2A module
// from local copies, runs main.js in a small Foundry stub, then checks what Automated Animations would play.
//
//   node tests/real-data.mjs [JB2A folder]
//
// Env: AA (source checkout of Automated Animations, 8.0.8+), SEQUENCER (source checkout with node_modules), FOUNDRY.
// Contains no JB2A data and must stay that way.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

const GH = path.resolve(import.meta.dirname, "../..");
const newest = (prefix) => fs.readdirSync(GH).filter((f) => f.startsWith(prefix)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
const jb2aFolder = path.resolve(process.argv[2] ?? path.join(os.homedir(), "Downloads/jb2a_patreon"));
const AA = process.env.AA ?? path.join(GH, "autoanimations");
const SEQUENCER = process.env.SEQUENCER ?? path.join(GH, "FoundryVTT-Sequencer");
const FOUNDRY = process.env.FOUNDRY ?? path.join(GH, newest("FoundryVTT-Node-14"));

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "njaa-"));
process.on("exit", () => fs.rmSync(temp, { recursive: true, force: true }));
const load = (file) => import(pathToFileURL(file).href);

// Foundry stub
await load(path.join(FOUNDRY, "common/primitives/_module.mjs"));
const utils = await load(path.join(FOUNDRY, "common/utils/helpers.mjs"));
const hooks = {};
const modules = {};
const settings = { "niks-jb2a-for-aa.enabled": true, "autoanimations.jb2aLocation": "" };
const extensions = (list) => Object.fromEntries(list.split(" ").map((ext) => [ext, ""]));
const messages = [];
const note = (message) => messages.push(message);
Object.assign(globalThis, {
   foundry: { utils, applications: { api: { ApplicationV2: class {} } } },
   CONST: { FILE_CATEGORIES: { IMAGE: extensions("gif jpg png webp"), VIDEO: extensions("mp4 webm"), AUDIO: extensions("mp3 ogg wav") } },
   Hooks: {
      on: (name, fn) => { (hooks[name] ??= []).push(fn); },
      once: (name, fn) => { (hooks[name] ??= []).push(fn); },
      callAll: (name, ...args) => hooks[name]?.forEach((fn) => fn(...args)),
   },
   ui: { notifications: { error: note, warn: note, info: () => {} } },
   game: {
      user: { isGM: true }, system: { id: "dnd5e" }, modules: { get: (id) => modules[id] },
      settings: { settings: new Map(), register() {}, registerMenu() {}, get: (scope, key) => settings[`${scope}.${key}`] },
      i18n: {
         translations: JSON.parse(fs.readFileSync(path.join(AA, "lang/en.json"))),
         has(key) { return typeof utils.getProperty(this.translations, key) === "string"; },
         localize(key) { return this.has(key) ? utils.getProperty(this.translations, key) : key; },
      },
   },
});
if (!Array.prototype.deepFlatten) { Object.defineProperty(Array.prototype, "deepFlatten", { value() { return this.flat(Infinity); } }); }

// Sequencer's and AA's own code
const esbuild = createRequire(path.join(SEQUENCER, "package.json"))("esbuild");
const bundle = async (name, contents, plugins = []) => {
   const outfile = path.join(temp, `${name}.mjs`);
   await esbuild.build({ stdin: { contents, resolveDir: temp }, bundle: true, format: "esm", platform: "node", outfile, logLevel: "error", nodePaths: [path.join(SEQUENCER, "node_modules")], plugins });
   return load(outfile);
};
fs.writeFileSync(path.join(temp, "stub.js"), "export default {};");
const stubs = { name: "stubs", setup: (build) => build.onResolve({ filter: /loadingBar|sequencer-file-cache/ }, () => ({ path: path.join(temp, "stub.js") })) };
const { default: Database } = await bundle("sequencer", `export { default } from ${JSON.stringify(path.join(SEQUENCER, "src/modules/sequencer-database.js"))}`, [stubs]);
globalThis.Sequencer = { Database };
const aa = await bundle("aa", `export * from ${JSON.stringify(path.join(AA, "src/database/databaseSort.js"))}`);
globalThis.AutomatedAnimations = { refreshDatabase: aa.refreshDatabase };

// JB2A and this module
const manifest = JSON.parse(fs.readFileSync(path.join(jb2aFolder, "module.json")));
const jb2aScript = path.join(temp, "jb2a.mjs");
fs.copyFileSync(path.join(jb2aFolder, "scripts/jb2a_sequencer.js"), jb2aScript);
const jb2aExports = Object.values(await load(jb2aScript));
const jb2a = jb2aExports.find((value) => typeof value === "object");
await jb2aExports.find((value) => typeof value === "function")("modules");
const apiKey = manifest.id === "jb2a_patreon" ? "patreonDatabase" : "freeDatabase";
modules[manifest.id] = { active: true, version: manifest.version, api: { [apiKey]: jb2a } };
modules["niks-jb2a-for-aa"] = {};
Database.registerEntries("jb2a", jb2a);
const { collectFiles, jb2aLeaves, SECTIONS } = await load(path.resolve(import.meta.dirname, "../scripts/mapper.js"));
await load(path.resolve(import.meta.dirname, "../scripts/main.js"));
Hooks.callAll("init");
let before;
hooks["aa.ready"].unshift((database) => { before = structuredClone(database); });
await aa.initializeAADB();

// Checks
let failures = 0;
const check = (name, problems) => {
   if (problems.length) { failures++; }
   console.log(`${problems.length ? "FAIL" : "ok  "} ${name}${problems.length ? `: ${problems.length}, e.g. ${problems.slice(0, 5).join(", ")}` : ""}`);
};
const database = aa.aaDatabase;
const colors = [];
for (const section of SECTIONS) {
   const walk = (node, keys) => {
      for (const [key, value] of Object.entries(node)) {
         if (key.startsWith("_")) { continue; }
         if (keys.length < 4) { walk(value, [...keys, key]); } else { colors.push({ section, path: [...keys, key].join("."), value }); }
      }
   };
   walk(database[section], [section]);
}
const isRange = (section) => section === "range" || section === "return";
const { summary } = modules["niks-jb2a-for-aa"].api;
console.log(summary.source, summary.added, `known ${summary.known}, beside AA's ${summary.besideAA}, returns without a throw ${summary.noThrow}`);

check("no warnings or failed entries", [...messages, ...summary.failed.map(({ path: p }) => p)]);
check("all leaves have AA's shape", colors.filter(({ section, value }) => (isRange(section) ? Array.isArray(value) || !Object.entries(value).every(([k, v]) => k.startsWith("_") || Array.isArray(v)) : !Array.isArray(value))).map((c) => c.path));
check("menu keys have a name", [...new Set(colors.flatMap(({ path: p }) => p.split(".").slice(1).map((key, i) => ["menuTypes", "animations", "variants", "colors"][i] + "." + key)))]
   .filter((key) => !game.i18n.has(`autoanimations.${key}`) && summary.source.includes("patreon") && !/^colors\.multi/.test(key)));
const lost = [];
(function compare(old, now, keys) {
   for (const [key, value] of Object.entries(old)) {
      if (value && typeof value === "object" && !Array.isArray(value)) { compare(value, now?.[key], [...keys, key]); }
      else if (JSON.stringify(now?.[key] ?? null) !== JSON.stringify(value)) { lost.push([...keys, key].join(".")); }
   }
})(Object.fromEntries(SECTIONS.map((s) => [s, before[s]])), database, []);
check("AA's own animations are unchanged", lost);

const files = collectFiles(database);
const leaves = [...jb2aLeaves(jb2a)].filter((leaf) => !leaf.files[0].includes("/Library/TMFX/"));
const missing = leaves.filter((leaf) => ![...collectFiles(leaf.files)].every((file) => files.has(file)));
check("every JB2A animation is there (except returns without a throw)", missing.length === summary.noThrow ? [] : missing.map((leaf) => leaf.keys.join(".")));

const byDistance = new Map();
for (const { section, value } of colors) {
   if (section !== "range") { continue; }
   for (const [distance, list] of Object.entries(value)) { if (!distance.startsWith("_")) { for (const file of collectFiles(list)) { byDistance.set(`${distance}|${file}`, [...(byDistance.get(`${distance}|${file}`) ?? []), value]); } } }
}
const rangeColors = Object.groupBy(leaves.filter((leaf) => /^\d+ft$/.test(leaf.keys.at(-1)) && !leaf.keys.includes("return")), (leaf) => leaf.keys.slice(0, -1).join("."));
check("range colors have all of JB2A's distances", Object.entries(rangeColors).filter(([, group]) => {
   const places = group.map((leaf) => byDistance.get(`${leaf.keys.at(-1)}|${[...collectFiles(leaf.files)][0]}`) ?? []);
   return places.some((p) => p.length) && !places.flat().some((node) => places.every((p) => p.includes(node)));
}).map(([key]) => key));

check("Sequencer finds exactly the files of each color", colors.filter(({ section, path: p, value }) => {
   const entries = [Database.getEntry(`autoanimations.${p}`, { softFail: true })].flat();
   return isRange(section) ? entries.length !== 1 || entries[0].dbPath !== `autoanimations.${p}` : entries.length !== value.length;
}).map((c) => c.path));
process.exitCode = failures ? 1 : 0;
