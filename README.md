# Cook'in To'gather

The title reads as **TO + GATHER**: on the title screen "TO" (honey) and "GATHER" (green) slide in and meet, joined by a sprout leaf in place of the apostrophe.

An original co-op cooking game for the browser: 1–4 wooden "Sprout" cooks on keyboards, controllers, touch screens or online. They cook together and also grow their own food.
Every model, sound and the music is generated in code; the only asset files are the Fredoka font.

| Read next | For |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Rules, commands, code map and checks (for people and AI assistants) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How the code fits together |
| [docs/STYLE.md](docs/STYLE.md) | The visual identity: palette, fonts, 3D and UI rules |
| [docs/ROADMAP.md](docs/ROADMAP.md) | What is done and what comes next |

## Run it

```powershell
npm install
npm run dev
```

Open http://localhost:5173. Open http://localhost:5173/?bench to run the benchmark automatically.

**Try it on your phone.** Run `npm run dev:lan` and connect the phone to the same Wi-Fi as the computer.
On the phone, open the `Network:` address it prints (like `http://192.168.1.20:5173`).

```
npm test          # 103 rule, kitchen and network tests, about 8 s, no browser needed
npm run build     # type-check, tests, then the production build in dist/
npm run shots     # screenshots in Chrome (also shots:food, net:soup, net:sushi, bench, bench:phone; see CLAUDE.md)
```

| | Move | Grab / drop | Chop · wash (hold) | Dash | Swap cook (solo) | Ping |
|---|---|---|---|---|---|---|
| Keyboard 1 | W A S D | E | Q | Left Shift | R | F |
| Keyboard 2 | I J K L or arrows | O or Enter | U or Right Shift | H or Right Ctrl | Y | M |
| Controller | Stick or D-pad | A / ✕ | X / ▢ | B / ◯ | Y / △ | LB / RB |
| Touch screen | thumb on the left half | Grab | Chop | Dash | Swap | ❗ |

Menus: press any of your keys or buttons to join. On the home menu, left/right picks a kitchen and Grab starts.
On the results screen, Grab plays again and Dash goes back to the kitchens. **Esc** pauses (local games), **P** shows the performance panel.

## How it plays

- **Training.** New players start with a guided round: 3 fixed orders, no clock, and a yellow arrow plus one line of help for the next step: walk, pick up, put on the board, chop, plate, serve. Each hint names the real button of the devices in play (your own keys if you changed them, the controller button, or the touch button) and says "tap" instead of "hold" if you chop by tapping. A hint goes away as soon as you've done it; the walking hint only shows once. Hints never stop you from playing. From the second order there is one extra tip (dash, then swap or share the work). Training has no stove, so there is no cooking hint: Soup Kitchen's start card explains pots.
- **Solo.** A player alone gets two cooks and swaps between them; the waiting one dozes. Solo rounds also get 20 s more per order and orders come 35% less often.
- **Phones and tablets.** On a touch screen, tap Start: a floating stick appears under your left thumb and four buttons on the right, plus a pause button. The game asks for landscape, goes fullscreen and starts on medium graphics.

