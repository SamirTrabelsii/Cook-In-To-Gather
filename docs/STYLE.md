# Visual identity: Wooden Toybox

The look was chosen by the owner from AI-generated directions (Nano Banana). The rule: **the AI kit decides the style, the code adapts to it.** When the kit and the code disagree, follow the kit, unless it would hurt readability or phone performance. In that case, say what you simplified.

Mood: tactile, miniature and chunky, like a wooden playset with painted toy figures, small gadgets and garden patches. Friendly, cosy, a little chaotic; it is about teamwork.

## The kit (`design/`)

| File | What it shows |
|---|---|
| `1-direction-board.webp` | The chosen direction: logo, kitchen scene, palette, wood swatches |
| `2-logo.png` | Logo on light, on dark, and one-colour |
| `3-app-icon.webp` | App icon: a Sprout with a side-worn chef hat and a spoon |
| `4-cooks.webp` | The 4 Sprouts: front view, chopping, carrying a pot, watering |
| `5-kitchen.webp` | A full kitchen in the style |
| `6-ui-kit.webp` | Title, kitchen cards, tickets, score, buttons, toast, pause, results, touch controls |
| `7-ingredients.webp` | Raw, chopped and cooked ingredients, and the finished dishes |
| `before/`, `after/`, `compare-*.jpg` | Screenshots before and after the restyle |

Still to add: the chapter cards (Home kitchen, Italy "Nonna's Garden", Japan "Sakura Terrace") and the 16:9 key art.

## Palette

| Name | Hex | Used for |
|---|---|---|
| Toybox vermilion | `#E65100` | Main buttons, "Cook'in" in the logo, urgent timers, player 1 |
| Warm honey pine | `#F5B041` | "TO" in the logo, stars, highlights |
| Garden green | `#2E7D32` | "GATHER" in the logo, the serving counter, success toasts |
| Carved walnut | `#8D6E63` | Secondary buttons, chips, dark wood |
| Toy rain blue | `#4FC3F7` | Rain, weather, water |
| Unpainted birch | `#FFF8E1` | Panels, paper, counter tops |
| Pale balsa | `#D7CCC8` | Disabled and locked |
| Ink (text) | `#4E342E` | Text on light panels |

They are CSS variables in `src/style.css` (`--vermilion`, `--honey`, `--green`, `--walnut`, `--rain`, `--birch`, `--balsa`, `--ink`, `--frame`, `--pine`).

**Player colours** (`COOK_COLORS` in `src/cook.ts`): vermilion `#E8632B`, blue `#3FA9E8`, honey `#F2B23A`, plum `#9B6BD6`. The kit used green for player 4. Plum was picked instead, because green is already the leaves, the serving counter and the Greenhouse floor.

## Typography

- **Fredoka** (weights 400–700) for everything: logo, headings, body, numbers, buttons. It ships in `src/fonts/` (SIL Open Font License). Never load it from Google.
- Emoji icons (🍅 🥬) use the system emoji font.

## Logo

- Three words on two lines. "Cook'in" sits small on top in vermilion; below it, "TO" in honey and "GATHER" in green.
- All letters are chunky and painted, with a thick birch outline and a darker drop edge.
- A green sprout leaf takes the place of the apostrophe and joins TO to GATHER.
- On the title screen, TO and GATHER slide in from the sides and meet, then the leaf pops in. This is turned off when the player asks for reduced motion.

## UI rules

- **Panels:** birch with a 6 px honey-wood frame, an inner highlight, and a walnut drop edge.
- **Buttons:** painted wood with a thick bottom edge.
  - Hover makes them brighter. Pressed moves them down 4 px.
  - Disabled ones are balsa grey.
  - Vermilion is for the main action, walnut for the others.
- **Order tickets:** paper slips (`#FFFDF6`) clipped on with a small wooden peg, tilted slightly one way or the other. The timer bar is green, turning vermilion when urgent.
- **Score:** a wooden plaque.
- **Touch controls:** round wooden buttons. The main action button is vermilion.

## 3D art direction

