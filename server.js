// Shrapnel – multiplayer ninja-rope artillery game server.
// Clients simulate their own movement (responsive rope swinging); the server is
// authoritative for projectiles, explosions, terrain destruction, damage and score.
//
// The code lives in server/*.js, one file per part of the game. Like the browser client's
// scripts, they share one scope: each is run in order as a plain script (not a module), so a
// top-level `const`, `let` or `function` in one file can be used by the files after it, and by
// any function at run time. server/bots.js is an ordinary module (it gets an api object).
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const FILES = ['setup', 'world', 'names', 'ctf', 'pickups', 'barrels', 'events', 'sentries', 'rollers', 'gems', 'spawn', 'damage', 'weapons', 'gadgets', 'shields', 'melee', 'laser', 'fire', 'projectiles', 'crates', 'modes', 'network', 'loop'];

globalThis.require = require; // the scripts load node modules and public/shared.js with it (paths relative to this file)
for (const name of FILES) {
  const file = path.join(__dirname, 'server', name + '.js');
  vm.runInThisContext(fs.readFileSync(file, 'utf8'), { filename: file });
}
