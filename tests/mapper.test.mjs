// Run with: node --test "tests/*.test.mjs". Made-up databases in the shape of JB2A's and AA's, no JB2A files or lists.
import assert from "node:assert/strict";
import { test } from "node:test";
import { extendDatabase } from "../scripts/mapper.js";

const jb = (path) => `modules/jb2a_patreon/Library/${path}`;
const generic = (path) => jb(`Generic/${path}.webm`);
const ranged = (name, distances) => Object.fromEntries(distances.map((d) => [d, generic(`Weapon_Attacks/Ranged/${name}_${d}`)]));
const aaRanged = (name, distances) => Object.fromEntries(Object.entries(ranged(name, distances)).map(([d, file]) => [d, [file]]));
const FT = ["15ft", "30ft"];

test("a new color goes next to AA's colors, under AA's name", () => {
   const aa = { static: { marker: { aaname: { "01": { blue: [generic("Marker/A_Blue")] } } } } };
   const result = extendDatabase({ jb_name: { loop: { blue: generic("Marker/A_Blue"), dark_red: generic("Marker/A_DarkRed") } } }, aa);
   assert.deepEqual(aa.static.marker, { aaname: { "01": { blue: [generic("Marker/A_Blue")], darkred: [generic("Marker/A_DarkRed")] } } });
   assert.equal(result.besideAA, 1);
   assert.equal(result.known, 1);
   assert.equal(result.labels.colors.darkred, "Dark Red");
});

test("an unknown animation is placed by its folder, with JB2A's template and markers", () => {
   const markers = { loop: { start: 1, end: 2 } };
   const aa = { range: { _template: "ranged" }, static: {} };
   extendDatabase({
      jet: { "01": { red: ranged("Jet", FT) } },
      star: { complete: { _markers: markers, blue: generic("Marker/Star") } },
   }, aa);
   assert.deepEqual(aa.range.weapon.jet["01"].red, { ...aaRanged("Jet", FT), _template: "default" });
   assert.deepEqual(aa.static.marker.star.complete, { blue: [generic("Marker/Star")], _markers: markers });
});

test("a distance that two animations share is in both", () => {
   const shared = { "05ft": generic("RangedSpell/Shared_05ft") };
   const jb2a = { _template: "ranged", bolt: {
      projectile: { blue: { ...shared, "15ft": generic("RangedSpell/P_15ft") } },
      instant: { blue: { ...shared, "15ft": generic("RangedSpell/I_15ft") } },
   } };
   const aa = {};
   extendDatabase(jb2a, aa);
   for (const variant of ["projectile", "instant"]) {
      assert.deepEqual(aa.range.spell.bolt[variant].blue["05ft"], [shared["05ft"]]);
      assert.ok(aa.range.spell.bolt[variant].blue["15ft"]);
   }
});

test("a return version gets the names of its throw", () => {
   const jb2a = { fork: { throw: { "01": { white: ranged("Fork", FT) } }, return: { "01": { white: ranged("Fork_Return", FT) } } } };
   const aa = { range: { weapon: {} }, return: { weapon: {} } };
   const { added } = extendDatabase(jb2a, aa);
   assert.equal(added.return, 2);
   assert.deepEqual(aa.return.weapon.fork.throw_01.white, aaRanged("Fork_Return", FT));
   assert.ok(aa.range.weapon.fork.throw_01.white);
});

test("AA variants get JB2A's loop timing only if all of their colors have it", () => {
   const markers = { loop: { start: 1500, end: 6500 } };
   const jb2a = { rune: { complete: { _markers: markers, blue: generic("Magic_Signs/R_Blue"), grey: generic("Magic_Signs/R_Grey") } } };
   const aa = () => ({ static: { magicsign: { rune: { complete: { blue: [generic("Magic_Signs/R_Blue")] } } } } });
   const same = aa();
   extendDatabase(jb2a, same);
   assert.deepEqual(same.static.magicsign.rune.complete._markers, markers);
   assert.equal(Object.keys(same.static.magicsign.rune.complete)[0], "blue", "markers never come first");
   const mixed = aa();
   mixed.static.magicsign.rune.complete.red = [generic("Magic_Signs/Other")];
   extendDatabase(jb2a, mixed);
   assert.equal(mixed.static.magicsign.rune.complete._markers, undefined);
});

test("broken entries are left out and don't stop the others", () => {
   const aa = { static: { marker: { bad: "not an object" } } };
   const result = extendDatabase({
      empty: { blue: [] }, odd: { blue: [null] }, nothing: null,
      bad: { loop: { blue: generic("Marker/Bad") } },
      good: { loop: { blue: generic("Marker/Good") } },
   }, aa);
   assert.deepEqual(aa.static.marker.good.loop.blue, [generic("Marker/Good")]);
   assert.deepEqual(result.failed.map(({ path }) => path), ["bad.loop.blue"]);
});

test("a second JB2A database only adds what is still missing", () => {
   const free = (path) => generic(path).replace("jb2a_patreon", "JB2A_DnD5e");
   const aa = {};
   extendDatabase({ star: { loop: { blue: generic("Marker/Star_Blue") } } }, aa);
   const { added } = extendDatabase({ star: { loop: { blue: free("Marker/Star_Blue"), red: free("Marker/Star_Red") } } }, aa);
   assert.equal(added.static, 1);
   assert.deepEqual(aa.static.marker.star.loop, { blue: [generic("Marker/Star_Blue")], red: [free("Marker/Star_Red")] });
});
