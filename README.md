# Shrapnel

Real-time, side-view multiplayer artillery game with a swinging ninja rope, destructible pixel terrain and physics.

## Run

```
npm install
npm start
```

Open http://localhost:3000. Other players on your network join with the `network:` URL that the server prints. Set the `PORT` env var to change the port.

## Controls

| Input | Action |
|---|---|
| Mouse | Aim the weapon and the rope |
| Left click | Fire. Hold to charge bazooka, grenade and cluster bomb. |
| Right click | Shoot the ninja rope, or let go of it |
| A / D | Walk, or swing on the rope |
| W / S | Climb up or down the rope (W jumps when on the ground) |
| Space | Jump, or let go of the rope (you keep your momentum) |
| F / middle mouse | Dig toward the cursor |
| 1–6, Q/E, mouse wheel | Switch weapon |
| B / N | Add / remove a bot |
| H | Toggle the help box |

## Weapons

- **Bazooka**: explodes on contact.
- **Grenade**: bounces and has a 2.6 s fuse.
- **Shotgun**: 6 pellets, fires instantly.
- **Cluster bomb**: on its fuse it bursts into 6 bomblets.
- **Guided missile**: steers toward your mouse cursor for 6 s, and the camera follows it.
- **Laser**: a continuous beam while you hold the button. It drains an energy bar and burns tunnels through terrain.

Health crates parachute in now and then (+40 HP). Falling in the water (or lava) kills you. If someone hit you shortly before, the kill counts for them. You respawn after 1 s.

## Modes and maps

- **Deathmatch**: score by kills.
- **Harvester**: crystals are buried in the terrain. Dig, blast or laser them loose, then touch them to collect. Dying drops half your crystals. The first to 30 wins, and a new map starts.

Each map uses one of five styles, each with its own terrain and look: Sunset Meadows, Crystal Caverns, Red Canyon, Frozen Isles and Ashen Volcano. Set `MAP_STYLE=caverns` (or `meadow`, `canyon`, `arctic`, `volcano`) to always use one style.

## Bots

The first player to join chooses the mode, the bot count (0–8) and bot skill. In game, anyone can press B or N to add or remove a bot. The `BOTS` env var sets the default count. Bots run on the server with the same physics as players. They aim artillery by simulating shots against the real terrain, swing on the rope, and dig for crystals in Harvester.

## Architecture

- `public/shared.js`: constants, weapon stats and deterministic terrain generation and carving. The server and the browser both use it, so every client builds the same terrain from the seed and the list of craters.
- `bots.js`: the bot AI.
- `server.js`: HTTP static server plus a WebSocket server (`ws`). It runs projectiles, explosions, damage, crates, respawns and score at 60 Hz, and sends snapshots at 30 Hz.
- `public/game.js`: the client. Each client simulates its own player locally (walking, rope swinging, rope bending around corners) so movement feels responsive, and sends its state 30 times a second. Other players and projectiles are smoothed between snapshots.
