/**
 * Maps the JB2A Sequencer database onto the Automated Animations database.
 *
 * Pure functions without Foundry globals, so the mapping can be run and checked in Node.
 *
 * AA's database has a fixed shape: section → type → animation → variant → color → [files]
 * (range and return: color → { "05ft": [files], … }). JB2A's database has a free shape with 2–8 keys per path.
 * Each JB2A file that AA doesn't know yet is placed by its folder in the JB2A library (section and type) and by
 * its keys (animation = first key, color = the last key that names a color, variant = the rest).
 */

const LIBRARY = "Library/";
const DISTANCE = /^\d+ft$/;
const COLOR_WORD = "red|blue|green|yellow|orange|purple|pink|white|black|grey|gray|brown|teal|cyan|magenta|gold|silver|"
   + "rainbow|multicolou?r(?:ed)?|multi|violet|lime|indigo|maroon|aqua|bronze|copper";
const COLOR = new RegExp(`^(?:(?:dark|light|bright|pale|deep|neon)?(?:${COLOR_WORD}))+\\d*$`);

/** Folders under Library/ that are not animations (TokenMagic textures). */
const SKIPPED_FOLDERS = ["TMFX"];

/** Generic/<Folder> → AA static type, where AA already has a type for it. Other folders get their own type. */
const STATIC_TYPES = {
   Conditions: "conditions", Creature: "creature", Energy: "energy", Eyes: "eyes", Fire: "fire", Ice: "ice",
   Impact: "impact", Lightning: "lightning", Liquid: "liquid", Magic_Signs: "magicsign", Marker: "marker",
   Nature: "nature", Particles: "particles", RangedSpell: "spell", Smoke: "smoke", Token_Border: "tokenborder",
   Traps: "trap",
};

const TEMPLATE_TYPES = { Circle: "circle", Cone: "cone", Line: "ray", Square: "square" };

/** JB2A templates of projectiles that stretch from source to target. Other templates with distances are cones/lines on the ground. */
const RANGE_TEMPLATES = new Set(["ranged", "line200", "line200B"]);

export const SECTIONS = ["range", "return", "melee", "static", "templatefx"];

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const toArray = (v) => (Array.isArray(v) ? v : [v]);
const flatKey = (k) => String(k).toLowerCase().replace(/[_\s.]/g, "");
const relPath = (file) => (file.includes(LIBRARY) ? file.slice(file.lastIndexOf(LIBRARY) + LIBRARY.length) : file);

export function isColor(key) {
   return COLOR.test(flatKey(key));
}

