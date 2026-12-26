/** Finds the Sequencer databases of the active JB2A modules. */

const LOG = "Nik's JB2A for AA |";

/** JB2A modules, preferred first, and where they publish their database (`game.modules.get(id).api`). */
const JB2A_MODULES = [
   { id: "jb2a_patreon", apiKey: "patreonDatabase" },
   { id: "JB2A_DnD5e", apiKey: "freeDatabase" },
];

const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const hasEntries = (database) => isObject(database) && Object.keys(database).some((k) => !k.startsWith("_"));

export function activeJB2AModules() {
   return JB2A_MODULES.map((config) => ({ ...config, module: game.modules.get(config.id) })).filter(({ module }) => module?.active);
}

/** The database a JB2A module publishes in its API, or null. */
export function publishedDatabase({ module, apiKey }) {
   const database = module.api?.[apiKey];
   return hasEntries(database) ? database : null;
}

/**
 * Fallback if the API isn't there (yet): JB2A's own script. It resolves to the module instance JB2A already loaded, so
 * the database is normally filled. If not (e.g. a different URL), it is built with JB2A's own function.
 */
export async function importDatabase({ id }) {
   const url = new URL(`../../${id}/scripts/jb2a_sequencer.js`, import.meta.url).href;
   try {
      const values = Object.values(await import(url));
      const database = values.find(isObject);
      const build = values.find((v) => typeof v === "function");
      if (database && build && !hasEntries(database)) {
         const location = game.settings.settings.has(`${id}.jb2aLocation`) ? game.settings.get(id, "jb2aLocation") : "";
         await build(location?.trim() || "modules");
      }
      return hasEntries(database) ? database : null;
   } catch (err) {
      console.warn(LOG, `Could not load ${url}.`, err);
      return null;
   }
}
