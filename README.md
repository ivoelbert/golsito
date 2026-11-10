# Golsito

A PS1/PS2-style driving game set in a small neon coastal city at dusk. You drive a cheap tuned hatchback and build the most ridiculous car sound system possible: blast people on the street until they dance and pay, then spend it on louder gear.

**Play it: https://ivoelbert.github.io/golsito/** (`npm run deploy` builds it and force-pushes `dist/` to the `gh-pages` branch, which GitHub Pages serves; the source stays private)

## Run it

```bash
npm install
npm run dev      # opens on http://localhost:5173
npm run build    # production build in dist/
```

### Dev shortcuts (URL params)

| Param | What it does |
|---|---|
| `?state=onboard` / `garage` / `drive` | Skip the title and jump straight to a screen (creates a test profile if you have none) |
| `?debug` | Turns on the debug keys: B (copy a debug report) and F (free camera, also in the pause menu) |
| `?stats` | Logs draw calls, triangles and frame time to the console |
| `?auto=1` | Holds the gas (handy for testing) |
| `?at=x,z,heading` | Drops the car at a spot, heading in degrees (0 = north). Try `?state=drive&at=-60,-232,-90` (Barrio Color) or `?state=drive&at=470,-40,90` (El Mirador) |
| `?cam=x,y,z,yaw,pitch` | Starts in the free camera at that pose (degrees). Try `?state=drive&cam=-470,110,30,-90,-18` (the city from the sea) |
| `?vol=40&eq=MEGA BASS&loud=1` | Presets the stereo. Try `?state=drive&at=-271,-17,90&vol=30` (parked next to the surfers) |
| `?build=m3` | Gives you the recommended build at a milestone (`m0`–`m6`, `m7` = maxed out pirate build) |
| `?cash=5000` | Sets your cash |
| `?trunk=1` | Starts with the trunk open (needs a trunk build) |
| `?shop=woofer` | Opens a shop right away (`woofer`, `chapa`, `rayo`, `pirata`, or `trunk` for the trunk editor). Try `?state=drive&build=m5&shop=trunk` |
| `?diff=hard` | Plays on a difficulty (`easy`, `normal`, `hard`) without touching your save |
| `?mission=1` | Maxed-out car with half the city won over: the "make the whole city dance" mission |
| `?finale=1` | Maxed-out car, every crowd won over, parked by the FM Bolinha crew with the trunk open and the knob all the way up. `?finale=go` starts the earthquake right away |
| `?arc=2` | Plays chapter 2 (Santa Llanta) without touching your save's chapter (`?arc=1` for chapter 1) |
| `?hyd=m5` | Chapter 2: the recommended lowrider gear at a milestone (`m1` 2-pump kit … `m6` hopper … `m9` everything incl. the Pistón Cohete) |
| `?fans=all` | Chapter 2: every crowd already won over |
| `?finale2=1` | Chapter 2: maxed car, every crowd won over, parked next to La Gran Exhibición's judges |
| `?autoplay=1` | Chapter 2: shows play themselves (perfect hits), for testing |

In dev, `window.__golsito` exposes `crowds`, `stereo`, `vehicle`, `hud`, `build`, `trunk`, `finale`, `fans`, `applyBuild()` and `refreshGoal()` for the console.

