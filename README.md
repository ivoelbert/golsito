# Golsito

A PS1/PS2-style driving game set in a small neon coastal city at dusk. You drive a cheap tuned hatchback, and the game is (eventually) about building the most ridiculous car sound system possible.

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
| `?stats` | Logs draw calls, triangles and frame time to the console |
| `?auto=1` | Holds the gas (handy for testing) |
| `?at=x,z,heading` | Drops the car at a spot, heading in degrees (0 = north). Try `?state=drive&at=-60,-232,-90` (Barrio Color) or `?state=drive&at=470,-40,90` (El Mirador) |
| `?cam=x,y,z,yaw,pitch` | Starts in the free camera at that pose (degrees). Try `?state=drive&cam=-470,110,30,-90,-18` (the city from the sea) |
| `?vol=40&eq=MEGA BASS&loud=1` | Presets the stereo. Try `?state=drive&at=-271,-17,90&vol=30` (parked next to the surfers) |

In dev, `window.__golsito` exposes `crowds`, `stereo`, `vehicle` and `hud` for the console.

Your profile (name, plate, car, volume) is saved in `localStorage` under `golsito.profile.v1`. Clear it to see the onboarding again.

## Controls

| Key | Action |
|---|---|
| W / ↑ | Gas |
| S / ↓ | Brake, then reverse |
| A D / ← → | Steer |
| Space | Handbrake (drift) |
| Q / E | Radio preset (previous / next) |
| Mouse | The stereo under the car: drag or scroll the knob for volume (click it to mute), EQ, LOUD, SRC, presets 1–6 |
| H | Horn |
| C | Camera (chase / far / bumper) |
| F | Free camera: WASD move, click + mouse (or arrows) look, E / Q up and down, Shift fast, F to go back |
| B | Copy a debug report to the clipboard (repro links, car/camera state, render stats, recent errors). Paste it in chat |
| R | Back to Ocean Drive |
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

Around the city, 22 small groups of people hang out, and every group has a minimum loudness. Park near them with music loud enough and they dance, cheer, and pay: a reward, then three tips. They pay again after 4 minutes. If you're too quiet, play static or cut the music, they tell you off (subtitles plus mumbled gibberish).

- **Loudness is in game dB**, set by the head unit, the knob, EQ and LOUD (not by your speakers). The stock CD-2000 gives 112.5 dB at vol 30 (clean) and 120 dB maxed out (vol 40 + MEGA BASS + LOUD, clipping hard). It drops 6 dB every time you double the distance from 7 m.
- **Who wants what** (each group rolls its own number in the range):

  | Group | Where | dB | Pays |
  |---|---|---|---|
  | Surfers | the beach | 104–110 | $30–50 |
  | Tourists | La Rambla, El Faro | 108–114 | $45–65 |
  | Abuelas | Rambla benches, Barrio Color | 112–118 | $60–80 |
  | Kiosk crew | Centro corners, Pasaje Neón | 121–126 | $90–110 |
  | Cumbia kids | Barrio Color | 124–132 | $100–130 |
  | Bailanta crew | Plaza de la Fuente | 128–136 | $115–145 |
  | Car meet | El Mirador | 132–140 | $130–160 |
  | Port workers | El Puerto | 136–144 | $145–175 |
  | FM Bolinha crew | the antenna on Barrio Alto | 145–150 | $175–195 |

  The stock stereo maxed out can only please the first three.
- Code: `world/people.js` (spots, rules, instanced bodies and dances) and `ui/dialogue.js` (subtitles, tags over the groups, the "+$" popups). Lines live in `LINES` in `people.js`.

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
  game/                input, vehicle physics, chase camera, traffic
  audio/audio.js       engine synth, sfx, and the car stereo chain (bass shelf → drive → output)
  audio/radio.js       placeholder synth radio (two stations) feeding the stereo
  ui/                  HUD (minimap, speed, SPL meter), the head unit, subtitles + crowd tags, menu screens
```

All textures are generated in code at PS1/PS2 sizes; there are no image assets. The look settings (resolution, bloom, color depth…) live in `PS1.S` in `engine/ps1.js`.

### The car stereo

Music doesn't go straight to your speakers. It runs through `AudioSys.stereo` (`input → bass → drive → output`) and then through a safety limiter. The HUD's SPL meter reads the stereo's output. Upgrades will push the bass shelf, the waveshaper drive and the gain until everything clips.