/** "dark_red" → "Dark Red", "bluepurple" → "Blue Purple", "hard_edge_01" → "Hard Edge 01". */
export function humanize(key) {
   const colorSplit = new RegExp(`(dark|light|bright|pale|deep|neon|${COLOR_WORD})`, "g");
   const words = String(key).split(/[_\s]+/).flatMap((part) => {
      if (isColor(part)) { return part.toLowerCase().split(colorSplit).filter(Boolean); }
      return part.replace(/([a-z])([A-Z])/g, "$1 $2").split(" ");
   });
   return words.filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

/** All library-relative file paths in a database. */
export function collectFiles(node, out = new Set()) {
   if (typeof node === "string") { out.add(relPath(node)); }
   else if (Array.isArray(node)) { node.forEach((n) => collectFiles(n, out)); }
   else if (isObject(node)) {
      for (const [k, v] of Object.entries(node)) { if (!k.startsWith("_")) { collectFiles(v, out); } }
   }
   return out;
}

/** Every leaf of the JB2A database with the keys leading to it and the inherited metadata. Leaves without files are left out. */
export function* jb2aLeaves(db) {
   function* leaf(value, keys, meta) {
      const files = toArray(value).filter((file) => typeof file === "string" && file);
      if (files.length) { yield { keys, files, ...meta }; }
   }
   function* walk(node, keys, meta) {
      if (typeof node === "string" || Array.isArray(node)) { yield* leaf(node, keys, meta); return; }
      if (!isObject(node)) { return; }
      if (typeof node.file === "string" || Array.isArray(node.file)) { yield* leaf(node.file, keys, meta); return; }
      const next = { ...meta };
      if (node._template) { next.template = node._template; }
      if (node._markers) { next.markers = node._markers; }
      if (node._metadata?.name && keys.length === 1) { next.name = node._metadata.name; }
      for (const [k, v] of Object.entries(node)) {
         if (!k.startsWith("_")) { yield* walk(v, [...keys, k], next); }
      }
   }
   for (const [k, v] of Object.entries(db)) {
      if (!k.startsWith("_")) { yield* walk(v, [k], {}); }
   }
}

/** Section and type for a JB2A leaf, from its library folder, template and keys. Return versions are placed separately. */
export function classify({ files, template, keys }) {
   const parts = relPath(files[0]).split("/");
   const [top, folder, sub] = parts;
   const hasDistance = DISTANCE.test(keys.at(-1));
   const isTemplateFolder = top === "Generic" && folder === "Template";

   if (hasDistance && !isTemplateFolder && (!template || RANGE_TEMPLATES.has(template))) {
      const type = folder === "Weapon_Attacks" ? "weapon"
         : top !== "Generic" || folder === "RangedSpell" ? "spell" : "generic";
      return { section: "range", type };
   }
   if (template?.startsWith("melee")) {
      const type = folder === "Weapon_Attacks" ? "weapon" : folder === "Creature" ? "creature" : "generic";
      return { section: "melee", type };
   }
   if (isTemplateFolder) { return { section: "templatefx", type: TEMPLATE_TYPES[sub] ?? flatKey(sub ?? "generic") }; }
   if (template?.startsWith("cone")) { return { section: "templatefx", type: "cone" }; }
   if (template === "ray" || template?.startsWith("line")) { return { section: "templatefx", type: "ray" }; }
   if (template === "side_impact") { return { section: "static", type: "sideImpact" }; }
   if (top !== "Generic") { return { section: "static", type: "spell" }; }
   return { section: "static", type: STATIC_TYPES[folder] ?? flatKey(folder) };
}

/** Animation, variant, color and distance keys for a JB2A leaf. */
export function splitKeys(keys, section) {
   const rest = keys.slice(1).filter((k) => k !== "return");
   const distance = DISTANCE.test(rest.at(-1)) ? rest.pop() : null;
   let colorIndex = -1;
   for (let i = rest.length - 1; i >= 0; i--) { if (isColor(rest[i])) { colorIndex = i; break; } }
   let color;
   if (colorIndex >= 0) { color = rest.splice(colorIndex, 1)[0]; }
   else { color = rest.length ? rest.pop() : "default"; }
   const variantParts = rest.map((k) => String(k).toLowerCase());
   const isRange = section === "range" || section === "return";
   if (distance && !isRange) { variantParts.push(distance); }
   return {
      animation: flatKey(keys[0]),
      animationRaw: keys[0],
      variant: variantParts.join("_") || "01",
      color: flatKey(color),
      colorRaw: color,
      distance: isRange ? distance : null,
   };
}

const sameFiles = (a, b) => Array.isArray(a) && a.length === b.length && a.every((f, i) => relPath(f) === relPath(b[i]));
const isRangeSection = (section) => section === "range" || section === "return";
const isReturnLeaf = (leaf) => leaf.keys.includes("return") || /_Return_/.test(leaf.files[0]);

/**
 * JB2A group of a leaf: its keys without color and distance. Leaves of one group are colors of the same animation,
 * so AA keeps them in one place, though often under its own names (JB2A fireball.beam → AA range.spell.fireballbeam.01).
 */
function groupOf(keys) {
   const rest = keys.slice(1);
   const isReturn = rest.includes("return");
   const parts = rest.filter((k) => k !== "return" && !DISTANCE.test(k));
   let colorIndex = -1;
   for (let i = parts.length - 1; i >= 0; i--) { if (isColor(parts[i])) { colorIndex = i; break; } }
   parts.splice(colorIndex >= 0 ? colorIndex : parts.length - 1, 1);
   return `${isReturn ? "return:" : ""}${keys[0]}|${parts.join("|")}`;
}

/** Library path → every place AA keeps that file: { section, type, animation, variant, color, distance }. */
function indexLocations(aaDb) {
   const index = new Map();
   const add = (files, loc) => {
      for (const f of toArray(files)) {
         if (typeof f !== "string") { continue; }
         const rel = relPath(f);
         if (!index.has(rel)) { index.set(rel, []); }
         index.get(rel).push(loc);
      }
   };
   const entries = (node) => Object.entries(node ?? {}).filter(([k, v]) => !k.startsWith("_") && isObject(v));
   for (const section of SECTIONS) {
      for (const [type, typeNode] of entries(aaDb[section])) {
         for (const [animation, animNode] of entries(typeNode)) {
            for (const [variant, variantNode] of entries(animNode)) {
               for (const [color, leaf] of Object.entries(variantNode)) {
                  if (color.startsWith("_")) { continue; }
                  const loc = { section, type, animation, variant, color, distance: null };
                  if (isObject(leaf)) {
                     for (const [k, v] of Object.entries(leaf)) { if (!k.startsWith("_")) { add(v, { ...loc, distance: k }); } }
                  } else { add(leaf, loc); }
               }
            }
         }
      }
   }
   return index;
}

/** Give an AA variant JB2A's loop timing if AA has none and JB2A uses the same timing for all of its colors. */
function addMarkers(variantNode, markersByFile) {
   if (variantNode._markers) { return; }
   const files = Object.entries(variantNode).filter(([color]) => !color.startsWith("_")).flatMap(([, value]) => toArray(value));
   const [first, ...others] = files.map((file) => (typeof file === "string" ? markersByFile.get(relPath(file)) : undefined));
   if (first && others.every((markers) => JSON.stringify(markers) === JSON.stringify(first))) { variantNode._markers = first; }
}

/**
 * Add every JB2A animation that the AA database doesn't contain yet. Mutates `aaDb`. Can be called once per JB2A
 * database: what an earlier call added counts as known.
 *
 * 1. Everything but return versions. A new color of a JB2A group that AA already has goes next to AA's other colors of
 *    that group, everything else is placed by its library folder (see classify() and splitKeys()).
 * 2. Distances that JB2A shares between animations: a file AA has elsewhere is still needed in a new range color.
 * 3. Return versions go into AA's return section under exactly the names of their throw version, because AA looks them
 *    up that way (and only for range weapons).
 *
 * An entry that can't be placed is reported in `failed` and doesn't stop the others.
 * @param {object} jb2aDb   JB2A's database (as built by its jb2a_sequencer.js)
 * @param {object} aaDb     AA's database (the object passed to the `aa.ready` hook)
 * @returns {{ added: object, known: number, besideAA: number, noThrow: number, failed: {path: string, error: Error}[], labels: object }}
 */
export function extendDatabase(jb2aDb, aaDb) {
   const files = collectFiles(aaDb);
   const result = {
      added: Object.fromEntries(SECTIONS.map((section) => [section, 0])),
      known: 0,
      besideAA: 0,
      noThrow: 0,
      failed: [],
      labels: { menuTypes: {}, animations: {}, variants: {}, colors: {} },
   };
   const { added, labels } = result;

   const child = (node, key) => (node[key] ??= {});
   const isKnown = (leaf) => leaf.files.every((file) => files.has(relPath(file)));
   const remember = (leaf) => leaf.files.forEach((file) => files.add(relPath(file)));
   const leafKey = (keys) => keys.join("|");
   const each = (leaves, fn) => {
      for (const leaf of leaves) {
         try { fn(leaf); }
         catch (error) { result.failed.push({ path: leaf.keys.join("."), error }); }
      }
   };

   const all = [...jb2aLeaves(jb2aDb)].filter((leaf) => !SKIPPED_FOLDERS.includes(relPath(leaf.files[0]).split("/")[0]));
   const forward = all.filter((leaf) => !isReturnLeaf(leaf));
   const returns = all.filter(isReturnLeaf);

   /** JB2A keys of a range leaf → where it is in AA's range section. */
   const rangePlaces = new Map();
   /** JB2A keys of a range color (without distance) → the places where this call added distances of it. */
   const rangeColors = new Map();
   const addRangePlace = (leaf, place) => {
      rangePlaces.set(leafKey(leaf.keys), place);
      const key = leafKey(leaf.keys.slice(0, -1));
      if (!rangeColors.has(key)) { rangeColors.set(key, new Map()); }
      rangeColors.get(key).set([place.type, place.animation, place.variant, place.color].join("."), place);
   };
   const colorNodeOf = (section, { type, animation, variant, color }) => aaDb[section][type][animation][variant][color];

   // Where AA keeps the groups it knows.
   const locations = indexLocations(aaDb);
   const groupLocations = new Map();
   for (const leaf of all) {
      const locs = locations.get(relPath(leaf.files[0]));
      if (!locs) { continue; }
      const group = groupOf(leaf.keys);
      if (!groupLocations.has(group)) { groupLocations.set(group, new Map()); }
      for (const { section, type, animation, variant } of locs) {
         groupLocations.get(group).set(`${section}.${type}.${animation}.${variant}`, { section, type, animation, variant });
      }
      const rangeLoc = locs.find((loc) => loc.section === "range" && loc.distance);
      if (rangeLoc) { rangePlaces.set(leafKey(leaf.keys), rangeLoc); }
   }
   const markersByFile = new Map(all.flatMap((leaf) => leaf.files.map((file) => [relPath(file), leaf.markers])));
   /** AA variants that got new colors. */
   const extendedVariants = new Set();

   /** Put the leaf into an existing AA place if the slot is free. Returns false if it isn't. */
   const placeAt = (loc, color, distance, leafFiles) => {
      if (isRangeSection(loc.section) !== !!distance) { return false; }
      const variantNode = aaDb[loc.section]?.[loc.type]?.[loc.animation]?.[loc.variant];
      if (!isObject(variantNode)) { return false; }
      const slot = distance ? variantNode[color]?.[distance] : variantNode[color];
      if (slot !== undefined && !sameFiles(slot, leafFiles)) { return false; }
      if (distance) { child(variantNode, color)[distance] = [...leafFiles]; }
      else {
         variantNode[color] = [...leafFiles];
         extendedVariants.add(variantNode);
      }
      return true;
   };

   /** Next to AA's other colors of the same animation. Returns false if AA doesn't have any, or their slots are taken. */
   const placeBesideAA = (leaf, k) => {
      const distance = DISTANCE.test(leaf.keys.at(-1)) ? leaf.keys.at(-1) : null;
      const locs = [...(groupLocations.get(groupOf(leaf.keys))?.values() ?? [])];
      const placed = locs.filter((loc) => placeAt(loc, k.color, distance, leaf.files));
      if (!placed.length) { return false; }
      const rangeLocs = distance ? placed.filter((loc) => loc.section === "range") : [];
      // The first place is the one a return version belongs to.
      for (const loc of rangeLocs.reverse()) { addRangePlace(leaf, { ...loc, color: k.color, distance }); }
      result.besideAA++;
      added[placed[0].section]++;
      return true;
   };

   /** In the section and type of the leaf's library folder, under its own names. */
   const placeByFolder = (leaf, { section, type }, k) => {
      const isRange = !!k.distance;
      const typeNode = child(child(aaDb, section), type);
      // JB2A and AA sometimes differ only in plural ("energy_strands" / AA "energystrand"): use AA's animation.
      const animation = typeNode[k.animation] ? k.animation
         : [k.animation.replace(/s$/, ""), `${k.animation}s`].find((key) => key !== k.animation && isObject(typeNode[key])) ?? k.animation;
      const animNode = child(typeNode, animation);

      // Find a variant slot where this color (and distance) is free or already holds these files.
      let variant = k.variant;
      for (let n = 2; ; n++) {
         const existing = animNode[variant]?.[k.color];
         const slot = isRange ? existing?.[k.distance] : existing;
         if (slot === undefined || sameFiles(slot, leaf.files)) { break; }
         variant = `${k.variant}_${n}`;
      }

      const isNewVariant = !isObject(animNode[variant]);
      const variantNode = child(animNode, variant);
      if (isRange) {
         const colorNode = child(variantNode, k.color);
         colorNode[k.distance] = [...leaf.files];
         // AA's range section defaults to "ranged". JB2A entries without a template use Sequencer's default one.
         colorNode._template ??= leaf.template ?? "default";
         addRangePlace(leaf, { type, animation, variant, color: k.color, distance: k.distance });
      } else {
         variantNode[k.color] = [...leaf.files];
      }
      // Only on variants created here: AA's own colors in an existing variant keep their timing.
      if (leaf.markers && isNewVariant) { variantNode._markers ??= leaf.markers; }
      added[section]++;

      labels.menuTypes[type] ??= type === "sideImpact" ? "Side Impact"
         : section === "static" && !Object.values(STATIC_TYPES).includes(type) ? humanize(relPath(leaf.files[0]).split("/")[1]) : humanize(type);
      labels.animations[animation] ??= leaf.name ?? humanize(k.animationRaw);
      labels.variants[variant] ??= humanize(variant);
   };

   each(forward, (leaf) => {
      if (isKnown(leaf)) { result.known++; return; }
      const own = classify(leaf);
      const k = splitKeys(leaf.keys, own.section);
      if (!placeBesideAA(leaf, k)) { placeByFolder(leaf, own, k); }
      labels.colors[k.color] ??= humanize(k.colorRaw);
      remember(leaf);
   });

   each(forward, (leaf) => {
      const distance = leaf.keys.at(-1);
      for (const place of rangeColors.get(leafKey(leaf.keys.slice(0, -1)))?.values() ?? []) {
         colorNodeOf("range", place)[distance] ??= [...leaf.files];
      }
   });

   each(returns, (leaf) => {
      if (isKnown(leaf)) { result.known++; return; }
      // JB2A names a return version like its throw version, with "return" for "throw" (or added to the keys).
      const place = rangePlaces.get(leafKey(leaf.keys.map((key) => (key === "return" ? "throw" : key))))
         ?? rangePlaces.get(leafKey(leaf.keys.filter((key) => key !== "return")));
      if (place?.type !== "weapon") { result.noThrow++; return; }
      const colorNode = [place.type, place.animation, place.variant, place.color].reduce(child, child(aaDb, "return"));
      const slot = colorNode[place.distance];
      // AA already has a return version for this throw: keep AA's.
      if (slot !== undefined && !sameFiles(slot, leaf.files)) { result.noThrow++; return; }
      colorNode[place.distance] = [...leaf.files];
      remember(leaf);
      added.return++;
   });

   for (const variantNode of extendedVariants) { addMarkers(variantNode, markersByFile); }
   return result;
}