- **Salads.** Take veg from a crate, chop it on a board, put the pieces on a plate (up to 3 kinds), serve it at a green counter.
- **Soups.** Put 3 chopped veg of one kind in a pot on a stove. It cooks for 9 s, dings, then starts to burn 12 s later. Before it burns, a pulsing "!" badge appears over the stove and a soft tick speeds up; the smoke grows too. Pour it onto an empty plate. Bin a burnt pot to empty it.
- **Dirty plates.** In some kitchens, served plates come back dirty to a hatch 7 s later. Drop them in the sink and hold Chop to wash (2 s each); clean ones wait on the rack.
- **Growing.** Carrots don't come in crates. Plant a seed packet in a planter, water it with the can (3 waterings per fill, refill at a sink), harvest when ripe. Plants only grow while the soil is wet, and it dries in 12 s.
- **Compost.** Scraps, wrong ingredients, burnt pizzas and burnt pots go in the compost bin (a full pot is emptied and stays in your hands). Every 3 scraps make a fertiliser bag worth +5 points (burnt food counts double); the bin holds 3 bags. Fertilise a planted seed and it grows twice as fast while its soil dries half as fast.
- **Weather.** In the garden kitchens (Greenhouse, Nonna's Garden), an 18-second weather event comes every 35–50 s: rain waters every planter for you, a heatwave dries the soil 3 times faster. A banner shows it and the light changes colour.
- **Pizza.** Hold Chop on a board to roll dough into a base, add chopped toppings (tomato, mozzarella, basil; each at most once), bake it in the oven for 8 s. It burns 10 s later. Pizzas are served as they are, without a plate.
- **Bowls.** One pack of pasta, noodles or rice fills a pot (no chopping). It boils for 9 s like soup; pour it onto a plate and add up to 2 different chopped toppings. Each base takes its own toppings: pasta takes tomato, mozzarella and basil; ramen takes egg and salmon; a rice bowl takes egg, salmon and cucumber. Egg ramen and an egg rice bowl are different dishes.
- **Sushi.** Lay a nori sheet on a bamboo mat, pour a pot of cooked rice onto it, add 1 or 2 chopped fillings (salmon, cucumber), then hold Chop for 1.6 s to roll it. Sushi is served as it is, without a plate.
- **Conveyor belts.** Anything put on a belt rides along it, one tile every 1.1 s, and waits at the end to be picked up (or is set down on the counter where the belt ends). A full belt queues up and moves together. In Sushi Train the belts are the only way across the kitchen.
- **Split kitchens.** In Soup Kitchen a full wall of counters separates the cooks: one side chops and washes, the other cooks and serves, and everything crosses over the wall. In Greenhouse, seeds and boards are in a garden room, the watering can and stoves are outside, and the planters are used from both sides.
- **Wood-fired ovens (Italy).** An oven only bakes while its fire burns. One log from the woodpile lasts 40 s (60 s solo, longer in relaxed mode). A cold oven just stops: nothing bakes and nothing burns.
- **Dinner rush.** In Dinner Rush a bell rings every 60 s (with a warning) and 3 orders land at once. Serve all 3 within 45 s (55 s solo) for +30. A cat naps in one end of the long table meanwhile, taking turns between the two sides, and waits if a cook is standing there.
- **Ping.** Press Ping to put a bubble over what you face for 3 s, in your colour. The icon fits the spot: a tomato over the tomato crate, a drop over a dry planter, a fire over a pot about to burn.
- **Scoring.** Each dish has a price plus a tip of up to 10 for speed. An order that runs out costs 10.
- **Combo.** Serve the next order within 8 s and you start a combo: ×2, ×3, up to ×4. Each step adds a bonus tip (+5, +10, +15). The score plaque shows the combo and a bar that empties; when it runs out the combo breaks and fades. A served ticket gets a green stamp, coins fly to the score, and the cook who served does a little hop. Each kitchen has 3 star scores; one star opens the next kitchen. Best scores and settings are saved in the browser.

**Comfort settings** (Settings screen, saved with the other settings; old saves get the defaults):

- **Colour-blind help.** Each player also gets a shape: circle, square, triangle, star. It shows on a ring under the cook, on the tile marker in front of them and on the player bar. Order tickets add the dish in words ("3 × onion", "pizza: mozzarella + tomato"), and an urgent order gets stripes and a ⏰.
- **Keyboard keys.** Each keyboard player can change Up, Down, Left, Right, Grab, Chop, Dash and Ping: click a key, then press the new one (Esc cancels). Taking a key already in use swaps the two. "Reset to default" puts the usual keys back. Controllers keep their buttons.
- **Relaxed mode.** Rounds last 50% longer. Relaxed stars and best scores are kept apart from normal ones, and a relaxed star also opens the next kitchen.
- **Chop and wash.** "Hold" (the default) or "Tap again and again": each tap chops for a quarter of a second, so no one has to hold a button down.

| Kitchen | Dishes | What's new |
|---|---|---|
| 0. Training | tomato slices, salad | guided steps, no clock |
| 1. First Shift | tomato slices, cabbage slaw, salad | the basics |
| 2. Soup Kitchen | tomato soup, onion soup | stoves, burning, dish washing; a wall splits the kitchen |
| 3. Greenhouse | carrot sticks, garden salad, carrot soup, salad | planting and watering; a garden room inside a track |
| 4. Dinner Rush | salad, slices, tomato and onion soup | a long table, the dinner bell and the cat |
| **🍕 Italy** | | |
| 5. Pizzeria | margherita, pizza rossa, pizza bianca | dough, mozzarella, wood-fired ovens; an open floor |
| 6. Pasta Bar | pasta pomodoro, pasta al formaggio, margherita | pasta in pots, dish washing; one cook inside a U-shaped bar |
| 7. Nonna's Garden | pizza basilico, pasta al basilico, caprese, marinara | basil from seed, compost, weather; a staircase wall |
| 8. Pizza Festival | margherita, pizza bianca, pasta pomodoro, pasta al formaggio | four ovens in a cross |
| **🍣 Japan** | | |
| 9. Ramen Stall | egg ramen, salmon ramen, egg rice bowl | noodles, rice, eggs, salmon; bowls with different toppings |
| 10. Sushi Train | cucumber roll, salmon roll, rainbow roll, cucumber salad | sushi mats, conveyor belts, a split kitchen joined only by belts |
| 11. Cherry Blossom Garden | rainbow roll, salmon ramen, salmon rice bowl, cucumber salad | cucumbers from seed, a belt down the middle, weather |

The Worlds page of the home menu shows one floating island per chapter (`?worlds=list` shows the plain list); pick an island, then a kitchen. Greenhouse also gets a compost bin and weather.

The kitchens are defined as text grids in `src/levels.ts`, so new ones are quick to add.

**Adding a food.** Every ingredient lives in one table in `src/ingredients.ts`: name, icon, network code, colours, how it is prepared (chopped, rolled into a pizza base, boiled, or laid on a sushi mat), what it can go into (salad, pot, pizza, pasta, ramen, rice bowl, sushi), which bowl it makes if it is boiled, and its crate or seed-box letter for kitchen layouts. Add an entry there and run `npm run typecheck`: TypeScript then points at the two spots in `src/items.ts` that need its 3D look. Add its recipes in `src/levels.ts`. The tests check that letters don't clash, every dish on a kitchen's menu can be made in that kitchen, and recipes only use ingredients in allowed ways.

**Tests** (`test/`) run the real game rules in Node, without a browser. `test/harness.ts` loads a kitchen with two players and lets a test walk a cook to a station, press Grab or hold Chop:

- `basics`: chopping, salads, soups and burning, dish washing, planting and watering, wrong-move messages
- `fire`: the wood-fired ovens, logs, and what a guest sees
- `italy`: pizza from dough to oven to burning, pasta, pesto, caprese
- `japan`: ramen and rice bowls, refused toppings, sushi from nori to roll, belts moving, queueing and reaching a guest
- `garden`: compost, fertiliser, rain, heatwave, weather timing
- `home`: the split rooms of Soup Kitchen and Greenhouse, the dinner rush, its bonus and the cat, and what a guest sees
- `players`: pings, swapping cooks in solo, Training and its hints in order (walk, pick up, board, chop, plate, serve)
- `comfort`: old saves load with the new settings, remapped keys, tap to chop, relaxed time and its separate best scores
- `combo`: combos build within 8 s, cap at ×4, break when too slow; the burn tick speeds up
- `network`: the full world, the progress bars, the combo and the Training hint survive a trip to a second game, like a guest's
- `levels`: every kitchen's grid, reachability (from every spawn, so split kitchens count), menu, and two minutes with bots without errors

**Download.** About 220 kB compressed in total: three.js is 137 kB in its own file (cached between game updates), the game 44 kB, the Fredoka font 34 kB, and the online code (about 4 kB) loads only when someone hosts or joins.

**Look.** The wooden-toy style follows the visual identity kit in `design/` (palette, logo, cooks, UI kit, before/after screenshots). The Fredoka font ships in `src/fonts/` under the SIL Open Font License (`src/fonts/OFL.txt`), so the game never fetches fonts from Google.

Test keys (also on the performance panel):

- **1**: add 250 / 1,000 / 3,000 animated objects
- **5**: draw those objects as separate meshes or instanced
- **2**: shadows 2048 / 1024 / off
- **3**: resolution
- **4**: bots on or off
- **B**: benchmark
- Fullscreen is on the Settings screen (F is now Ping).

### Game test (2026-12-13)

- Scripted rule checks: 45 out of 45 passed (chopping, cooking, burning, pouring, serving, plate return, washing, planting, drying, watering, harvesting, 3-part salads, wrong-move messages).
- Online, guest at 120 ms simulated lag and 5% loss: the guest joined, started the round, chopped a tomato and put it in a pot by walking there. Pot cooking progress matched the host (0.49 vs 0.50), both reached "done" together, 60 FPS on both, 0 prediction corrections, about 5–6 KB/s.
- Phase 1 checks: a scripted solo playthrough of Training (26 checks: every guide step, the arrow target, swapping cooks while carrying food, 3 orders then "Training complete") all passed. Touch controls were driven with simulated fingers: the stick moves the cook and stops when released, with a small dead zone; Grab, hold-to-Chop, Dash and Swap work. The online test was run again after the network messages changed and still matches on both screens.
- Phase 2 checks: every new kitchen can be walked and every station reached. Scripted rule checks all passed (32 in the end; the first run's failures were mistakes in the test script, plus one real fix: rain now keeps the soil fully wet). They covered rolling dough, toppings, baking in 8 s, burning 10 s later, serving without a plate, refusals with their messages, one pack of pasta per pot, pesto and caprese served, composting (scraps, a full pot, 3 make a +5 bag), fertiliser (ripe in 7.5 s, half drying), rain, heatwave (3× drying), weather starting and ending by itself, pings (icons, cooldown, one per cook, fade after 3 s, F key). The new state (pizzas in ovens, pasta plates, compost, fertilised plants, weather, pings) survives a round trip through the network messages. Two simulated minutes in each garden and Italy kitchen ran with no errors. The online test still matches: cooking 0.50 vs 0.49, 0 corrections, 60 FPS on both.
- Japan checks: 103 automated tests pass (23 new). Writing them found one real bug, which is fixed: a queue on a belt used to leave gaps, because the back of the line was moved first. In a two-browser online test in Sushi Train (120 ms lag, 5% loss), the guest watched a fish ride the belt smoothly to the end, and saw a half-made roll on the mat the same as the host. Timers and orders matched, 0 prediction corrections, 60 FPS on both, no errors.
- Benchmark on battery power: the game itself stays at 60 FPS (3.1 ms CPU per frame). The extra stress stages were slower and less steady than the earlier run, which was probably on mains power.

### Stage 1 checks (2026-12-14)

- 121 automated tests pass (18 new: combos, the burn tick, comfort settings, old saves, Training hints, and what a guest sees).
- `npm run shots` and `npm run shots:food`: 0 errors. The kitchens look the same as before the draw-call merge, plus the new serve effects.
- Online soup test (120 ms lag, 5% loss): host and guest both show combo ×2 and score 65, 60 FPS on both, 0 errors.
- Desktop benchmark: 146 draw calls (was 282), 65,174 triangles (unchanged), 2.3 ms CPU per frame. Phone numbers are in `docs/ROADMAP.md`.

## Online co-op

1. One player clicks **Host a game** and gets a 5-letter room code.
2. Friends type the code and click **Join**, or open the invite link (`/?join=CODE`).
3. Each friend presses one of their keys or buttons to take a seat. Each computer can bring several players.

How it works:

- **Lobby.** It only introduces the browsers to each other: `npm run dev` serves it on `/signal`, and `npm run lobby` runs it on its own (port 5199).
- **Direct connection.** After the lobby, the browsers talk directly over WebRTC data channels:
  - a fast channel with no resending, like UDP, for inputs and positions;
  - a reliable channel for everything that must arrive: items, orders, score, sounds and effects.
- **The host decides.** Only the host runs the game rules. Guests send their inputs; each packet repeats the last 8, so a lost packet costs nothing.
- **Guests move instantly.** A guest moves its own cook right away (prediction), then corrects it from the host's snapshots, which arrive 30 times a second. Small corrections fade out over a few frames instead of jumping.
- **Other players are smooth.** A guest draws the other cooks 100 ms in the past, blending between two snapshots.
- **Hidden host tab.** If the host's tab is hidden, a Web Worker clock keeps the game running.
- **Testing bad networks.** `?lag=120&loss=5` on a guest adds 120 ms of round-trip delay and drops 5% of fast packets.
- **Other networks.** Players on the same network need `npm run dev:lan`. Players on different networks also need the lobby hosted online and, for strict routers, a TURN relay (not included yet).

### Online test (2026-12-13)

Two Chrome windows on one computer; the guest had 120 ms simulated lag and 5% loss.

| Check | Result |
|---|---|
| Connect through the lobby | 2.5 s |
| Guest joins, round starts on both | ✓ |
| Guest grabs a tomato | both screens show it |
| Guest walks for 0.8 s | ahead of the host by 0.29 m while moving (the lag), then identical to 1 mm |
| Prediction corrections | 1 in the whole test |
| Network use | about 8 KB/s each way |
| Frame rate during play | 60 (host) and 59 (guest) |
| Host tab hidden | the game kept running: 28 snapshots/s |
| Guest leaves | their cook goes back to a bot |

## First results (2026-12-12)

Setup: Intel integrated graphics (ANGLE / Direct3D 11), Chrome, a 1584 × 805 window at 100 %, 60 Hz screen.
The table is the second of two runs.

| Scene | Objects | Draw calls | FPS | 1% low | CPU ms / frame |
|---|---|---|---|---|---|
| Kitchen + 4 cooks | 409 | 207 | 59.5 | 29.9 | 1.9 |
| +250 separate objects | 659 | 690 | 60.0 | 59.5 | 3.6 |
| +1,000 separate objects | 1,409 | 2,156 | 60.0 | 59.1 | 8.1 |
| +3,000 separate objects | 3,409 | 6,040 | 59.0 | 29.9 | 13.6 |
| +3,000 instanced objects | 3,409 | 215 | 60.0 | 58.8 | 2.8 |

The 1% low is the average speed of the slowest 1% of frames. Values near 30 come from one or two slow frames in a stage, not a steady drop.

What this shows:

- The game scene costs about 2 ms of the 16.7 ms frame budget.
- CPU time grows with the number of draw calls, not with the number of objects. 3,000 separate objects take 13.6 ms per frame; drawn as instances they take 2.8 ms.
- The 3,000-separate-objects stage is the realistic limit for weak laptops.
