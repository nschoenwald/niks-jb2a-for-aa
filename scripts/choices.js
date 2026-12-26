/**
 * Reads which animations an Automated Animations entry (item flags or automatic recognition menu) plays, and checks
 * them against AA's database. Pure functions without Foundry globals. They expect complete entries (AA's readEntry()).
 */

const keysOf = (node) => (node && typeof node === "object" ? Object.keys(node).filter((key) => !key.startsWith("_")) : []);
const own = (node, key) => (keysOf(node).includes(key) ? node[key] : undefined);

/** The parts of an entry that play an animation from AA's menus, as AA's DataSanitizer reads them. */
function* parts(entry) {
   if (entry.soundOnly?.sound?.enable) { return; }
   const data = entry.data ?? {};
   if (entry.menu === "preset") {
      switch (entry.presetType) {
         case "dualattach": yield ["primary", "range", data.video]; break;
         case "proToTemp":
            yield ["projectile", "range", data.projectile];
            if (data.preExplosion?.enable) { yield ["preExplosion", "static", data.preExplosion]; }
            yield ["explosion", "static", data.explosion];
            break;
         case "teleportation":
            if (data.start?.enable) { yield ["start", "static", data.start]; }
            if (data.between?.enable) { yield ["between", "range", data.between]; }
            if (data.end?.enable) { yield ["end", "static", data.end]; }
            break;
      }
   } else {
      const video = entry.primary?.video;
      yield ["primary", video?.dbSection || "static", video, entry.primary?.options?.isReturning && entry.menu === "range"];
      const meleeSwitch = entry.meleeSwitch;
      if (entry.menu === "melee" && meleeSwitch?.options?.switchType === "custom") {
         yield ["meleeSwitch", "range", meleeSwitch.video, meleeSwitch.options.isReturning];
      }
   }
   for (const key of ["source", "secondary", "target"]) {
      if (entry[key]?.enable) { yield [key, "static", entry[key].video]; }
   }
}

/**
 * Animations of an entry that AA can't find anymore. AA then silently plays a default animation instead.
 * `return`: the animation is there, but Return Animation is on and JB2A has no return version of it.
 * @returns {{ part: string, reason: "missing"|"return", path: string }[]}
 */
export function brokenChoices(entry, database) {
   const broken = [];
   for (const [part, section, video, isReturning] of parts(entry)) {
      if (!video || (video.enableCustom && video.customPath)) { continue; }
      const { menuType, animation, variant, color } = video;
      const find = (from, type) => {
         const variantNode = [type, animation, variant].reduce(own, from);
         return color === "random" ? keysOf(variantNode).length > 0 : own(variantNode, color) !== undefined;
      };
      const path = [section, menuType, animation, variant, color].join(".");
      if (!find(database[section], menuType)) { broken.push({ part, reason: "missing", path }); }
      else if (isReturning && menuType === "weapon" && own(database.return?.weapon, animation) && !find(database.return, "weapon")) {
         broken.push({ part, reason: "return", path });
      }
   }
   return broken;
}
