# Cook'in To'gather: guide for Claude and other AI assistants

An original co-op cooking game for the browser: 1–4 "Sprout" cooks (wooden toy figures with a leaf on their head) chop, cook, bake, roll sushi, **grow food** and serve orders together, on keyboards, controllers, touch screens or online.

Read this file first. Details live in:
- `README.md`: how to play, the kitchens, test results.
- `docs/ARCHITECTURE.md`: how the code fits together.
- `docs/STYLE.md`: the visual identity (palette, fonts, 3D and UI rules).
- `docs/ROADMAP.md`: what is done, what comes next.

## Rules that always apply

- **The name is exactly `Cook'in To'gather`**, with both apostrophes. The logo always highlights **TO + GATHER** (bringing people together).
- **Original work only.** It is in the same genre as Overcooked, but never copies its name, characters, art, levels or look.
- **No early release.** The owner publishes only when the game is complete and polished. Do not suggest itch.io, early access or a public launch unless asked. Online hosting (lobby server, TURN relay, deployment) is a later phase.
- **The style comes from the owner's AI-generated kit** in `design/`. Adapt the code to it; don't invent a new style. See `docs/STYLE.md`.
- **Phones matter.** Real-time 3D must stay light: shared geometry and materials, instancing, few draw calls, no large textures. Report draw calls and triangles when a change adds visuals.
- **Keep the save keys.** `sprout-kitchen.settings` and `sprout-kitchen.progress` in `src/progress.ts` stay as they are, so old saves keep working.
- **No downloads at play time.** Everything is generated in code, except the Fredoka font in `src/fonts/` (SIL OFL) and the small menu pictures in `src/menu-art/`, which are screenshots of the game shipped with it. Never load fonts or assets from a CDN.
- **Plain language** for the owner: short sentences, no jargon in summaries.

## Commands

```powershell
npm install
npm run dev          # game + lobby on http://localhost:5173 (?bench runs the benchmark)
npm run dev:lan      # same, also reachable from a phone on the same Wi-Fi
npm run typecheck    # tsc --noEmit
npm test             # Vitest: rules, kitchens and network in Node, about 8 s
npm run build        # typecheck + tests + production build in dist/
```

Browser tools (need `npm run dev` and Google Chrome; set `CHROME` if it is elsewhere):

```powershell
npm run shots                 # menu, 4 kitchens, results  -> design/after/
node tools/home-art.mjs        # retake the home menu pictures -> src/menu-art/
npm run shots:food            # every ingredient and dish up close -> design/after/
npm run net:soup              # two browsers online, guest at 120 ms lag / 5 % loss
npm run net:sushi             # same, in Sushi Train (belts and the sushi mat)
npm run bench                 # frame-rate benchmark (keep the window visible)
npm run bench:phone           # phone-sized screen, CPU slowed 4x, 4 kitchens x 3 graphics settings
```

Pass another output folder after `--`, for example `npm run shots -- http://localhost:5173 design/before`.

## Code map

| Path | What it does |
|---|---|
| `src/main.ts` | Renderer, camera, lights, game loop (fixed 60 Hz simulation), online mode, dev hooks |
| `src/game.ts` | The rules: grabbing, chopping, cooking, orders, scoring, weather, pings, bots, network export and import |
| `src/level.ts` | Builds a kitchen from its text grid: tiles, stations, walls, garden; station animations |
| `src/levels.ts` | Kitchen grids, recipes, chapters, themes |
| `src/ingredients.ts` | **The one table of ingredients**: prep, uses, colours, crate and seed letters, network codes |
| `src/items.ts` | 3D looks of food, plates, bowls, pots, pizzas, sushi; `refreshItemMesh` redraws when `look` changes |
| `src/cook.ts` | The Sprout cooks: movement, dash, animation, player colours |
| `src/hud.ts`, `src/style.css` | Menus, order tickets, score, toasts, touch controls (HTML over the canvas) |
| `src/home-menu.ts`, `src/home-menu.css` | The home menu: rearranges the title screen (sidebar, Play, cards); `?look=classic` shows the old card |
| `src/input.ts`, `src/touch.ts` | Keyboards, controllers and the touch stick |
| `src/audio.ts` | Sounds and music, generated with Web Audio |
| `src/particles.ts` | Instanced particle bursts |
| `src/progress.ts` | Settings and best scores in localStorage |
| `src/net/` | Online co-op over WebRTC: `host.ts` runs the rules, `guest.ts` predicts and corrects, `protocol.ts` is the wire format |
| `server/` | The lobby (signalling) server |
| `test/` | Vitest tests; `harness.ts` drives the real game without a browser |
| `tools/` | Chrome scripts for screenshots, online checks and the benchmark |
| `design/` | The visual identity kit, plus before/after screenshots |

## How to make common changes

- **New ingredient:** add it to `src/ingredients.ts`, then run `npm run typecheck`. TypeScript points at `RAW_LOOK` and `CHOPPED_LOOK` in `src/items.ts`. Add recipes in `src/levels.ts`. The tests check that layout letters don't clash and that every dish on a menu can be made.
- **New kitchen:** add a 14×9 text grid with its menu and theme to `LEVELS` in `src/levels.ts`. The `levels` test checks reachability from every spawn and runs bots in it for two minutes.
- **New station:** add a `TileKind` in `src/types.ts`, a legend letter and a builder in `src/level.ts`, and its rules in `src/game.ts`. If it has a progress bar, add it to `PROGRESS_KINDS` so guests see it move.
- **Anything a guest must see:** it must survive `exportWorld` / `importWorld` (or `progressWire` / `applyProgress`) in `src/game.ts`. Add a check to `test/network.test.ts`.

## Things that bite

- `level.ts`, `items.ts` and `game.ts` also run in Node for the tests: **no `document` or canvas** there. The wood grain is a `DataTexture` for this reason.
- Bump `game.version` after changing the world by hand, or the host won't send it.
- An item's mesh only updates when `lookOf(item)` changes. Put any new visible state into `look`.
- Geometry and materials in `items.ts`, `level.ts` and `cook.ts` are shared module-level objects. Don't dispose them per item.
- Dev-only hooks (in `npm run dev`): `__game`, `__input`, `__touch`, `__net()`, `__frame(t)`, `__camera`. `__perf()` (frame stats) exists in every build.

## Before saying a change is done

1. `npm run build` passes (types, tests, bundle).
2. For visual changes: `npm run shots` (and `shots:food` for food), then look at the images. Compare with `design/before/` when restyling.
3. For anything shared online: `npm run net:soup` or `npm run net:sushi` shows 0 errors and matching state on both sides.
4. Update `README.md` (rules, kitchens, test notes) and `docs/ROADMAP.md` when a feature lands.
