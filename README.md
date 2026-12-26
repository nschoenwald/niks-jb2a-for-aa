# Nik's JB2A for Automated Animations

[![Latest Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-jb2a-for-aa/latest/module.zip?label=latest%20downloads)](https://github.com/nschoenwald/niks-jb2a-for-aa/releases/latest)
[![Total Downloads](https://img.shields.io/github/downloads/nschoenwald/niks-jb2a-for-aa/module.zip?label=total%20downloads)](https://github.com/nschoenwald/niks-jb2a-for-aa/releases)

Automated Animations' animation menus only list JB2A animations up to JB2A version 0.5.4 (early 2023). Everything JB2A
released since, thousands of animations, could only be used by typing its file path into the custom field.

This module adds every JB2A animation that Automated Animations doesn't list yet to its menus. With JB2A Patreon 0.8.9
that is about 6,600 animation files.

## Installation

This module isn't in Foundry's package browser. To install it, open **Add-on Modules** on Foundry's setup screen, click **Install Module**, paste this URL into **Manifest URL** and click **Install**:

```
https://github.com/nschoenwald/niks-jb2a-for-aa/releases/latest/download/module.json
```

## How it works

- Each time the world loads, the module reads the animation list of your installed JB2A module and adds what's missing
  to Automated Animations' menus. When you download a new JB2A release, its new animations show up on the next load,
  with no extra step.
- Animations are sorted into the menus by where they are in the JB2A library:
  - **Range**: projectiles with distance versions (05ft to 90ft), such as arrows, bolts and spell projectiles.
  - **Returning weapons** have no menu of their own in Automated Animations: pick the thrown weapon under Range →
    Weapon (for example Fork or Shield Attack) and turn on **Return Animation**. The module adds the return versions
    of new throwing weapons, so this option works for them too. Where AA already has a return version for a throw,
    AA's is kept.
  - **Melee**: melee weapon and creature attacks.
  - **Templates**: circle, cone, line and square effects.
  - **On Token**: everything else, sorted by JB2A folder (Marker, Magic Signs, Conditions, Zoning, Portals, Token
    Stage…). Folders Automated Animations has no category for get their own.
- When Automated Animations already lists other colors of an animation, new colors go right next to them, under
  AA's own name (for example a new yellow Fireball Beam goes under Fireball Beam). Names that differ only in plural
  (Energy Strands / Energy Strand) are merged too.
- Animations Automated Animations already knows are left as they are, except that a few persistent ones (Rune Complete)
  get JB2A's loop timing. Your existing animation settings are not changed.
- New entries get readable names from JB2A's own names, such as "Lava Spout" or "Dark Red". They are English.
- The module contains no JB2A files or file lists. You need your own JB2A module.

## Settings

- **Add missing JB2A animations** (world, default on): turn the module off without disabling it. Needs a reload.
- **Broken Animation Choices** (button, GM only): lists all items, activities, effects and automatic recognition entries
  in the world whose animation Automated Animations can't find anymore. It also lists throws with Return Animation
  turned on that have no return version. Click an entry to open it. The check changes nothing.

## Requirements

- Foundry VTT 14.371 or newer
- Automated Animations 8.0.8 or newer, and Sequencer
- JB2A Patreon (`jb2a_patreon`) or the free JB2A module (`JB2A_DnD5e`). With both active, the animations of both are added.

## Limits

- Menu names are made from JB2A's internal names, so some variants have technical names such as "Circle Static 003".
- Some animation groups have many variants (for example JB2A's circle templates), so their menus get long.
- A few animations may land in an unexpected category, because JB2A's library isn't sorted fully consistently.
- Items and automatic recognition entries set to an added animation depend on this module. If you turn it off, or a
  future JB2A or Automated Animations release renames that animation, Automated Animations falls back to its default
  animation for them. The **Broken Animation Choices** button finds them.
- With the official Sequencer, a color can sometimes play another one whose name starts the same (Blue and Blue 02).
  This also happens with some of Automated Animations' own colors. It is fixed in
  [Nik's Sequencer](https://github.com/nschoenwald/niks-sequencer) 4.3.2.n9.1.
- A few throws (some Chakram and Shield Attack variants) have no return version in JB2A, so Return Animation can't work
  for them, although Automated Animations offers it.

## Checking what was added

In the browser console:

```js
game.modules.get("niks-jb2a-for-aa").api.summary
game.modules.get("niks-jb2a-for-aa").api.findBrokenChoices()
```
