# Roadmap

The owner's priorities: make the game fun and polished first; online hosting and deployment come later. The game is released only when it is a good, complete product. Money goal: a modest side income.

## Done

- **Core game:**
  - 1–4 players on keyboards, controllers and touch.
  - Chopping, salads, soups, burning, dish washing.
  - Training with a guide, and solo play with two cooks.
- **Online co-op:** WebRTC with the host in charge, guest prediction, a lobby, invite links, and tests with simulated lag and loss.
- **Phase 1:** menus and progress, stars, touch controls, phone landscape mode.
- **Phase 2:**
  - The "sprouts grow food" twist: seeds, watering, planters.
  - Compost and fertiliser, weather (rain, heatwave), pings.
  - The Italy chapter (pizza, pasta).
- **Group 1:** automated tests, a single ingredient table, a smaller download.
- **Group 2, part 1:** the Japan chapter (ramen, rice bowls, sushi mats, conveyor belts, three kitchens).
- **Name and look:**
  - Renamed to *Cook'in To'gather*, with the TO + GATHER logo.
  - Wooden Toybox restyle: kitchen, cooks, menus, food, and the Fredoka font.
  - Finishing touches: steam over hot bowls, toy-like sounds and music (marimba, wood blocks), chapter ribbons in the kitchen select.
- **Stage 1: finish and polish** (2026-12-14):
  - Phone speed: still parts of kitchens and cooks are merged (282 → 146 draw calls), a phone benchmark (`npm run bench:phone`) and `npm run dev:lan` for testing on a phone. Numbers below.
  - Game feel: a "served" stamp on the ticket, coins flying to the score, a happy hop, a pulsing burn badge with a soft tick that speeds up, and combos (×2 to ×4 within 8 s, +5 tip per step), shared online.
  - Comfort settings: colour-blind help (player shapes and ticket words), keyboard key remapping with "Reset to default", relaxed mode (+50 % time, separate stars and bests), chop by holding or by tapping.
  - Training: one hint at a time (walk, pick up, board, chop, plate, serve) with the real buttons of the device in use.
  - Not done: chapter-card and key art, because the images are not in `design/` yet (see Next). Stars were not retuned: combos only come in short bursts, so they don't make the star scores too easy.

## Phone measurements (Stage 1, 2026-12-14)

How: `npm run bench:phone` opens Chrome with a phone-sized landscape screen (844 × 390, pixel ratio 3, touch) and slows the CPU down 4× (DevTools throttling). It plays the four kitchens of `npm run shots` with 4 cooks, on each graphics setting. The laptop screen ran at about 56 Hz, so 56 FPS is the top.

What changed: the parts of a kitchen that never move are now merged into one mesh per material when the kitchen loads, and so are the parts of each cook (body, apron, hat). The look is identical (screenshots match pixel for pixel), but the GPU gets far fewer separate drawing jobs.

| Setting | Kitchen | Draw calls before → after | FPS before → after | CPU ms before → after |
|---|---|---|---|---|
| High | First Shift | 371 → 153 | 55 → 56 | 10.4 → 8.1 |
| High | Soup Kitchen | 395 → 179 | 55 → 56 | 12.0 → 10.7 |
| High | Pizzeria | 359 → 139 | 55 → 52 | 11.0 → 11.0 |
| High | Sushi Train | 557 → 221 | 53 → 56 | 12.5 → 8.2 |
| Medium | Sushi Train | 557 → 221 | **46** → 56 | 15.2 → 10.4 |
| Medium | other three | 359–395 → 139–179 | 53–55 → 55–56 | 11.3–11.5 → 9.0–9.1 |
| Low | all four | 183–302 → 72–133 | 55–56 → 56 | 7.3–10.2 → 5.3–7.8 |

- Only "medium" in Sushi Train fell under 50 FPS before. Now every kitchen stays at 52–56 on every setting.
- "Low" was already fast (no shadows, 75 % resolution). It got cheaper too, so nothing had to be removed from it, and "high" looks the same as before.
- Desktop benchmark (`npm run bench`, kitchen + 4 cooks): 282 → 146 draw calls, 65k triangles (unchanged), CPU 2.5 → 2.0 ms per frame.
- The numbers move by a few FPS from run to run on a laptop. A real phone is still the real test (see Next).

## Home menu (done)

The title screen is now a home menu with a sidebar, a big Play button and picture cards. Still to check: a real phone, controllers, and joining an online game from it.

Visual refresh (done): the Worlds page is floating toy islands from the owner's AI art, with a sky, drifting clouds and a cloud bank. The Christmas key art is the home background. Custom icons, picture cards, and the Multiplayer, How to play, Settings, pause, results and in-game screens all share the same look.

Later improvements (the owner chose to skip these for now):
- **Season switch:** show the Christmas background in December and a normal-season one the rest of the year, picked from the player's date (no download, both pictures ship with the game). Needs a second picture: the same kitchen, Sprouts and camera without the Christmas decorations. Idea: `?season=winter` to preview. More seasons (autumn, spring) would each need one picture.
- **4K home background:** upscale `design/home-bg-christmas-wide.jpg` (now 1344×756, soft on big screens) and replace `src/menu-art/hero.webp`.

## Home world redesign (done, needs playtesting)

Every Home kitchen after First Shift now pushes teamwork with its own shape: Soup Kitchen is split by a wall, Greenhouse is a garden room inside a track, and Dinner Rush is a long table with the dinner bell and the cat (the Home finale).

To check with real players: whether the Greenhouse track is funny or frustrating, whether 45 s is right for a rush, and whether the star scores still fit (they were not retuned).

## Italy rebuild (done, needs playtesting)

Italy has its own novelty: the wood-fired oven. Four kitchens: an open Pizzeria, the U-shaped Pasta Bar, the staircase of Nonna's Garden, and the Pizza Festival finale with four ovens in a cross.

To check with real players: whether 40 s per log is right, whether four ovens are too much in the finale, and the star scores (not retuned).

Each new world gets one idea of its own that grows over its four kitchens.

## Next

1. **Fourth country:** the owner hasn't decided yet. Options: Mexico, India, or another.
2. **A harder finale kitchen** for each country.
3. **Style follow-ups:** these need the image files in `design/` (skipped in Stage 1 because they are missing).
   - Put the chapter-card pictures in the chapter ribbons.
   - Put the kit's spec sheet text in `docs/STYLE.md` if it is generated.
4. **Real phone test:** frame rate on a mid-range phone (the target is a steady 60, with 30 acceptable on low quality), with `npm run dev:lan`. Also listen to the burn tick on a phone speaker.
5. **Bots cooking the new dishes:** the bots wander but don't really cook Japanese dishes yet.
6. **Playtesting** with real players.

## Later (only when the owner asks)

- Host the lobby online, add a TURN relay, deploy the game.
- Store page, trailer, release.