- **Shapes:** chunky blocks with small bevels. Use `RoundedBoxGeometry` with **1 segment**; 2 segments costs 3× the triangles. Low-poly trees and bushes, flat-shaded.
- **Materials:** matte `MeshStandardMaterial`.
  - Painted wood uses the shared grain `DataTexture` in `src/level.ts` (64×64, made in code) multiplied with the colour.
  - No image textures.
- **Kitchen colours:**
  - Counters: honey and walnut bodies, birch tops.
  - Floor: honey planks a step darker than the tops, so stations stand out.
  - Serving counter: garden green.
  - Walls: cream plaster with honey-wood caps.
- **Floor by chapter:**
  - Home: honey planks.
  - Greenhouse: green.
  - Italy: terracotta.
  - Japan: wooden deck.
- **Around the kitchen:** a lawn, a picket fence, raised garden beds and low-poly trees.
- **Lighting:** warm late-morning sun (`#FFE6C4`) with soft shadows, a sky-and-grass hemisphere light, and a sky background `#CFE9F2`.
- **Camera:** front-facing and raised. The kit's turned isometric view was not used: it would change how the controls feel, and walls would hide the cooks.

## Sprout cooks

- **Body:** a pale wood peg toy (`#E4BE8E`) with a capsule body, a round head, dark eyes and rosy cheeks.
- **Head:** a green sprout (stem and two leaves) always visible on top. A small chef hat is worn to one side.
- **Player colour:** on the wrap-around apron, the scarf and the hat band, so it reads from every side and from above.
- **Animation:** bouncy squash and stretch when picking up and putting down, leaves sway when walking, blinking, dozing when waiting.

## Food and dishes

Match `7-ingredients.webp`, using simple shapes:

- **Raw ingredients:**
  - Tomato with a leafy green star on top.
  - Cabbage with darker outer leaves.
  - Golden onion.
  - Fat carrot with leaves.
  - Mozzarella ball with a wedge.
  - Pile of penne.
  - Noodle nest.
  - Burlap rice sack with white rice showing.
  - Striped salmon fillet.
  - Light brown egg.
  - Stack of nori sheets.
- **Chopped:**
  - Tomato slices.
  - Diced onion cubes.
  - Shredded mozzarella sticks.
  - Carrot and cucumber discs.
  - Striped salmon slices.
  - Egg halves.
- **Dishes:**
  - Salad on a cream plate with a honey rim.
  - Soup, ramen and rice bowl in **wooden bowls** with no plate. Soup has a wooden spoon; ramen has a standing nori sheet.
  - Pasta in a **white china** bowl with penne and red sauce.
  - Pizza with sauce, tomato slices, mozzarella and basil.
  - Sushi: maki pieces on a wooden board.
- **Tools:** copper pots, a brass watering can.
- **Not done yet:** cooked versions of single ingredients (fried egg, grilled salmon), because the game has no cooking step for them. Steam above soups and ramen is also missing.

## Home menu

