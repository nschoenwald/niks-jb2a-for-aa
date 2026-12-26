import { activeJB2AModules, importDatabase, publishedDatabase } from "./jb2a.js";
import { extendDatabase } from "./mapper.js";
import { BrokenChoicesMenu, findBrokenChoices } from "./broken-choices.js";

const MODULE_ID = "niks-jb2a-for-aa";
const LOG = "Nik's JB2A for AA |";

/**
 * JB2A's Sequencer templates ([gridSize, startPoint, endPoint]). Added range animations refer to them by name, but
 * Sequencer deletes `_templates` from JB2A's database when JB2A registers it. Taken from JB2A Patreon 0.8.9.
 */
const JB2A_TEMPLATES = {
   cone: [100, 0, 0], cone100: [100, 100, 100], cone100_02: [100, 50, 150], cone200: [200, 100, 100],
   large: [200, 0, 0], line100: [100, 50, 150], line200: [200, 200, 200], line200B: [200, 0, 300],
   melee: [200, 300, 300], melee_large: [200, 400, 400], ranged: [200, 200, 200], ray: [100, 0, 0],
   side_impact: [200, 100, 0],
};

/** What was added, for `api.summary`. */
const summary = { source: null, added: {}, known: 0, besideAA: 0, noThrow: 0, failed: [] };

let aaDatabase = null;

Hooks.once("init", () => {
   game.settings.register(MODULE_ID, "enabled", {
      name: "NJAA.Settings.Enabled.Name",
      hint: "NJAA.Settings.Enabled.Hint",
      scope: "world",
      config: true,
      type: Boolean,
      default: true,
      requiresReload: true,
   });
   game.settings.registerMenu(MODULE_ID, "brokenChoices", {
      name: "NJAA.Broken.MenuName",
      hint: "NJAA.Broken.MenuHint",
      label: "NJAA.Broken.MenuLabel",
      icon: "fa-solid fa-link-slash",
      type: BrokenChoicesMenu,
      restricted: true,
   });
   game.modules.get(MODULE_ID).api = { summary, findBrokenChoices: () => findBrokenChoices(aaDatabase) };
});

Hooks.once("aa.ready", (database) => {
   aaDatabase = database;
   if (!game.settings.get(MODULE_ID, "enabled")) { return; }
   if (typeof globalThis.AutomatedAnimations?.refreshDatabase !== "function") { warnGM("OldAA"); return; }
   const sources = activeJB2AModules();
   if (!sources.length) { warnGM("NoJB2A"); return; }

   // JB2A normally publishes its database before AA is ready. Everything then happens within this hook, before
   // anything can play an animation or restore a persistent one.
   const databases = sources.map(publishedDatabase);
   if (databases.every(Boolean)) { extend(sources, databases); return; }
   Promise.all(sources.map((source, i) => databases[i] ?? importDatabase(source))).then((loaded) => extend(sources, loaded));
});

function warnGM(key) {
   console.warn(LOG, game.i18n.localize(`NJAA.Notify.${key}`));
   if (game.user.isGM) { ui.notifications.warn(`NJAA.Notify.${key}`, { localize: true, console: false }); }
}

/** Add the animations of all JB2A databases to AA's, then let AA register it and rebuild its menus once. */
function extend(sources, databases) {
   const read = sources.map((source, i) => ({ source, database: databases[i] })).filter(({ database }) => database);
   if (read.length < sources.length) { warnGM("NoDatabase"); }
   if (!read.length) { return; }

   const templates = { ...JB2A_TEMPLATES };
   for (const { source, database } of read) {
      try {
         const result = extendDatabase(database, aaDatabase);
         addLabels(result.labels);
         for (const [section, count] of Object.entries(result.added)) { summary.added[section] = (summary.added[section] ?? 0) + count; }
         for (const key of ["known", "besideAA", "noThrow"]) { summary[key] += result[key]; }
         summary.failed.push(...result.failed);
         Object.assign(templates, database._templates);
      } catch (err) { console.error(LOG, `Could not read the animations of ${source.id}.`, err); }
   }
   aaDatabase._templates = { ...templates, ...aaDatabase._templates };
   globalThis.AutomatedAnimations.refreshDatabase();

   summary.source = read.map(({ source }) => `${source.id} ${source.module.version}`).join(", ");
   const total = Object.values(summary.added).reduce((a, b) => a + b, 0);
   console.log(`${LOG} Added ${total} JB2A animations from ${summary.source} to Automated Animations.`, summary);
   if (summary.failed.length) { console.warn(LOG, `${summary.failed.length} JB2A entries could not be added.`, summary.failed); }
}

/** Menu names for keys AA has no translation for. */
function addLabels(labels) {
   for (const [level, entries] of Object.entries(labels)) {
      for (const [key, label] of Object.entries(entries)) {
         const id = `autoanimations.${level}.${key}`;
         if (!game.i18n.has(id)) { foundry.utils.setProperty(game.i18n.translations, id, label); }
      }
   }
}
