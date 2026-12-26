import { brokenChoices } from "./choices.js";

const AUTOREC_MENUS = ["melee", "range", "ontoken", "templatefx", "aura", "preset", "aefx"];
/** AA's data version. AA ignores older flags. */
const FLAG_VERSION = 5;

/** Read AA flags with AA's defaults filled in, or null if they don't pick an animation of their own. */
function readFlags(flags) {
   if (!flags || !(Number(flags.version) >= FLAG_VERSION)) { return null; }
   if (flags.killAnim || flags.isEnabled === false || !flags.isCustomized) { return null; }
   return readEntry(flags);
}

function readEntry(data) {
   return globalThis.AutomatedAnimations?.DataModels?.readEntry(data)?.toObject() ?? data;
}

/** AA flags of an item (source data) with its activities and effects. */
function* itemFlags(item, uuid) {
   yield { flags: item.flags?.autoanimations, uuid, label: item.name };
   for (const [id, activity] of Object.entries(item.system?.activities ?? {})) {
      yield { flags: activity?.flags?.autoanimations, uuid: `${uuid}.Activity.${id}`, label: `${item.name}: ${activity?.name || activity?.type}` };
   }
   for (const effect of item.effects ?? []) {
      yield { flags: effect.flags?.autoanimations, uuid: `${uuid}.ActiveEffect.${effect._id}`, label: `${item.name}: ${effect.name}` };
   }
}

/** AA flags on an actor's (or unlinked token's) items and effects. */
function* actorFlags(source, uuid, name) {
   for (const item of source?.items ?? []) {
      for (const found of itemFlags(item, `${uuid}.Item.${item._id}`)) { yield { ...found, owner: name }; }
   }
   for (const effect of source?.effects ?? []) {
      yield { flags: effect.flags?.autoanimations, uuid: `${uuid}.ActiveEffect.${effect._id}`, label: effect.name, owner: name };
   }
}

/** Everything in the world that can have AA flags. Works on source data, so no token actors have to be prepared. */
function* worldFlags() {
   for (const item of game.items) { yield* itemFlags(item._source, item.uuid); }
   for (const actor of game.actors) { yield* actorFlags(actor._source, actor.uuid, actor.name); }
   for (const scene of game.scenes) {
      for (const token of scene.tokens) {
         if (token.actorLink || !token.actorId) { continue; }
         yield* actorFlags(token.delta?._source, `${token.uuid}.Actor.${token.actorId}`, `${token.name} (${scene.name})`);
      }
   }
}

/**
 * All animation choices in the world (automatic recognition menu, items, activities and effects) that AA can't find in
 * its database. Changes nothing.
 * @returns {{ menu?: string, uuid?: string, owner?: string, label: string, part: string, reason: string, path: string }[]}
 */
export function findBrokenChoices(database) {
   if (!database) { return []; }
   const broken = [];
   for (const menu of AUTOREC_MENUS) {
      const entries = globalThis.AutomatedAnimations?.AutorecManager?.getMenu(menu) ?? [];
      for (const entry of entries) {
         for (const problem of brokenChoices(readEntry(entry), database)) { broken.push({ menu, label: entry.label, ...problem }); }
      }
   }
   for (const { flags, ...where } of worldFlags()) {
      const entry = readFlags(flags);
      if (!entry) { continue; }
      for (const problem of brokenChoices(entry, database)) { broken.push({ ...where, ...problem }); }
   }
   return broken;
}

const t = (key, data) => (data ? game.i18n.format(`NJAA.Broken.${key}`, data) : game.i18n.localize(`NJAA.Broken.${key}`));

function menuLabel(menu) {
   const key = `autoanimations.animTypes.${menu}`;
   return game.i18n.has(key) ? game.i18n.localize(key) : menu;
}

function buildContent(broken) {
   const content = document.createElement("div");
   const intro = document.createElement("p");
   intro.textContent = broken.length ? t("Found", { count: broken.length }) : t("None");
   content.append(intro);
   if (!broken.length) { return content; }

   const list = document.createElement("ul");
   list.style.cssText = "max-height: 60vh; overflow-y: auto; margin: 0; padding-inline-start: 1.25rem;";
   for (const { menu, uuid, owner, label, part, reason, path } of broken) {
      const line = document.createElement("li");
      const name = document.createElement(uuid ? "a" : "strong");
      name.textContent = label || t("Unnamed");
      if (uuid) {
         name.className = "content-link";
         name.dataset.link = "";
         name.dataset.uuid = uuid;
      }
      const where = document.createElement("span");
      where.textContent = ` ${menu ? t("InMenu", { menu: menuLabel(menu) }) : owner ? t("OnActor", { actor: owner }) : ""}`;
      const detail = document.createElement("div");
      detail.className = "hint";
      detail.textContent = `${t(`Part.${part}`)}: ${t(`Reason.${reason}`)} `;
      const code = document.createElement("code");
      code.textContent = path;
      detail.append(code);
      line.append(name, where, detail);
      list.append(line);
   }
   content.append(list);
   return content;
}

/** Settings button: checks the world and lists the result. */
export class BrokenChoicesMenu extends foundry.applications.api.ApplicationV2 {
   async render() {
      const broken = game.modules.get("niks-jb2a-for-aa").api.findBrokenChoices();
      await foundry.applications.api.DialogV2.prompt({
         window: { title: "NJAA.Broken.MenuName", icon: "fa-solid fa-link-slash", resizable: true },
         position: { width: 620 },
         content: buildContent(broken),
         ok: { label: "APPLICATION.ACTIONS.Close" },
         rejectClose: false,
         modal: false,
      });
      return this;
   }
}
