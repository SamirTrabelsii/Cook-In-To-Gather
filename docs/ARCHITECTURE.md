# Architecture

A Vite + TypeScript game using three.js and Web Audio, with no other runtime libraries (`ws` is used only by the lobby server). Everything visible or audible is generated in code; the only asset files are the Fredoka font files.

## Frame loop (`src/main.ts`)

- The **simulation** runs at a fixed 60 Hz (`game.step(dt, read)`). It reads each seat's `ControlState` from `Input` (keyboards, controllers, touch) or from the network.
- **Rendering** runs at the screen's rate (`game.render(alpha, …)`). It blends between the last two simulation steps.
- Performance stats come from `PerfMeter`. The game lowers resolution and shadows when frames get slow, and players can set the quality on the Settings screen.

## Game state (`src/game.ts`)

- `Game` owns the `Level` (tiles and stations), the `Cook`s, the items, orders, score, timer, weather, pings and bots.
- **Tiles:**
  - The kitchen is a grid of `Tile`s (`src/types.ts`).
  - A tile holds at most one `Item`, or for crates and racks a count.
  - Stations (board, stove, oven, sink, planter, compost, mat, belt…) also keep `progress` on the tile.
- **Items:** an `Item` is plain data (kind, ingredient, contents, soup, cook/burn, chopped…) plus a `THREE.Group` mesh.
  - `refreshItemMesh` (`src/items.ts`) rebuilds the mesh only when `lookOf(item)` changes.
- **Actions:**
  - `grab(cook)` covers picking up, putting down and combining.
  - `use(cook, dt)` covers holding Chop: chopping, washing, rolling dough, rolling sushi.
  - When a move isn't allowed, `whyNot` explains it in a toast.
- **Notifying others:** `version` goes up whenever the world changes in a way guests must hear about.
- **Output:** sounds and particle effects go through `GameOutput`. That lets the host forward them to guests.
- **Combo:** `serve()` raises `combo` if the last serve was less than `COMBO_WINDOW` (8 s) ago and records `lastServe` (order, cook, tile, points). Only the host breaks a combo; guests count `comboLeft` down in `coast()`. Both travel in `WorldMsg` (`cb`, `sf`), so the stamp, coins and hop show on every screen.
- **Relaxed mode:** `game.relaxed` is set before `start()` and multiplies the round time by `RELAXED_TIME`. `Progress` keeps relaxed bests under `relaxed:<kitchen id>` in the same save key.
- **Training guide:** `updateGuide()` works out the next hint from what is in the kitchen (`move`, `take`, `board`, `chop`, `plate`, `serve`); the HUD turns it into words with the real buttons (`hud.keyHint`).
- **Burn badge:** `warnTexture()` draws on a canvas, but only when rendering, never in tests.

## Data tables

- `src/ingredients.ts`: every ingredient, in one place.
  - How it is prepared: `chop`, `roll`, `boil` or `sheet`.
  - Where it can go (`uses`).
  - Which bowl it makes, and how many fill a pot.
  - Colours, crate and seed letters, and a one-letter network code.
- `src/levels.ts`: recipes (`salad | soup | pizza | bowl | sushi`), chapters, and the kitchens as 14×9 text grids with a menu, timer, theme and options (weather, dirty plates…).
- `src/level.ts`: the grid legend.
  - Letters for crates and seed boxes come from the ingredient table.
  - Belts are `> < ^ v`; each belt tile links to the `next` tile.

## Online co-op (`src/net/`)

- **Lobby:** `src/net/signal.ts` (client) and `server/signal-core.js` (server) only swap WebRTC offers and answers. The lobby runs on `/signal` in `npm run dev`, or alone with `npm run lobby`.
- **Connection** (`peer.ts`): two data channels.
  - An unreliable, unordered one for inputs and snapshots.
  - A reliable one for world, effects and join messages.
- **Host** (`host.ts`): the only machine that runs the rules.
  - It sends a `WorldMsg` (`exportWorld`) when `version` changes.
  - It sends snapshots of cooks and progress bars 30 times a second (`progressWire`).
  - Effects go out as `FxMsg`.
- **Guest** (`guest.ts`):
  - Sends its inputs, repeating the last 8 to survive packet loss.
  - Predicts its own cooks and fades corrections in smoothly.
  - Draws other players 100 ms in the past.
  - Applies the world with `importWorld`.
- **Wire format** (`protocol.ts`): compact tuples. Ingredients travel as their one-letter codes.

## Drawing cost

- `Level.bakeStatic()` merges every mesh that never moves into one mesh per material when a kitchen loads. Items, station looks and progress bars stay separate because they move or change.
- Each cook merges its still parts (`MERGED` in `src/cook.ts`): body and head, apron and scarf, cheeks, hat.

## Input and settings

- `src/input.ts` reads keyboards with the player's own key map (`setKeys`), and in tap mode turns each Chop press into a short burst (`TAP_TICKS`), so the rules and the network don't change.
- While a key is being remapped, `input.capture` takes the next key press before the game sees it.
- `src/progress.ts` loads settings field by field with defaults, so older saves keep working.

## Tests (`test/`)

- Vitest runs in Node, with no browser or WebGL.
- `harness.ts` loads a kitchen with two keyboard players and gives tests helpers: walk to a tile, press Grab, hold Chop, run time forward.
- Because of this, `game.ts`, `level.ts`, `items.ts` and `cook.ts` must not touch `document` or a canvas.

## Browser tools (`tools/`)

- These are small scripts that drive Chrome over the DevTools protocol, using the game's dev hooks: `__game`, `__camera`, `__frame`, `__perf`, `__net`.
- They don't need Puppeteer.
- Each one starts its own Chrome window, with a separate profile in the temp folder.
