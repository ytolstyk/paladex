# Paladex

An offline spell, slot and resource tracker for a D&D 2024-rules Paladin, built with Electron, React and TypeScript.
It tracks spell slots, prepared spells, per-turn action economy, class resources, hit points, initiative, Bardic
Inspiration and rests, with undo.

![Paladex showing spell slots, the current turn, class resources and a grid of spell cards, mid-combat](docs/screenshot.png)

*Mid-turn: Bless was just cast on three people (with a countdown running in the left rail) and rolled for, a level I slot and
the Action are spent, initiative is 17, a Bardic d8 and Heroic Inspiration are held, and 18 damage has left its marks on the
sheet. Ideas for what comes next are in [ROADMAP.md](ROADMAP.md).*

## The sheet at a glance

The banner holds the portrait, Heroic Inspiration, hit points, Armor, spell save, spell attack and proficiency. Under it the
tabs sit between two rails:

- **Left, your turn:** death saves (at 0 hit points), Bless, this turn, spell slots, spell timers and resources.
- **Right, on you:** initiative and Bardic Inspiration, conditions, effects, potions and items, and carried failures.

The two rails show side by side from 1620 px wide. In a narrower window, or with the turn chart open, they stack into one
column on the left.

## Finding spells

The bar above the spell cards has three rows: search, sort and a filter panel; quick filters; and a line saying what is
showing ("11 spells and 6 features").

