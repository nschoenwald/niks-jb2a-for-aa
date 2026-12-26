import assert from "node:assert/strict";
import { test } from "node:test";
import { brokenChoices } from "../scripts/choices.js";

const database = {
   range: { _template: "ranged", weapon: { fork: { "01": { white: {} }, "02": { white: {} } }, arrow: { "01": { white: {} } } } },
   return: { weapon: { fork: { "01": { white: {} } } } },
   static: { spell: { shield: { "01": { _markers: {}, blue: ["a"] } } } },
};
const video = (menuType, animation, variant, color, more) => ({ menuType, animation, variant, color, ...more });
const range = (v, isReturning = false) => ({ menu: "range", primary: { video: { dbSection: "range", ...v }, options: { isReturning } } });

test("existing choices are fine, also with a random color", () => {
   assert.deepEqual(brokenChoices(range(video("weapon", "fork", "01", "white"), true), database), []);
   assert.deepEqual(brokenChoices(range(video("weapon", "fork", "01", "random")), database), []);
});

test("a missing color, variant or animation is reported with its path", () => {
   for (const v of [["weapon", "fork", "01", "red"], ["weapon", "fork", "03", "random"], ["weapon", "gone", "01", "white"], ["weapon", "fork", "01", "_markers"]]) {
      assert.deepEqual(brokenChoices(range(video(...v)), database), [{ part: "primary", reason: "missing", path: `range.${v.join(".")}` }]);
   }
});

test("Return Animation without a return version is reported", () => {
   assert.equal(brokenChoices(range(video("weapon", "fork", "02", "white"), true), database)[0].reason, "return");
   // AA ignores the option for throws it has no return versions of at all
   assert.deepEqual(brokenChoices(range(video("weapon", "arrow", "01", "white"), true), database), []);
});

test("custom files, disabled parts and sound-only entries are not checked", () => {
   const gone = video("x", "x", "x", "x");
   assert.deepEqual(brokenChoices(range({ ...gone, enableCustom: true, customPath: "a.webm" }), database), []);
   assert.deepEqual(brokenChoices({ ...range(gone), soundOnly: { sound: { enable: true } } }, database), []);
   const entry = { ...range(video("weapon", "fork", "01", "white")), source: { enable: false, video: gone }, target: { enable: true, video: gone } };
   assert.deepEqual(brokenChoices(entry, database).map(({ part }) => part), ["target"]);
});

test("presets and the range switch are checked in their own sections", () => {
   const gone = video("x", "x", "x", "x");
   const preset = (presetType, data) => brokenChoices({ menu: "preset", presetType, data }, database).map(({ path }) => path.split(".")[0]);
   assert.deepEqual(preset("dualattach", { video: gone }), ["range"]);
   assert.deepEqual(preset("proToTemp", { projectile: gone, preExplosion: { enable: false, ...gone }, explosion: gone }), ["range", "static"]);
   assert.deepEqual(preset("teleportation", { start: { enable: true, ...gone }, between: { enable: true, ...gone }, end: { enable: false, ...gone } }), ["static", "range"]);
   assert.deepEqual(preset("thunderwave", { video: gone }), []);
   const melee = (switchType) => brokenChoices({ menu: "melee", primary: { video: { dbSection: "static", ...video("spell", "shield", "01", "blue") } },
      meleeSwitch: { video: gone, options: { switchType } } }, database).map(({ part }) => part);
   assert.deepEqual(melee("custom"), ["meleeSwitch"]);
   assert.deepEqual(melee("on"), []);
});
