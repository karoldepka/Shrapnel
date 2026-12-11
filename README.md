# Shrapnel

Real-time, side-view multiplayer artillery game with a swinging ninja rope, destructible vector terrain and physics.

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
| Left Shift / J (hold) | Jetpack: fly up and steer. Burns fuel (gauge next to your HP), refuels fast on the ground and slowly in the air. Works on the rope too |
| X (or F) / middle mouse | Dig toward the cursor. You push forward into the hole as you dig. |
| 1–9, 0, Q/E, mouse wheel | Switch weapon. The weapons sit in a grid with one column per number key: press a number again to go down its column (e.g. 1 → Bazooka, Molotov, Dynamite) |
| B / N | Add / remove a bot |
| H | Toggle the help box |
| V | Fullscreen on or off (also a button in the menu, and a checkbox on the join screen). |
| P | Pause or resume the game for everyone on the server. Everything freezes, including the round timer; the screen says who paused. |
| Esc / K / ` | Open the menu (Display: fullscreen, and **Capture the mouse**: the pointer is locked to the game so it can't leave the window; Esc frees it and opens the menu, a click captures it again): match and map settings, and key bindings. Click a key slot and press a key to rebind it, or pick a preset (WASD, ESDF, arrows). Bindings are saved in the browser. |
| F6 / F7 | Restart the match on the same map / skip to the next map, for everyone (it asks first; also buttons in the menu). Scores go back to zero. |

## Weapons

- **Bazooka**: explodes on contact.
- **Grenade**: bounces and has a 2.6 s fuse.
- **Shotgun**: 6 pellets. Hold the button to keep firing.
- **Cluster bomb**: on its fuse it bursts into 6 bomblets.
- **Guided missile**: steers toward your mouse cursor for 6 s (how sharply it turns is a Weapons setting; default 2× the classic rate), and the camera follows it. Hold the button to fire again as soon as it reloads.
- **Laser**: a continuous beam while you hold the button. It drains an energy bar and burns tunnels through terrain.
- **Flamethrower**: a short-range stream of fire while you hold the button. It drains a fuel tank that refills when you stop. Anyone caught in it catches fire and keeps burning for 2 s. Flames stop on rock and scorch it a little.
- **Machine gun**: fires about 12 rounds a second while you hold the button. Each bullet does 4 damage on a direct hit and chips the rock. A heat bar fills as you fire; if it overheats, the gun locks until it cools down.
- **Sniper rifle**: a near-instant heavy slug (58 damage) with a laser sight. Hits above the shoulders are headshots (x1.6). Other players see your sight line faintly. The camera looks further ahead while it is selected.
- **Rocket pod**: rapid little rockets with a small blast. A salvo of 10 overheats it.
- **Molotov**: a thrown bottle (hold to throw further) that shatters on impact and splashes burning fuel. The puddles fall, stick to the ground and burn for about 5 s, hurting and igniting anyone who stands in them, including you. They fall again if the ground under them is blown away, and go out in water.
- **Napalm**: a heavy canister (hold to throw further, 6 s reload) that bursts into a carpet of sticky burning gel. The gel sprays along whatever it hits (along the ground, up or down a wall, under a ceiling), smears along floors and sticks to walls and ceilings. It burns for about 9 s, hotter than a molotov, and sets you burning for longer.
- **Land mine**: thrown; sticks where it lands, arms after a second (the light turns red) and goes off when an enemy comes close. Up to 4 each; a 5th sets off your oldest.
- **Sticky bomb**: sticks to the first thing it touches, terrain or a player, and blows up after 2.2 s.
- **Railgun**: an instant slug that goes straight through terrain (drilling a thin tunnel) and through every player on the line. Only steel stops it.
- **Airstrike**: bombs rain down onto the cursor's position. Everyone sees a warning marker and hears the whistle first. Long cooldown.
- **Drill missile**: bores through soil and stone for about a second, then explodes (or when it hits someone).
- **Boomerang**: curves out and comes back to you, hitting everyone it passes.
- **Throwing Axe**: a Viking axe thrown end over end (hold to throw further). A direct hit does 44 damage (x1.5 above the shoulders, like a headshot) and knocks the victim back; the axe then drops. It bites into soil and stone where it lands and stays stuck there for a few seconds; steel makes it glance off. Wind pushes it. Viking bots prefer it.
- **Vortex grenade**: bounces, then opens a vortex that pulls in players and crystals for 2 s before imploding.
- **Tesla coil**: lightning to the nearest enemy you're aiming roughly at, chaining on to two more nearby.
- **Teleporter**: jump to the cursor (up to 650 px away, into free space).
- **Dynamite**: a short throw, a 3 s fuse and a huge blast.
- **Mud bomb**: splats a ball of fresh dirt: build walls and bridges, plug tunnels, bury people.
- **Ricochet**: a fast bolt that bounces off walls up to 5 times. It can hit you too.
- **Hopper**: hops along the ground, popping at every bounce, with a bigger bang at the end.
- **Caltrops**: a fan of spikes that settle on the ground and hurt whoever steps on them.
- **Bubble shield**: a bubble around you for 4 s (15 s cooldown). It swallows every shot that reaches it and takes 80% off all other damage. It stays up when you switch to another weapon.
- **Deflector**: hold the button to raise a curved shield on the side you aim at. Shots that hit it fly off the way you are aiming, a bit faster, and count as yours (a deflected guided missile follows your cursor). It also blocks blasts (80% less damage and much less knockback), laser beams, railgun slugs, tesla arcs and flames from that side. You can't fire while holding it, and it drains an energy bar (3.5 s full, recharges in 5 s; every deflection costs a little extra).
- **Centurion Shield**: works exactly like the Deflector (and shares its energy), but you raise a red Roman scutum with a brass boss. Centurion bots prefer it.
- **Berserker**: 10 s of rage. You wear a bear mask, your eyes blink red, you heal 5 HP per second and your damage grows by 5% every second (+50% at the end). When the rage ends you keep that extra damage (your eyes stay red) until your next kill or until you die. Your current bonuses show in a **Bonus stats** box on the left. 25 s cooldown.
- **Hussar Charge**: lower a lance and charge forward for under a second. Everyone the lance or your body runs into takes 60 damage (once per charge) and is thrown aside; a shield turned toward the charge blunts it to 20%. 5 s cooldown.

Around the map:

- **Explosive barrels**: shoot them, blow them up or set them on fire and they explode and spill burning fuel. Barrels near a blast go off too, so they chain.
- **Power-ups** (15 s or so): **Overdrive** doubles your damage, **Haste** makes you run, fly and climb faster, and **Ghost** makes you nearly invisible (no name tag; bots only notice you up close). Everyone sees who picked one up. Picking one up shows what it does, and so does the timer bar under the minimap. Walk close to any pickup or map object (barrel, sentry, jump pad, portal, boulder) and a label says what it does; the weapon panel explains the selected weapon; the help panel (H) and the join screen list all pickups.
- **Wind** changes every round and pushes everything thrown or lobbed. The arrow under the minimap shows it; bots aim with it.
- When a round is won, the last blasts hang in the air in slow motion.

Health crates parachute in now and then (+40 HP). Optional armor pickups (+50 armor, absorbs 60% of damage) and health regeneration are match settings. Falling in the water (or lava) kills you. If someone hit you shortly before, the kill counts for them. You respawn after 1 s, never in the top third of the map (unless there is no floor lower down), as far as possible from every other living player (in Capture the flag, from the enemy team, on your own side), and away from mines and fire.

## Character

On the join screen (under "Character") and in the Esc menu you build your character from a pool of points. Each stat scales with its points: 10 is the normal value, 0 takes it away, 30 is three times as much. There is no upper limit other than the points you have.

The Outfit picker on the join screen only changes your look: Ninja, Winged Hussar (feathered wings, spiked helmet, moustache), Centurion (red cloak, crested brass helmet) or Viking (horned helmet, braided beard, round shield on the back). Bots pick one at random.

- **Move speed**: walking, steering in the air and the jetpack's sideways push (0 = can't walk).
- **Jetpack fuel**: seconds of thrust (0 = no jetpack).
- **Rope length** (0 = no ninja rope).
- **Digging speed** (0 = can't dig).
- **Health capacity**: max health, normally 100.
- **Starting health**: the health you spawn with, as a share of the capacity. Above 10 you start over the max (shown as a purple strip on the health bar). Regen and crates don't top that up.
- **Health regen**: 0.2 HP/s per point, starting 4 s after you were last hurt (on top of the match's regen setting).

Weapons cost points too (1 to 4 each, shown next to them): you only carry the ones you tick (the group buttons take or drop a whole family, e.g. all shields). The pool is what the default costs: every stat at 10 and every weapon the match allows. So the default is the normal, balanced game, and dropping weapons frees points for stats (e.g. no rail gun and no rope for a huge jetpack). Weapons switched off in the match cost nothing. Your build is saved in the browser; a change made in game takes effect when you next respawn. If the match settings change and your build no longer fits, the server scales your stats down to fit. Bots spend their points in different ways: balanced, tank (lots of health), runner (speed, jetpack, rope), jetpacker (no rope, a huge jetpack), mole (fast digging), bomber (no guns) and gunner (no fire weapons), each with a little randomness.

The match setting **Characters** can give everyone the same character instead, bots included: the balanced default, or "Everyone gets my character" (the build of the player who applies the settings).

## Modes and maps

- **Deathmatch**: score by kills.
- **Harvester**: crystals are buried in the terrain, lie loose on the ground, or fall from the sky (onto the roof, if the map has one). Dig, blast or laser them loose, then touch them to collect. With the Crystal magnet range setting (off by default) loose crystals near you fly into your hands, big ones from further away. A crystal buried just under the surface pops out when you stand next to it. Dying spills some of your crystals (a share like 50%, or a fixed number like 5): they scatter widely, twinkle gold and do not fly to anyone, so you have to go and touch each one; expect a fight over them. The first to reach the crystal target wins, and a new map starts. Big crystals (worth 3) have their own shape, a wide hexagonal cut with a flat top, so you can tell them from the small rhombus ones without relying on colour; on the minimap they are a plus sign. Everyone's crystal count shows above their head. Optionally, crystals give you a damage shield.
- **Capture the flag**: two teams, Red and Blue, each with a flag at its base on its side of the map. Grab the enemy flag and touch your own flag at home with it to score. A dropped flag goes home when a teammate touches it, or by itself after 25 s. Friendly fire is off by default. The map is mirrored left to right, so both bases get the same ground, platforms, pads and portals.
- **Team Harvester**: Harvester in two teams. A team's score is the crystals its players carry; the first team to the crystal target wins.
- **King of the Hill**: a glowing ring marks the hill. It can be anywhere from the low ground up to hilltops, ledges, islands and the roof. Stand in it alone to earn time on the hill (two or more players in it: contested, nobody earns time). The first player to the Time on the hill setting (default 90 s) wins. The hill moves elsewhere every 45 s by default (Hill moves every, 0 = never). The ring takes the holder's colour, red when contested; an arrow at the screen edge points at it when it's off screen.
- **Domination**: two teams fight over three control points, A (on Red's side), B (the middle) and C (on Blue's side). Stand in a point with only your team around to turn it: an enemy point first goes neutral, then yours. One player takes a neutral point in 4 s; more teammates take it faster. Each point your team holds scores 1 point a second; the first team to the Points to win setting (default 300) wins. Point letters show on the minimap and at the screen edge in the owner's colour.

In all team modes (Capture the flag, Team Harvester, Domination) the map is mirrored and Friendly fire is off by default.

Map styles: Sunset Meadows, Crystal Caverns, Red Canyon, Frozen Isles, Ashen Volcano, Overgrown Jungle, Desert Dunes and Sky Islands. Set `MAP_STYLE=caverns` (etc.) to always use one style when the settings say Random. For testing, `EVENT_EVERY=5` starts a random event 5 s after the last one ends, and `EVENT_ONLY=meteor` (or `lowgrav`, `dark`, `frenzy`, `rush`) always picks that one.

Terrain comes in four materials: soil, stone (explosions only take half a bite out of it), rock boulders (almost indestructible: a blast only chips them) and steel (indestructible). Boulders sit half-buried on the surface, sometimes in little piles, and a few are buried underground. Bricks (stone) and steel form buildings: bunkers with a door, a firing slit and a steel roof, watchtowers with a cabin on steel legs, brick pillboxes, gated walls, floating steel decks with a brick hut for cover, and brick stairs, plus loose steel walls, ramps and girders. Maps can also have moving steel platforms: lifts, sliders, swings hanging on ropes, and moving bunkers (a steel cabin with a roof and low doors on both sides that gives cover while it carries you). You ride them and can hook your rope to them. A rope hooked to or bent around a platform's corner moves with the platform and keeps its total length, so a moving platform can drag you along or reel you in. They clank and turn back when they hit the terrain.

Jump pads (green-glowing steel plates on flat ground) throw you high into the air (and make your rope let go). Portal pairs (swirling rings, each pair in its own colour) send you out of the other ring of the pair with your speed; your rope lets go. Projectiles go through portals too. Sentry turrets sit on the ground: they belong to nobody, track the nearest player in sight (a red line and a double beep mean you are locked on) and fire short bursts. Shoot or blast one to destroy it; another appears elsewhere later. Rolling boulders are loose round rocks that start high up and roll down slopes. Blasts throw them around, and walking into one shoves it along. One that hits you fast flattens you (a boulder you blasted counts as your kill for a few seconds). In Deathmatch, Harvester and King of the Hill the player in the lead (alone) wears a crown. Some crystals spawn on moving platforms and ride along. Maps can also have a destructible roof: its top rolls in big swells and bumps with crags poking up, stalactites hang from it, and it opens up in a few gaps you can fly through (sky crystals fall on through them). Land that reaches the top of the map ends in a ragged skyline rather than a straight edge. Maps can also have and no water (a steel floor instead). If the ground your rope is hooked to gets blown away, the rope lets go.

Random events (the Random events setting: off, sometimes, often; each event can be switched off on its own with a checkbox) start every minute or so and last 14–22 s; a bar under the timer says what is going on and how long it lasts:
- **Meteor shower**: burning rocks fall all over the map. Take cover.
- **Low gravity**: everything falls at less than half speed: you, your jumps and every shot.
- **Blackout**: the lights go out. You see around yourself and where your torch points (your aim); other players show as faint glows, and shots, fire and explosions light things up. The minimap stops showing players. Bots only notice what's close.
- **Frenzy**: all damage ×1.5 and every weapon reloads twice as fast.
- **Crystal rush** (Harvester): crystals pour from the sky.

Crystals that fall from the sky (with the Crystals from the sky setting, or in a crystal rush) drift down slowly on little parachutes and sway in the wind. Grab one in mid-air, with the jetpack or the rope, before anyone else gets it; a blast nearby tears off the chute and it drops.

When someone gets close to winning (about 80% of the target, and again at 2 to go), or 30 s are left on the clock, everyone gets a warning.

Besides multi-kills and sprees, kills can earn **First blood** (the first kill of the round), **Revenge** (killing whoever killed you last) and **Kingslayer** (killing the crowned leader); everyone sees these in the feed.

When you take the lead, get tied for it or lose it (your team, in the team modes), a short sound plays and it says so on screen.

**Settings**: the first player picks the match and map settings on the join screen (under "Match & map settings"). Anyone can change them in game from the Esc menu; changing the mode or a map setting starts a new round on a new map. Numeric settings have presets plus a "Custom…" entry for any value. Settings include:
- Match: mode, time limit, crystals or captures to win, crystals lost on death, crystals on the map, respawn speed, crystals from the sky, crystal magnet range, crystal shield, friendly fire, health regen, random events, power-ups, sentry turrets, rolling boulders, explosive barrels, armor pickups, name filter. Weapons: wind, missile turn rate, and which weapons are allowed (a checkbox per weapon, plus a button per group, Explosives, Guns, Energy, Fire, Shields and Utility, that switches the whole group on or off; the Teleporter is off by default). A switched-off weapon is greyed out and crossed out in the weapon bar, weapon keys skip it, the server refuses it and bots don't use it.
- Map: style, size (width 1200–6000 px and height 800–2400 px, normally 2600 × 1300; the water and everything else scale with it), land cover (% of the map that is land), land thickness, brick & steel buildings, boulders, water, roof, moving platforms, jump pads, portal pairs.

If you lose the connection, the game reconnects by itself and you keep your score (for 2 minutes). When the last player leaves, the server waits 45 s before it removes the bots and starts a new map, so a quick reload does not end the round.

**Tuning**: the last settings section lists every number in the game (about 250): player movement and physics (gravity, walk and jump speed, air steering, drag, how much you bounce off the ground, jetpack thrust and fuel, rope length and climb speed, max health, respawn delay, jump pad launch...), bot sight (range, and the screen-sized box they see in: by default a bot only notices you when you could see it on your screen too, about 1060 × 600 px around it), and every weapon stat (damage, blast radius, reload, speed, fuse, spread, pellets, how strongly gravity pulls its shots, how bouncy they are, and how many times shots that normally blow up on contact bounce off the terrain first, e.g. a bouncing shotgun). Empty fields use the default (shown greyed); changed ones are highlighted, a search box finds them, and "Reset tuning" clears them all. The server and every player's game use the same numbers. Tuning is saved with the other settings, and goes into exported settings files.

**Searching settings**: the search box at the top of the settings filters everything at once: setting names, their choices, the items of the weapon and event lists, and the tuning numbers. Every word must match, so "shotgun bounce" shows just the shotgun's bounce numbers. Esc clears it (in the in-game menu, Esc in a text field leaves the field, and the next Esc closes the menu).

"Export" saves the settings, bot setup and key bindings as a JSON file (and copies it to the clipboard); "Import" loads one. When the time runs out, the player with the most crystals (Harvester), time on the hill (King of the Hill) or kills (Deathmatch), or the team with the higher score, wins.

## Bots

The first player to join chooses the mode, the bot count (0–50) and bot skill. In game, anyone can press B or N to add or remove a bot. The `BOTS` env var sets the default count. Bots run on the server with the same physics as players. They pick a weapon for the situation: shotgun, tesla or machine gun up close, laser, railgun or guided missile at long range with a clear line of sight, the railgun or drill missile straight through the ground, bouncing grenades or cluster bombs when the target is behind cover, and now and then a molotov or an airstrike. They like to go up: with nothing to do they head for hills, ledges and islands (or the top of the roof, tunnelling up through the ceiling to get there; any goal above them with rock overhead gets a shaft dug up toward it), in a fight they pick the higher footing to strafe on, climbing for a crystal costs them less than dropping down to one, and they meet crystals floating down on parachutes on the way, flying up with the jetpack. They pop a bubble shield when hurt in a fight and raise the deflector at shots coming straight at them. When stuck they teleport toward their goal (if the Teleporter is switched on). They aim artillery by simulating shots against the real terrain, swing on the rope, and dig for crystals in Harvester. In Capture the flag they attack, defend, escort and return flags; in King of the Hill and Domination they head for the hill or for points their team doesn't hold. Many bots need CPU: the server logs `[perf]` lines when its 60 Hz tick gets slow.

## Docker

```
docker build -t shrapnel .
docker run -d --name shrapnel --restart unless-stopped -p 3000:3000 shrapnel
```

## Architecture

- `public/shared.js`: constants, weapon stats, physics and the terrain. The terrain is a density field on a 4 px grid, and its surface is the marching-squares contour, so collisions run against smooth line segments. Generation and carving are deterministic. The server and the browser both use it, so every client builds the same terrain from the seed and the list of craters.
- `server.js` + `server/`: HTTP static server plus a WebSocket server (`ws`). It runs projectiles, explosions, damage, crates, respawns and score at 60 Hz, and sends snapshots at 30 Hz. The code is split by part of the game: `setup` (modules, static files), `world` (map, settings, round, game clock, messaging), `names`, `ctf`, `pickups`, `barrels`, `events`, `sentries`, `rollers`, `gems`, `spawn`, `damage`, `weapons`, `gadgets`, `shields`, `laser`, `fire`, `projectiles`, `crates`, `network` (snapshots, bots, WebSocket messages) and `loop` (the tick, and starting the server). `server.js` runs them in that order as plain scripts sharing one scope (with `vm.runInThisContext`), so a top-level name in one file is visible in the others; there are no imports between them.
- `server/bots.js`: the bot AI (a normal module; the server hands it an api object).
- `public/js/`: the client, loaded by `index.html` as plain scripts that share one scope, in order: `themes`, `info` (help texts), `state`, `settings` (match & map settings forms, import/export), `build` (character build editor), `join` (join screen), `audio`, `terrain-render`, `player` (your own physics, rope, firing), `net`, `fx`, `update`, `keys` (key bindings and the menu), `display` (fullscreen, mouse capture), `input`, `draw-world`, `draw-players`, `draw-things`, `render`, `hud` and `main` (the loop). Code that runs while a file loads may only use files loaded before it; functions can call anything. The client draws the terrain as cached vector shapes in 256 px chunks and rebuilds only the chunks a crater touches. Each client simulates its own player locally (walking, rope swinging, rope bending around corners) so movement feels responsive, and sends its state 30 times a second. Other players and projectiles are smoothed between snapshots.
