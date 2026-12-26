# Changelog

All notable changes to Nik's JB2A for Automated Animations are documented in this file.

## [14.1.0] - 2026-12-26
### Added
- **Check for broken animation choices**: New button in the module settings (GM only). It lists items, effects and automatic recognition entries whose animation Automated Animations can't find anymore, for example after a JB2A update, and throws with Return Animation turned on that have no return version. It only lists them and changes nothing.

### Changed
- **Both JB2A modules**: With the Patreon and the free JB2A module both active, animations that only the free one has are now added too.
- **Faster and safer loading**: The animations are now ready together with Automated Animations. A single faulty JB2A entry no longer keeps all others from being added.
- **No JB2A module**: GMs now see a message if no JB2A module is active. Before, simply nothing happened.
- **Minimum versions**: Now needs Foundry 14.371 and Automated Animations 8.0.8.

### Fixed
- **Short-range projectiles**: 13 colors of JB2A's "Ranged" spell projectiles (the "Instant" ones) were missing their shortest version and looked squeezed at close range.
- **Rune Complete**: The Rune Complete magic signs of seven spell schools now loop cleanly when they are persistent, instead of fading out and in again. This includes the colors Automated Animations already had. Transmutation still loops as before.

### Known issue
- **Wrong colors**: Some colors can play another one with a similar name, such as Blue and Blue 02. The cause is in Sequencer. It is fixed in Nik's Sequencer 4.3.2.n9.1, but not yet in the official Sequencer.

## [14.0.4] - 2026-11-30
### Changed
- **Foundry 14.371**: Verified with Foundry 14.371. Nothing else changes.

## [14.0.3] - 2026-11-17
### Fixed
- **Fire Jet**: The Fire Jet range animation now lines up with the attacking token the way JB2A intends, instead of being offset like an arrow.

## [14.0.2] - 2026-11-17
### Fixed
- **Returning weapons**: The return animations of weapons Automated Animations didn't know yet, such as the Fork and the thrown Shield, now play when you turn on Return Animation. Before, the option could be turned on, but the return animation couldn't be found.

## [14.0.1] - 2026-11-17
### Fixed
- **Animations in AA's own categories**: New colors of an animation that Automated Animations already lists now go next to its existing colors, under AA's name for it. For example, the yellow Fireball Beam is now under Fireball Beam with the other colors instead of in a separate Fireball entry. This also applies to the On Token and Template versions of Fireball and about 460 other entries.
- **Plural names**: Energy Strands and Claws are added as more variants of AA's Energy Strand and Claw instead of separate entries.

## [14.0.0] - 2026-11-17
### Added
- **Missing JB2A animations in Automated Animations**: Every JB2A animation that Automated Animations' menus don't list yet is added to them: range, return, melee, template and on-token animations, about 6,600 files with JB2A Patreon 0.8.9. No more typing file paths into the custom field.
- **Always up to date**: The module reads your installed JB2A version each time the world loads, so new JB2A releases show up without any extra step.
- **Readable names**: New entries get names from JB2A's own names.