- **Search** (press `/` to jump to it, Esc clears it). Every word must appear somewhere in the spell, in any order: its name,
  summary, full description, school, range, duration, role, casting time, level and source. Apostrophes and case do not
  matter ("hunters mark" finds Hunter's Mark). A card that matched only through text it doesn't show says "Found in the
  full text". Search also reaches class features, and shows the feats and traits that match below the spells.
- **Sort by** Level (the default), Name, Range (nearest first), Casting time, School or What it does. The headings follow the
  sort, so under Range the cards sit under Self, Touch, Up to 30 ft, 31 to 60 ft and Over 60 ft.
- **Quick filters**: Hurt enemies / Help allies / Utility, Action / Bonus action / Reaction, Castable now, and Show all
  spells (to prepare spells you haven't chosen).
- **More filters**: Level, Range, School, Save or attack, Source, Ritual only and No concentration. Within a group any chosen
  value matches; across groups all must. What you pick shows as removable chips under the bar, and the button carries a
  count. These describe spells, so class features are hidden while any is on.
- When filters hide spells you haven't prepared, the status line offers them ("2 more matches among unprepared spells").

Every spell card also shows its **components** as V S M: a lit letter is something the spell needs (words, a free hand for
gestures, an item) and a faded one is not. Hover for what each asks of you; the detail drawer names the item ("Material (a
drop of blood)", including any cost or "which the spell consumes"). Searching "verbal", "somatic", "material" or an item
name ("blood") finds spells by what they need. A few spells list a material component without its item text, because their
D&D Beyond pages could not be read; check those spells' pages.

Every spell card shows its **range** large, with an icon (you, a hand, an arrow), the distance, any area ("Self, 30 ft
area") and a meter that fills with distance. Filters, search and sort are view settings: they are never undoable and are not
part of the saved character.

- **Favorites.** The star on a spell card pins it: starred spells sit in a "Favorites" group above the rest, whatever the sort
  (level, then name inside it), and filters still apply to them. Any spell can be starred, prepared or not. Stars belong to the
  character, so they are saved with it, exported, logged ("Starred Bless") and undoable.
- **Remembered filters.** The filters (chips, the filter panel, Castable now, Show all spells) and the sort come back as you
  left them on the next launch. The search text does not: a forgotten word would greet you with an empty list. Clear filters
  clears what is remembered too. They live in the renderer's `localStorage` (key `paladex.view`), like the theme.

## Portrait

The character's face sits in a ring at the top left (and on the second screen). Press it, or the painting across the top of
**Stats & saves**, to see the painting whole; the arrow keys step through the gallery and Esc closes it. While initiative
is set he wears his helm (clear the dial to take it off), and at 0 hit points he fades to grey. **Settings > Portrait**
chooses which painting to use and turns the helm off; only the default painting has a helmed twin.

The paintings are **not in the repository**: it is public, so `src/renderer/assets/portraits/` is git-ignored. Without them
the app shows the shield emblem and leaves the rest out. To build them, put the source pictures in `~/Pictures/DnD` and run
`npm run portraits` (or `npm run portraits -- <folder>`).

## Stats

The **Stats & saves** tab shows each ability's score and modifier with its saving throw, the passive Perception, Insight
and Investigation, and all 18 skills. A lit diamond marks a saving throw or skill the sheet lists as proficient (a ringed one,
expertise). Saves and skills include the effects on you, exhaustion and (from Paladin 6) your Aura of Protection. Passive
scores are base numbers, and Bless stays a die you add yourself.

### Curses, items and other changes to a score

**Adjust** on an ability card shows what makes its score and lets you change it:

- **Base score**: the sheet's own number, which you can type over. A re-import that changes that score wins over what you typed.
- **Items on the sheet** (the Amulet of Health): switch one off if it is unattuned or lost.
- **Effects**, each with a cause and what ends it:
  - *Reduce by* and *Raise by* (a raise stops at 20).
  - *Item override*: raises your score to at least that number.
  - *Force to*: exactly that number, even if lower (a curse).

**Order matters.** Effects and items are applied from top to bottom, and each line shows the score after it. A new effect
goes on the end, so it changes your item's number: with the amulet's 19, −1 makes 18. An effect placed above the item is
cancelled by it when the item's number is higher; choose **It cancels this** when you add it, or move it with ▲ ▼ and
press **Apply order**. Nothing changes until you apply. A rest ends the effects marked for it (a reduction ends on a long
rest unless you pick otherwise); the others wait for you to press **End**.

The change reaches everything worked out from the score: saves, skills, attack and damage, spell save and attack, initiative,
the Breath Weapon's DC, and for Constitution your maximum hit points. A lower maximum caps your current hit points, and
getting it back does not heal them. If you added something by mistake, **Undo** it.

## At the table

What you carry from the table into your own turn. All of it is saved with the character.

- **Initiative dial.** Turn the brass knob to a number from 1 to 25: drag it, click the scale, use the arrow keys (Page
  Up/Down step by five, Home/End jump to the ends), press −1/+1, or just type the number. Backspace or "clear" resets it. A
  rest does not clear it. **Roll** throws a d20 plus your Dexterity modifier in the dice tray and sets the dial to the total;
  the tray also rolls again with Advantage or Disadvantage.
- **Bardic Inspiration.** A die (d6, d8, d10 or d12; a d8 to begin with) that glows while you hold it. Press Receive when a
  Bard gives it to you, pick the size they gave, and press Use it when you spend it, or Roll it to throw the die in the dice tray and spend it in one go. Any rest ends it, since it only lasts
  an hour. The die size is remembered, and every step is logged and undoable.

- **Bless.** Press **Receive** when someone Blesses you (or you include yourself), choosing a d4, d6 or d8. **Roll** throws it in
  place for each attack or saving throw; rolling spends and records nothing. **End** or a rest takes it off.
- **Heroic Inspiration.** The star in the banner: tap to gain it, tap again to spend it on a reroll. You hold one at most, and a
  rest leaves it alone.
- **Conditions.** **Add condition** opens the fourteen 2024 conditions. The active ones are listed with what they do one click
  open, show as badges in the banner, and can note who caused them ("from who?"). "All conditions" lists every rule. One that
  makes you Incapacitated (Incapacitated, Paralyzed, Petrified, Stunned, Unconscious) ends your concentration, as the rules say.
  Nothing else is enforced and a rest does not clear them.
- **Exhaustion.** A level from 0 to 6, stepped with − and +. Each level takes 2 off every d20 roll and 5 ft off Speed, and the
  shown numbers include it. Level 6 is death, and a long rest removes one level.
- **Death saves.** At 0 hit points a panel opens at the top of the left rail with three success pips and three failure pips. You roll at the table and tap the result in (a tap marks up to that pip; tapping the last
  marked one takes it back). A natural 1 is two failures; a natural 20 has its own button, which brings you back with 1 hit point. Some of it happens on its own, as the rules say: damage at 0 hit points marks a
  failure (the toast reminds you a critical hit is two), damage past 0 that is at least your maximum hit points kills outright, and healing or a long rest ends the rolls. Three successes read Stable, three
  failures Dead. Every mark is logged and undoable, and the companion screen shows the tally.
  For tables where failures linger, tick **Failures carry over to the next fall**: the next time you go down you start with the last fall's failures (successes never carry).
  After you get up, a small "Carried failures" panel in the right rail lets you correct them or tick the box late. A long rest forgets them, and so does coming back from death.

## Rests, damage and potions

- **Short rest.** The footer button opens a box for your Hit Dice. Press **Spend a Hit Die** for each one, type what you rolled (or press Roll), and it adds Constitution and shows the
  hit points you will have. Finishing is one undoable step. A long rest gives every Hit Die back.
- **Damage.** **Damage** on a weapon, or on Unarmed Strike, lists the dice for one hit: critical, two-handed, Cleave, Fiend or Undead, Hunter's Mark, Divine Favor, a smite at any slot
  level and Savage Attacker's second roll. Type your dice or press **Roll all**. **Cast it now** spends the smite; if you already cast it from its card, just choose it for the dice.
  Attack rolls, target resistances and Breath Weapon are not covered.
- **Potions & items** (right rail). Add the four potions of healing or your own item (name, dice, bonus, action cost, how many). **Use** asks who: yourself, someone using it on you
  (yours or theirs) or someone else; roll or type the dice.

## Recently cast, history and spell timers

- **Recently cast.** Above the filters, a row of the last six different spells and features you used. Press one to open its
  details. **History** under it lists the last 40 casts with the time, how each was paid for, and a line wherever a new turn or
  a rest began. It is read from the action log, so Undo takes a cast out of it, and it reaches back about one session.
- **Spell timers.** Casting a spell with a set duration (Bless, Hunter's Mark, Shield of Faith...) starts a countdown: the
  **Spell timers** panel in the left rail and the spell's card both say "7 turns left", in the accent colour for the last three.
  **New turn** (the button, or `N`) counts every timer down by one turn; a short rest takes off an hour and a long rest eight.
  Casting the spell again restarts it, **End** stops it by hand, and a concentration spell's timer goes when the concentration does
  (and when its timer runs out, so does the concentration). Long timers show the time left instead ("55 minutes left").
- **How long is a turn?** In Settings, under Spell timers: 6 seconds (a round of combat) to begin with, with buttons for 1 minute
  and 10 minutes for exploring, or type your own. A running timer keeps its time when you change it. The countdown uses each
  spell's printed duration: a longer duration from a higher slot is not worked out, so End or recast it if your table says so.

- **Hit points.** Press them in the banner, type a number, then **Take damage**, **Heal** or **Set to** (an exact value, for
  correcting a mistake). Lay On Hands and Hit Dice counts can be typed over too. As hit points drop, blood and scratches appear
  on the sheet and the companion screen; healing takes them off.
- **Temporary hit points.** In the same box, press **Temp HP**. It replaces what you have (they never
  add up), and 0 ends them.
- **Effects.** The **Effects** panel holds what is on you: a spell, a curse, a blessing. **Add effect** takes a name, what it
  changes (AC, saves, weapon attack or damage, spell attack or DC, Speed, maximum hit points) and what ends it. Leave the amount
  empty to note something a number cannot say, such as Disadvantage. Shield of Faith, Warding Bond, Magic Weapon and Aid are
  ready made. When you cast one that can be on you, the panel offers "… is on me"; that one ends by itself with the spell. The
  numbers on the sheet include all of it, and a marked number says why when you hover it.

## Concentration, targets and corrections

- **Concentration** shows under This turn, with **Drop**. For something not cast from a card (an item charge, a spell cast at the
  table), choose it under **Mark…**.
- **Who got it.** After casting a spell on an ally or enemy, a small prompt asks who got it. It is optional: ignore it, type a
  name or tap one used before. The name shows on the concentration line, the spell timer and in History, where you can change it.
- **Edit steps** (footer, next to Undo). Lists this session's recent changes. **Undo from here** rolls back to before a step;
  **Edit** and **Remove** change one step and keep the later ones, with a preview of what that does to the sheet. The list is
  not saved, so it starts empty on each launch.
- **Set your own numbers** (bottom of Stats & saves). For when the table's number is not the sheet's: Speed, Armor Class, maximum
  hit points, initiative modifier, spell save DC and spell attack. Effects and ability changes still apply on top, and **Reset**
  returns to the sheet's.

## Weapons and attacks

The strip above the stage has three tabs: **Spells & features**, **Weapons & attacks** and **Feats & traits**. The spell search bar, sort and
filters belong to the spells tab only, and the tab you are on is not remembered between launches. `/` jumps to the search of whichever tab has one.

- **Weapons.** Every weapon on the D&D Beyond sheet, magic first, each with its to-hit, damage, reach or range, properties and
  weapon mastery. Click one for the rules text of each property. The numbers come from your ability scores and proficiency (hover
  one for what it is made of), with the effects on you and exhaustion included; add Bless or a magic weapon's own bonus yourself. A Heavy weapon you
  are too weak or clumsy for (Strength 13 for melee, Dexterity 13 for ranged) is flagged "Disadvantage". Reach counts the Reach
  property (a Halberd reaches 10 ft).
- **Mastery.** The mastery property is lit when the sheet says you chose it for that kind of weapon ("Cleave (Halberd)" covers the
  Halberd and a magic Halberd), and struck through ("Push, not mastered") when you did not. Masteries and a magic weapon's state can
  change, and the app only knows them as of the last import (`npm run seed`).
- **Attack action and Unarmed Strike.** How many attacks one Attack action gives (Extra Attack), and your Unarmed Strike's to-hit,
  damage and Grapple or Shove DC.
- **Attack options.** The spells and features that go with an attack, as ordinary cards you can cast or use right there: Smites,
  Hunter's Mark, Divine Favor, Magic Weapon, Vow of Enmity and Breath Weapon (the list is `scripts/data/attack-riders.ts`).
  Spells you have not prepared are left out and counted in a line under the cards. These cards ignore the spell filters.

## Feats and traits

The **Feats & traits** tab is the reference for everything that has no tile of its own, as cards under a heading each: the Oath of Vengeance
features you have reached (the Oath spells, Vow of Enmity), your Dragonborn traits (Draconic Ancestry, Breath Weapon, Damage Resistance,
Darkvision, Draconic Flight, Languages) and your feats (Savage Attacker, the Blessed Warrior Fighting Style, Weapon Mastery, Dark Bargain). Nothing here is spent or saved.

- Each card has a round badge for when it applies (**P** always on, **A** action, **B** bonus action, **R** reaction, **If** when something
  triggers it), a one-line summary and "See also" buttons that open the spells and tiles it grants (the Oath spells, Breath Weapon). Press the card for its full text.
- **Search** (`/`) reads the name, summary and full text, and the chips narrow by where it comes from (Oath, Species, Feats) and when it applies.
  The chips offered are the ones you have. The search and chips are not remembered between launches.
- While you search on the spells tab, the feats and traits that match appear under the spell cards.
- Re-seeding after a level-up brings in the Oath features you have reached (Relentless Avenger at 7, Soul of Vengeance at 15, Avenging Angel at 20).
  What is listed, and each summary, is `scripts/data/trait-overlay.ts`; a feat or species trait the sheet has that is not there makes `npm run seed` warn.

## The turn and the turn chart

The **This turn** panel (top of the left rail) tracks what you have used this turn. Four buttons, **Action**, **Move**, **Bonus
action** and **Reaction**, show *Ready* or *Used* (a used one is also struck through, so it never relies on color); press one to
mark it or clear it again. Casting a spell or using a feature marks its own step for you (an Action spell marks Action, a
Bonus action spell Bonus action, a Reaction spell Reaction). **Move** and the Attack action are only ever marked by hand,
because speed is spent in pieces and a weapon attack has no button. **New turn** (`N`) is for the moment your turn begins: it
clears all four, the spell slot and the cast count, which is also when your reaction comes back. Everything is saved with the
character, undoable, and logged ("Reaction used"). Rules are soft hints: a second action, bonus action, reaction or slotted spell
in one turn is flagged but never blocked. A reaction spell counts against the reaction, not your turn's slot.

**Turn chart** (button under the panel, or `T`) docks a chart of the turn beside the spell grid and stays open while you play:

- Your turn begins, Move, Action (Attack with its count and a button to the Weapons & attacks tab, Cast a spell with the slot
  state, Skill check, Something else), Bonus action, Free, Reaction, and End of turn.
- Steps you track show their state in words. The **Bonus action** and **Reaction** lists are your own prepared spells and features
  that take them (dimmed when nothing is left to pay for them); press one for its details.
- **End of turn** says what is still available: the bonus action when something could use it, and the reaction. It never nags about
  the Action or Move.
- A detail opened from the chart covers it (same edge, same width) until you close it. `Esc` closes the detail first, then the chart.
  In a window narrower than 1180 px the chart floats over the right edge instead of taking a column, with the spell list kept clear of it.
- Whether the chart is open is not remembered between launches.

## The companion screen

A read-only view of the sheet for the whole table, to put on a television or a second monitor: **View > Companion Window**
(`Shift+Cmd/Ctrl+C`), or the screen button in the banner. Press either again to close it. With a second display connected it opens
full screen there; with one it opens as an ordinary window you can drag, resize or send full screen (View > Toggle Full Screen).

It shows only what the table needs, big enough to read from across the room, and nothing in it can be pressed:

- **Hit points** as a large number and a bar that changes color with the state (Healthy, Bloodied at half, Critical at a quarter,
  Down at 0), plus temporary hit points and Armor, Initiative and Bardic Inspiration at the top.
- **Spell slots** as gems per level, and **Ready to cast**: your prepared spells by level with their casting time, concentration
  and whether a free cast or item charge pays for them. One that cannot be cast right now is dimmed and struck through, but stays
  put, so the list does not move as slots are spent.
- **Death saves** while at 0 hit points, **Concentration** with the turns left, other running spell timers, **conditions**, **This turn** (what is used: always a word as
  well as a color), the **resources** (Channel Divinity, Lay On Hands and so on) and the **latest** thing that happened.

It follows the sheet as you play (each save is pushed to it, so there is no delay and no polling), follows the theme and turn length
you pick in Settings, and scales to any window size as one picture. In a tall or narrow window it becomes one column. It cannot save,
export or reset anything: the main process refuses those calls from it.

## Getting started

```bash
npm install
npm run dev          # run the app with hot reload
npm test             # vitest
npm run typecheck    # node, web and test tsconfigs
```

| Script | What it does |
| --- | --- |
| `npm run seed` | Rebuilds `data/havel.character.json` from the raw D&D Beyond export in `data/raw/` (gitignored) |
| `npm run build:app` | Builds an unpacked macOS app into `dist/` |
| `npm run install-app` | Builds and installs to `/Applications` (flags: `--no-build`, `--dir`, `--open`, `--dry-run`) |
| `npm run icon` | Regenerates the app icon from `build/icon.svg` |

## Find anything

**Cmd+K** (Ctrl+K elsewhere), or the magnifier in the top bar. Type "wisdom save", "saving throws", "slots" or a spell's name to
see your numbers at once; **Enter** or a click goes to that spot and flashes it.

## Settings and color themes

Open settings with the gear button in the top bar, or **Cmd+,** (Ctrl+, elsewhere). **Esc** or "Back to sheet" returns.
Besides the theme, it holds the portrait, the spell timers' turn length, and **Spell effects**: the short show that plays
behind a card when you cast, with a default you pick and an override for any spell ("No effect" keeps it quiet).
Each theme is previewed as a miniature of the sheet, and choosing one applies instantly and is remembered.

| Theme | Character |
| --- | --- |
| Candlelit Oak | Warm dark wood and gold leaf (the default) |
| Moonlit Steel | Deep night blue and silver, under stars |
| Elven Glade | Deep forest green with leaf-gold trim |
| Ember Court | Wine-dark red and banked coals, copper accent |
| Parchment & Ink | The one light theme, for bright rooms |
| High Contrast | Black and white with a bold yellow accent |

The choice is a view preference, stored in the renderer's `localStorage` (key `paladex.theme`). It is separate from the
play state, so it is never undone, logged or exported. A tiny blocking script, `src/renderer/public/theme-boot.js`, applies
it before the first paint so there is no flash of the default theme on launch.

### Adding a theme

1. Add a `[data-theme='your-id']` block to `src/renderer/styles/themes.css`. Copy an existing block and change the
   values; every palette token must be present, as plain hex literals. Set `color-scheme: dark` or `light` in the block.
2. Add `{ id, name, blurb }` to `THEMES` in `src/renderer/domain/themes.ts`.
3. Give it a window texture in `src/renderer/styles/backdrop.css`: copy the closest theme's rules (the `.backdrop__tex`,
   `__marks` and `__edge` blocks), pick masks and token tints, and check it in a screenshot. Or set `display: none` on
   `.backdrop` for a plain theme, as High Contrast does.
4. Run `npm test`. `domain/themes.test.ts` checks that the registry and CSS agree (no missing or orphaned blocks) and
   enforces WCAG AA contrast (4.5:1) on every text pair of every palette. Each palette needs a secondary (`--second`) and
   tertiary (`--third`) accent with hues at least 40 degrees from the gold and from each other; the test fails otherwise.

The settings preview needs no extra work: it wears the theme through `data-theme`, so it always matches the real UI.

## Window and layout

The window reopens where you left it: size, position, maximized and full-screen state are saved to `window-state.json` in the
profile folder (next to the `state/` folder, but never part of the play state, so a reset leaves it alone). If the saved monitor is
gone the window opens centred on the main display, and a frame larger than the screen is fitted to it. Minimum size is 960x560.

Every page fills the window. The rail, detail drawer and card columns grow with the width (`--rail-width`, `--drawer-width`,
`--card-min` in `tokens.css`), so a wide window shows more cards per row and the settings page uses the full width.

## Motion and ornament

Candle-flicker light and vignette behind the page, gilt corner studs on panels, heading lozenges, gems that kindle and glint,
a pulsing frame and turning rune ring while concentrating, a ring of light on Cast, a heartbeat on the HP bar at 25% or less,
and a wash of light on short and long rests. It is all CSS and inline SVG (no assets, no JS animation), tinted by the active
theme, and switched off entirely by the system's "reduce motion" setting.

## Where things live

```
src/main/       Electron main process: windows (sheet and companion), menu, IPC, atomic JSON store with backup
src/preload/    The `window.paladex` bridge
src/shared/     Types, zod schema and constants shared by every process
src/renderer/
  domain/       Pure game logic (slots, rests, turns, filters, themes) with colocated tests
  state/        zustand stores: play state (persisted), UI state (filters and sort remembered in localStorage), theme (localStorage)
  components/   React components
  styles/       tokens.css (default palette, token contract, shared tokens), themes.css (other palettes), backdrop.css (window texture), app.css
  public/       theme-boot.js, the pre-paint theme script (static, copied as-is)
scripts/        Seeding, icon and install tooling
data/           Seeded character JSON
```

Play state is saved to `~/Library/Application Support/Paladex`. Set `PALADEX_USER_DATA=<dir>` to use a throwaway
profile when testing; this matters because Electron ignores `$HOME` on macOS.