Your profile (name, plate, car, volume, difficulty, cash, build, the crowds you've won over, run stats) is saved in `localStorage` under `golsito.profile.v1`. Clear it to see the onboarding again. Bumping `PROG` in `main.js` resets everyone's progress.

## Controls

| Key | Action |
|---|---|
| W / ↑ | Gas |
| S / ↓ | Brake, then reverse |
| A D / ← → | Steer |
| Space | Handbrake (drift) |
| Space + tap W (stopped) | Cortes: the clutch is in, so W just revs the engine. Every lift-off from high revs bangs and spits a flame; hold W and it bounces off the limiter. A crowd that just paid you dares you to do 5 for a tip |
| Q / E | Radio preset (previous / next) |
| Mouse | The stereo under the car: grab the volume knob and turn it like a real one (clockwise = louder), or scroll, EQ, LOUD, SRC, ⏏, TRUNK, presets 1–6 |
| SRC / ⏏ / drop files | **Custom radio**: SRC opens its window. Add MP3s (or drop them on the game), drag a row to reorder, × removes one, click a song to play it. They play in order and start over at the end; ⏮ ⏭ and Q / E skip songs, a preset (or the window's FM radio button) brings the FM back. ⏏ just stops the music (silence); your list stays. The list is saved in the browser (IndexedDB), so it's still there after a reload |
| T | Open / close the trunk (parked; driving off slams it shut). Doubles the trunk's power |
| Enter | Go into a shop (stop on its glowing pad) |
| H | Horn |
| M | Full map (hover for coordinates, click to copy them; M or Esc closes) |
| C | Camera (chase / far / bumper) |
| F | *(with `?debug`)* Free camera: WASD move, click + mouse (or arrows) look, E / Q up and down, Shift fast, F to go back |
| B | *(with `?debug`)* Copy a debug report to the clipboard (repro links, car/camera state, render stats, recent errors). Paste it in chat |
| R (hold 3 s) | Back to Ocean Drive. A tap does nothing; if you've been stuck for a few seconds the HUD suggests it |
| Esc | Pause |

## The map

The city is designed terrain-first, like a real coastal town (think Mar del Plata):

- **The bay**: a curved beach with **La Rambla** following the coast, hotels facing the sea.
- **Centro**: the coastal plain behind the beach, rising gently inland. A street grid with a hierarchy: avenues with planted medians, regular streets with parking, narrow pasajes, and the **Diagonal del Sol** cutting from **Plaza de la Fuente** toward the hills. **Pasaje Neón** (the covered casino strip) is downtown.
- **El Puerto** (north): flat docks, cranes, a container ship, warehouses. **Barrio Color** sits next to it: cobblestone lanes and corrugated-metal houses.
- **Las Lomas** (east): two hills with winding roads, houses with gardens, and **El Mirador** at the top.
- **Punta del Faro** (south-west): a headland with cliffs and a lighthouse, reached by a coastal road.

All of it lives in `world/plan.js` (coastline, terrain, districts, streets). The heightfield grades every street into the terrain, and the same height function is used for rendering and physics.

## Crowds

Around the city, 30 small groups of people hang out (plus the FM Bolinha crew, see [The endgame](#the-endgame)), and every group needs a minimum amount of power. Crowds around you have a small floating marker (name + the watts they need, later the cortes count or ✓). Stop next to a group (within 10 m, under ~5 km/h) and it moves into the **crowd card** at the top center: a status pill, their name and money, what reaches them from where you are, the progress bar, what they say (the subtitles live in the card) and a yellow hint; a ▼ over their heads shows who it is. They hear you from 16 m and turn to look, but driving by doesn't count: stop within 10 m with music loud enough and they start dancing. Keep it up for 6 seconds (the green bar) and they cheer, talk and pay. Then they dare you to *tirar cortes*: the card turns gold ("tirá cortes! · 0/5", with "stop + hold Space + tap W" as the hint) and they pump their fists at you. Bang 5 cortes within 16 m of them and they tip 30% of the reward on the spot (45% with the straight pipe from Chapa y Bajo). You can cut the music for it, and the dare stays open until their 4-minute cooldown runs out. Any crowd in earshot jumps on every bang. The very first payout also says so in a toast. Drive off or cut the music mid-dance and they complain and the hype drains (creeping forward a bit just drains it). If you're too quiet, play static or cut the music, they tell you off (subtitles plus mumbled gibberish). While you're stopped next to them but too quiet, the yellow hint says what's missing: `turn the knob up`, `open the trunk (T)`, `park closer` (any mix of those), or `too loud for your gear · upgrade first` when even everything maxed right next to them isn't enough.

The first time a group dances for you they pay the full reward and become fans (remembered in your save). Fans tip 25% of it when you come back, at most every 4 minutes: a fallback if you're short on cash, not a farm.

- **Loudness is shown in watts**, which grow linearly and get absurd fast. Under the hood it's still dB (+3 dB = 2× the watts, +10 dB = 10×), and the HUD shows the dB in small print. All of this lives in `game/loud.js`.
- **Only the knob and the trunk count.** Knob all the way = everything the build has; an open trunk doubles the trunk's share. EQ and LOUD only change how it sounds (MEGA BASS is still the right answer). The stock CD-2000 puts out about 71 W at vol 30 (clean) and 200 W at vol 40 (clipping hard). The faceplate says "5000W PMPO", of course.
- **Distance:** within 7 m a crowd gets all of it. Twice as far, they get a quarter. The card shows what the group needs and what reaches them from where you are ("you: 18 W").
- **Who wants what.** Nothing is random: every group always needs the same amount, set by the **difficulty** you pick when you start (and can change in the pause menu). The first three kinds want stock-stereo levels; every other kind belongs to a milestone (see the ladder below) and sits between what the previous upgrade and that upgrade can do maxed out. The difficulty picks where in that band:
  - **Easy**: well under the top. A decent volume does it, no trunk tricks needed, and some groups of each kind already dance one upgrade early.
  - **Normal**: spread through the band. The pickiest group of each kind wants the knob maxed (and the trunk open, once you have one).
  - **Hard**: right under the top. Everything maxed, trunk open, parked within 7 m.

  Rewards don't change with the difficulty (they come from the Normal need, growing with watts^0.6), so the money is the same on every setting.

  | Group | How many | Where | Easy | Normal | Hard | Pays |
  |---|---|---|---|---|---|---|
  | Surfers | 3 | the beach | 3–9.3 W | 6.5–16 W | 12–19 W | $35–60 |
  | Tourists | 3 | La Rambla, El Faro | 8.1–23 W | 17–40 W | 31–48 W | $65–100 |
  | Abuelas | 3 | Rambla benches, Barrio Color | 19–59 W | 42–100 W | 77–110 W | $110–180 |
  | Kiosk crew | 4 | Centro corners, Pasaje Neón | 120–350 W | 250–580 W | 450–670 W | $310–520 |
  | Cumbia kids | 4 | Barrio Color | 0.44–1.2 kW | 0.9–2 kW | 1.6–2.4 kW | $680–1,100 |
  | Bailanta crew | 4 | Plaza de la Fuente, Pasaje Neón, Calle Casino | 1.7–3.8 kW | 3–5.6 kW | 4.6–6.3 kW | $1,400–2,000 |
  | Car meet | 3 | El Mirador, Av. del Sur | 4.6–9.8 kW | 7.8–14 kW | 11–16 kW | $2,500–3,500 |
  | Port workers | 3 | El Puerto | 11–27 kW | 20–44 kW | 35–50 kW | $4,300–7,000 |
  | Murga Los Sordos | 3 | La Rambla, the Diagonal's far end, Punta del Faro | 41–70 kW | 60–92 kW | 81–99 kW | $8,400–11,000 |

  The stock stereo maxed out can only please the first three.
- Code: `world/people.js` (spots, rules, instanced bodies and dances) and `ui/dialogue.js` (subtitles, the crowd markers and card, the "+$" popups). Lines live in `LINES` in `people.js`.

## Progression: shops, parts, the trunk

You start with $0 and the stock CD-2000 (200 W maxed out). The hint under your cash always says what to buy next and where.

**Four shops**, each a storefront with a glowing pad out front (stop on it, press Enter). They're colored dots on the minimap:

| Shop | Where | Sells |
|---|---|---|
| **Woofer King** (blue) | Av. Independencia, by the plaza | head units, door speakers, 6×9s, bass tube, subs, amps |
| **Chapa y Bajo** (pink) | Calle Marea, Barrio Color | the trunk build (the 8×5 grid; one size, the big one) and the Escape Directo straight pipe (optional, $1,200: cortes tips +50%, louder bangs, bigger flames, a fat chrome tip) |
| **Baterías El Rayo** (yellow) | Av. del Puerto | batteries, capacitor, high-output alternator |
| **Sonido Pirata** (green) | Calle Grúa, behind the containers | the absurd stuff: roof PA horns, a diesel generator, 40 kW amps, 21" subs, the DSP-666 head unit |

**The ladder.** Each milestone opens up the next crowd tier:

| # | Buy | Cost | Power (max) | Unlocks |
|---|---|---|---|---|
| – | stock CD-2000 | – | 200 W | surfers, tourists, abuelas |
| 1 | door speakers + 6×9 rear deck | $600 | 700 W | kiosk crew |
| 2 | MP3-9000 head unit + bass tube | $1,450 | 2.5 kW | cumbia kids |
| 3 | full hatch build (8×5) + 12" sub + 2 kW amp + 100Ah battery | $3,800 | 6.5 kW* | bailanta crew |
| 4 | 15" + 5 kW amp + AGM | $4,000 | 16.5 kW* | car meet |
| 5 | 18" + 20 kW amp + lithium | $6,500 | ~53 kW* | port workers |
| 6 | roof PA horns + generator (pirate) | $13,000 | ~100 kW* | Murga Los Sordos |
| 7 | DSP-666 + two 21" subs + two 40 kW amps (pirate; sell the old trunk parts) | ~$19,300 net | ~213 kW* | the loudest car in the city → [the endgame](#the-endgame) |

\* with the trunk open. A small economy sim (players go for the best-paying groups they can reach, in a semi-random order, and buy as soon as they can afford the next milestone) shows each milestone needs about 1.5–4 new groups and never a revisit. The whole ladder costs about $48.6k; the city pays about $67k the first time around, plus about $20k in cortes tips (about $30k with the straight pipe), so when your car is maxed there are still about 9–14 crowds left for the endgame mission on Normal. The straight pipe isn't on the ladder: it pays for itself after a few crowds.

**Cabin parts** (head unit, door speakers, rear deck, bass tube, roof horns) just add watts. Buying a better one trades the old one in for half.

**The trunk** is a grid (Diablo-style). Subs, amps and batteries each take a shape (12" = 2×2, 15" = 3×3, 18"/21" = 4×4, amps are bars, batteries 1×2 or 2×2) and can be rotated. The trunk only puts out the *weakest* of three numbers: what the **subs** can take, what the **amps** can push, and what the **electrics** can feed (1 kW stock alternator + batteries, the HO alternator, or the generator). The editor color-codes it: every part wears a chip saying which number it adds to (blue SUB, the color of Woofer King where you buy them; amber AMP; violet PWR), the three meters below the grid use the same colors, and the one holding you back is outlined pink. Space is tight, so moving up means selling old parts back for half: drag a part out of the trunk into the bag (it lights up as you drag), then sell it from there. Drag a bag item in from anywhere on its row; nothing places itself. Buying a sub, amp or battery takes you to the trunk tab with the new part at the top of the bag (tagged NEW): fitting it in is up to you. An empty bag is just a drop zone. Rearrange it in any shop ("Your trunk" tab) or from the pause menu.

In a shop, the shelf is grouped (upgrades, then subwoofers, amplifiers, batteries & caps), the part the NEXT line recommends has a yellow ring, and the HUD's clock, cash and NEXT line stay visible above the shop window and update as you buy.

**Open the trunk** (T, parked) and the trunk's output doubles. The hatch lifts and you see your actual wall of subs, drawn from the grid layout.

**It never gets cleaner.** Every tier drives the clipper harder and adds its own dirt: speakers and cheap subs rattle the panels (a buzz that follows the bass), subs add a 42 Hz boom, the roof horns add a honky mid peak, the generator chugs under everything. The car bounces more on kicks, the head unit faceplate changes (blue CD-2000 → red MP3-9000 → green DSP-666), past ~13 kW the street lights around you sag on every kick, and if your amps want more than your electrics can give, the underglow browns out.

Code: `game/parts.js` (catalog, the power math, the grid, buying/selling, what to buy next), `world/shops.js` (the storefronts and pads), `ui/shop.js` (the shop screen), `ui/trunk.js` (the grid editor + the sub-wall drawing), the trunk/roof visuals in `engine/cars.js`.

## The endgame

1. **The loudest car in the city.** Once nothing you can buy makes the car any louder (milestone 7, ~213 kW with the trunk open), the FM Bolinha DJ comes on the radio. Your mission: **make the whole city dance**. The line under your cash counts the crowds you've won over (x/30), and the ones still missing blink on the minimap (pinned to its edge when they're off the map).
2. **The FM Bolinha crew** hangs out at the antenna on Barrio Alto. They don't pay, and until both conditions are met they only tell you what's missing. Once every crowd has danced for you, the antenna blinks on the map.
3. **MAX IT.** Park next to them with the knob all the way up and the trunk open. A big green bar ("THE WHOLE CITY IS LISTENING") fills over 14 seconds (crowds take 6), and the whole city starts dancing wherever they are. Drop the volume or close the trunk and it drains.
4. **The earth dances** (~25 s). The camera flies back and up, faster and faster. Waves roll out through the ground from your car, every building sways, then crumbles into a pile when the shock reaches it (the ones near you first, the port last). You get dust, crashes, lights flickering out and a deep rumble. Then it fades to white.
5. **The end screen**: power, crowds, cash earned, time on the street, difficulty. "Keep cruising" puts the city back up and drops you where you were. Turn it down and max it again for an encore.

The collapse runs in the vertex shader. Buildings are merged into their own chunks with an `aBld` attribute (lowest point, center, seed) and a `USE_BLD` material variant (`engine/merge.js`, `PS1.variant`). `quake()` in `engine/ps1.js` uses the shared `uQuake` uniform (time, intensity, epicenter) to time each building's collapse from its distance to the epicenter. `game/finale.js` mirrors the same timing on the CPU for the dust and crash sounds, and flies the camera.

## Chapter 2: Santa Llanta

After the earthquake you sell the whole sound system for gas money and drive to the other coast. The arc 1 ending screen has a **Chapter 2** button (and once you've been there, the pause menu switches chapters). Santa Llanta is a sunny SoCal-style beach town where people love one thing: cars that **dance**. Chapter 2 keeps its own progress (`profile.arc2`); chapter 1's save is left alone.

**The city** (`world/plan2.js`, `world/city2.js`, `world/buildings2.js`): a wide beach with Paseo del Pacífico behind it, El Muelle (the pier, with a Ferris wheel on its platform), Bulevar Bajito (the dead-straight cruising strip with super-tall palms), the Río Seco (a dry concrete flood channel you can drive down into), El Cerro with the giant SANTA LLANTA letters and a summit roundabout around La Llanta de Oro (a giant golden wire wheel, lowriders parked all around), stucco-house neighborhoods, a small Centro, the oil field with rocking pumpjacks, the industrial zone and the car-show lot (rows of lowriders on display). No dead ends: every street joins another at both ends; only the summit and the pier stop, and they're destinations.

**Your car** (`game/hydro.js`, `game/hydraulics.js`). You start with $300, just enough for a 2-pump kit:

| Shop | Where | Sells |
|---|---|---|
| **Hidráulica El Brinco** (red) | Bulevar Bajito, next to where you start | the kits: 2-pump (▲▼, $250), 4-pump (+◀▶, $900), hopper (+● hop, $2,800) |
| **Pilas El Toque** (yellow) | Av. Central, Centro | battery racks: 4 / 6 / 8 / 12 batteries (FLOW ×1.5 / ×2.25 / ×3.5 / ×6) |
| **Cromo y Candy** (violet) | Av. Paloma, by the park | gold wire wheels, candy paint, chrome undercarriage (FLOW ×1.25 / ×1.25 / ×1.4, and you see them on the car) |
| **Talleres Órbita** (green) | the oil field | the Pistón Cohete ($15,000, FLOW ×1.5): opens the finale |

The kit says which **moves** you have; batteries and style multiply your score (**FLOW**) and make the car jump higher. **X** while stopped opens the **switch box**: arrows / WASD kick the corners (tap to bounce, hold for a pose: nose up, three-wheel), Space hops with the hopper kit. The body is posed from the four corners while the wheels stay on the road.

**Shows** (`game/rhythm.js`). Stop next to a crowd and press **X**: Pump It Up style lanes on the right of the screen (◀ ▼ ● ▲ ▶, the hop in the middle, only the ones the crowd's chart uses) bring arrows up from the bottom to the targets at the top, on the beat of whatever's playing (the radio's own sequencer clock, or your MP3's detected tempo and beat phase). Hit the matching switch as each one arrives: PERFECT ±75 ms = 100, GOOD ±150 ms = 50, tapping with nothing to hit costs nothing (like Pump It Up); the score is points × FLOW. Beat the crowd's score and they pay (and become fans: 25% when you come back after 4 minutes); fall short and they boo, try again anytime. Esc stops a show; changing the station mid-show calls it off. Each crowd has a fixed chart (learnable) using its tier's moves. Their card says the moves and score they want, **your best possible score** with your gear, and what's missing (a kit, more FLOW, music). The camera swings to a 3/4 view while the switches are in your hands.

**The crowds** (25, `world/spots2.js`): every group stands on a sidewalk right by a street, so you find them by cruising the city, and the curb next to them stays clear so you can pull up (no palm, lamp or parked car there). Each kind hangs out where it belongs, with props that tell you who it is from down the street (`world/dress2.js`): Abuelitos del parque (▲▼) around a domino table in El Barrio, Las Palmas and by the park; Paleteros (▲▼) with their ice-cream carts at the Ferris wheel, on the beach and in the park; Surfistas (+◀▶) on the sand along the Paseo, boards stuck in it; Skaters del río down in the Río Seco right by the bridges, with a kicker and a rail (the one place off the street: drive down the bank); Quinceañera yard parties (a tent, balloons, the cake); Mariachis (+●) at the taco stands on Bulevar Bajito and Av. del Sol and at the Centro's kiosco; Car club Los Bajitos with their lowriders, at the car-show lot, on their boulevard and on Av. de las Fábricas; Club Llanta de Oro at three lookouts up the road to El Cerro (flat pull-outs with the town behind them); and the judges of **La Gran Exhibición** at the top, on La Llanta de Oro's island, past an arch and up a red carpet. Each tier wants 50–85% of a perfect show with the gear of its milestone (Normal; Easy is lower, Hard close to perfect), so the right upgrade opens the next tier and good players can skip ahead. The city pays ~$51k for a ~$35.8k ladder.

**The ending** (`game/finale2.js`): with every part (incl. the Pistón Cohete) and the whole town won over, the line under your cash sends you to La Gran Exhibición. Beat the judges' 16-bar show and the hop doesn't come down: the car rockets past the palms and the clouds, the sky goes black, the stars come out, the coast curves into a planet, and the little car floats up there, still dancing. Then the end screen; Keep cruising brings it back down to the red carpet.

## How it's built

```
src/
  main.js              state machine: title → onboarding → garage → drive (+ pause)
  engine/ps1.js        the look: vertex-lit, snapped, affine-warped materials; low-res render, bloom, dither
  engine/assets.js     procedural textures + low-poly props (palms, lamps, hotels, signs, traffic cars)
  engine/cars.js       lofted hatchback bodies, the five mock models, decals, car "slots"
  engine/merge.js      bakes static meshes into one mesh per material (fewer draw calls)
  world/city.js        street grid, Ocean Drive, buildings, lamps, collisions
  world/landmarks.js   Plaza de la Fuente, Pasaje Neón, El Mirador, El Faro, the port
  world/props.js       personality: Barrio Color houses, blade signs, billboards, jacarandás, traffic lights, parked cars, choripán stands, string lights, searchlights
  world/plan.js        the master plan: coastline, terrain shape, districts, street network, landmarks
  world/terrain.js     heightfield: base terrain + streets graded in (capped grades, matching junctions); heightAt()
  world/ground.js      terrain mesh (pavement / grass / sand / rock)
  world/roads.js       street ribbons, junctions + crosswalks, avenue medians, lamps, guardrails
  world/buildings.js   lots along the streets, styled by district (towers, hotels, conventillos, warehouses, houses)
  world/sky.js         dusk sky, sun, clouds, far skyline, sea
  world/garage.js      the car-picker set outside the audio shop
  world/people.js      the crowds: where they stand, how loud they want it, dancing, paying
  world/spots2.js      chapter 2: where each crowd stands (by its street, with the curb clear) and where you stop for them
  world/dress2.js      chapter 2: the props around the crowds (domino tables, carts, party tents, taco stands, the kiosco, lowriders, the finale's arch)
  world/shops.js       the four shops: storefronts, forecourts, the glowing pads
  game/parts.js        everything you can buy, the power math (subs / amps / electrics), the trunk grid
  game/loud.js         watts ↔ dB, distance falloff, number + money formatting
  game/finale.js       the endgame: the FM crew's MAX IT bar, the earthquake camera, dust, lights out, the fade
  game/                input, vehicle physics, chase camera, traffic
  audio/audio.js       sfx (tire squeal, crashes, horn, the finale rumble) and the car stereo chain
  audio/engine.js      the engine: a procedural four-cylinder (firing pulses, rasp, exhaust resonances, turbo whistle, blow-off, overrun pops)
  audio/radio.js       synth radio (two stations) feeding the stereo
  audio/player.js      the custom radio: your songs (saved in IndexedDB), loudness match, tempo + beat phase, playing them in order
  ui/radio.js          the custom radio window (SRC)
  ui/                  HUD (minimap, speed, power meter, next-upgrade hint), the head unit, subtitles + crowd markers and card, the shop screen, the trunk editor, menu screens
```

All textures are generated in code at PS1/PS2 sizes; there are no image assets. The look settings (resolution, bloom, color depth…) live in `PS1.S` in `engine/ps1.js`.

### The car stereo

Music doesn't go straight to your speakers. It runs through `AudioSys.stereo` (`EQ → boom → honk → volume + drive → clipper → makeup`, plus a rattle branch) and then through a safety limiter. `setGrime()` (fed by `grime()` in `parts.js`) pushes the drive, the clipper curve, the boom, the honk and the rattle as your build grows. The HUD's power meter shows the build's rating (watts), not the audio level.