- A dark green sidebar with the logo on a wooden plaque: Home, Worlds, Multiplayer, How to play, Settings.
- Worlds shows one floating toy island per country (the owner's AI art in `src/menu-art/island-*.webp`, full size in `design/`), the selected one large in the middle with wooden signs, vine progress bars and locks (`src/worlds-islands.ts`). `?worlds=list` shows the plain list.
- Home has "Ready to cook?", a big honey Play button, and two picture cards (Multiplayer, Worlds).
- The background is the owner's AI key art (`design/home-bg-christmas.jpg`, the Christmas version, shipped as `src/menu-art/hero.webp`). Its left 40% is kept calm because the title and Play button sit there.
- The Worlds card shows the three island pictures; the Multiplayer card shows the four Sprouts, cut out of `design/4-cooks.webp`.
- Multiplayer is two picture cards (Host, Join); How to play is a controls card plus one small card per rule, each with a drawn icon.
- Pause, results and Settings share the look in `src/panels.css`: a cream card with a wooden frame, outlined titles, glossy orange (main) and green (other) buttons, and the four Sprouts peeking over the top of the pause and results cards.
- The in-game screen (`src/hud-ingame.css`) keeps its layout but uses the same palette: paper order tickets with a honey peg and round progress bars, a cream score plaque with a wooden frame and a dark kitchen-name pill, glossy green and red toasts.
- Icons are drawn in `src/icons.ts` (inline SVG, no emoji): rounded chunky outlines with a sprout-green or honey accent.
- Phones held sideways get a narrower sidebar.

## Chapter banners

- In the kitchen select, each chapter starts with a wooden ribbon carrying the chapter name, its place name and a tagline from the chapter cards.
  - Home is honey wood ("The basics").
  - Italy is terracotta ("Nonna's Garden · Pizza & pasta").
  - Japan is cherry-blossom pink ("Sakura Terrace · Ramen & sushi").
- The names live in `CHAPTERS` in `src/levels.ts`.
- When the chapter card and key art images are added to `design/`, they can go in these banners and behind the title screen.

## Effects

- Particles: small, chunky bursts (chop bits, steam, sparkles), drawn as instances.
- Steam:
  - Pots steam while they cook.
  - Finished bowls (soup, ramen, pasta, rice) give off a thin wisp on counters and in hands.
  - Steam is drawn on each screen, so nothing extra goes over the network.
- Squash and stretch is light; no screen shake.
- Serving: the cook who served does a small happy hop (crouch, jump with hands up, soft landing).
- Burn warning: from the warning point, a round badge pulses over the stove or oven: vermilion disc, honey rim, a birch "!" drawn as shapes. It is one sprite, so it costs one draw call while it shows. The smoke stays.

## Game-feel UI (HTML over the game)

- **Served stamp:** a green rubber stamp ("✓ SERVED", garden green border and text on a light paper wash, tilted −12°) lands on the ticket, then the ticket slides up and fades.
- **Coins:** 3 to 5 small honey-wood discs (honey gradient, birch highlight, darker drop edge) pop up from the serving counter and arc to the score plaque. More coins for a longer combo.
- **Combo chip:** under the clock on the score plaque, a garden-green chip says "Combo ×3 +10 tip" in birch, with the number in honey and a thin honey bar that empties over 8 s. It pops in and fades out when the combo breaks.
- With reduced motion on, the coins are skipped and the stamp and ticket animations are near-instant.

## Comfort UI

- **Player shapes** (colour-blind help on): circle, square, triangle, star, always in that player order. In 3D they are flat outlines in the player's colour: a ring under the cook (one extra draw call per cook, only while the setting is on) and the tile marker in front of them. In the HTML they are the glyphs ● ■ ▲ ★ in the player dot.
- **Ticket words:** a small line in cocoa under the icons ("3 × onion", "pizza: mozzarella + tomato"); only with colour-blind help on. Urgent tickets then also get diagonal stripes on the bar and a ⏰ before the name, so the alarm does not rely on red alone.
- **Settings card:** scrolls on short screens. A small cocoa note explains relaxed mode under its row.
- **Key table:** one row per action, one column per keyboard. Each key is a birch "key cap" button with a wood-frame border; the one waiting for a new key turns vermilion, bobs gently and says "Press a key…". "Reset to default" is a ghost button under the table.
- The level name says "· relaxed" during a relaxed round, and kitchen cards show relaxed stars when relaxed mode is on.

## Sound

- The game's voice is a wooden toybox: a marimba (`mallet` in `src/audio.ts`) and wood blocks (`wood`), both made in code.
- **Interface and cooking sounds use them:** pick up, put down, chop, serve, wrong move, orders, ping, stars, start and end.
- **Natural sounds stay natural:** water, sizzling, rain, metal plates.
- **Music is a small toy band:** marimba melody and arpeggios, a wood-block beat, a shaker, and a soft plucked bass. It is calmer on menus and faster near the end of a round.

## Phone budget

- The budget is about **230 draw calls and 61k triangles** for the reference kitchen with 4 cooks (`npm run bench`). After Stage 1 it uses **146 draw calls and 65k triangles** (the steam and toy details from the last restyle added triangles; merging still parts cut the draw calls from 282).
- Parts that never move are merged when a kitchen loads (`bakeStatic` in `src/level.ts`), and each cook's still parts are merged too (`MERGED` in `src/cook.ts`). New static decor costs no extra draw call if it uses an existing material.
- Report both numbers when adding visuals.
- The game lowers resolution and shadows by itself on slow devices (`RES_STEPS` and `SHADOW_STEPS` in `src/main.ts`).
