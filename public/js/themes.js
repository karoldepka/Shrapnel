// Shrapnel client – Look of each map style: sky, mountains, ground and water colours (generation itself lives in shared.js).
'use strict';

// Look of each map style (generation itself lives in shared.js).
const THEMES = {
  meadow: {
    sky: ['#15163a', '#3d3470', '#c4677a', '#f0a56b'], stars: 0.8, sun: [255, 231, 176], sunGlow: '255,190,120', sunY: 0.62, sunR: 34,
    mount: ['#4a3a6e', '#2f2850'], top: [[120, 200, 70], [70, 150, 50]], under: [75, 60, 38],
    rock: [128, 86, 62], rockVar: [50, 32, 20], speck: [140, 135, 130], speckRate: 0.965,
    liquid: ['rgba(30,70,140,0.85)', 'rgba(52,110,190,0.55)', 'rgba(190,225,255,0.5)'], splash: '#9fd3ff',
  },
  caverns: {
    sky: ['#04060c', '#0a1220', '#101c2e', '#16283c'], stars: 0.25, sun: null,
    mount: ['#121a28', '#0b111b'], top: [[90, 175, 145], [55, 120, 100]], under: [48, 56, 70],
    rock: [66, 74, 94], rockVar: [36, 38, 48], speck: [150, 128, 220], speckRate: 0.978, glowSpeck: true,
    liquid: ['rgba(10,50,70,0.9)', 'rgba(40,140,160,0.5)', 'rgba(150,240,255,0.5)'], splash: '#8ff0ff',
  },
  canyon: {
    sky: ['#2f78c4', '#6aaee6', '#f0d6a4', '#f6b26e'], stars: 0, sun: [255, 249, 225], sunGlow: '255,240,200', sunY: 0.3, sunR: 30,
    mount: ['#c27a52', '#9c5434'], top: [[236, 198, 124], [214, 164, 96]], under: [196, 118, 66],
    rock: [196, 104, 60], rockVar: [46, 34, 22], speck: [236, 214, 176], speckRate: 0.97,
    liquid: ['rgba(30,100,140,0.88)', 'rgba(60,150,190,0.5)', 'rgba(210,240,255,0.55)'], splash: '#bfe8ff',
  },
  arctic: {
    sky: ['#061224', '#0d2a46', '#2a5f7e', '#86bfd4'], stars: 1, sun: [232, 244, 255], sunGlow: '170,220,255', sunY: 0.25, sunR: 22, aurora: true,
    mount: ['#a8c4d8', '#7d9fb8'], top: [[246, 250, 255], [218, 234, 248]], under: [176, 206, 228],
    rock: [112, 152, 190], rockVar: [44, 44, 40], speck: [232, 246, 255], speckRate: 0.96,
    liquid: ['rgba(20,70,120,0.88)', 'rgba(70,140,190,0.5)', 'rgba(230,250,255,0.6)'], splash: '#e6f6ff',
  },
  volcano: {
    sky: ['#140404', '#320906', '#6e1a0a', '#c8441a'], stars: 0.15, sun: [255, 140, 80], sunGlow: '255,90,30', sunY: 0.55, sunR: 46,
    mount: ['#2b1310', '#1b0a08'], top: [[96, 86, 82], [72, 64, 62]], under: [56, 46, 43],
    rock: [58, 46, 44], rockVar: [26, 20, 18], speck: [255, 120, 40], speckRate: 0.972, glowSpeck: true,
    liquid: ['rgba(190,50,8,0.95)', 'rgba(255,120,30,0.7)', 'rgba(255,220,120,0.75)'], splash: '#ffb050', lava: true,
  },
  jungle: {
    sky: ['#0d2a22', '#1f5a3e', '#6fa86a', '#d8e29a'], stars: 0.1, sun: [255, 246, 190], sunGlow: '240,255,170', sunY: 0.2, sunR: 26,
    mount: ['#2c5a3a', '#1a3d27'], top: [[96, 190, 60], [58, 140, 44]], under: [70, 82, 40],
    rock: [92, 70, 44], rockVar: [40, 30, 18], speck: [150, 210, 90], speckRate: 0.968,
    liquid: ['rgba(30,80,60,0.88)', 'rgba(70,140,100,0.5)', 'rgba(200,250,210,0.5)'], splash: '#bff5cf',
  },
  dunes: {
    sky: ['#3a86d6', '#7cc0ee', '#f6e4b4', '#ffd08a'], stars: 0, sun: [255, 252, 232], sunGlow: '255,245,210', sunY: 0.18, sunR: 34,
    mount: ['#e2b878', '#c99856'], top: [[246, 216, 150], [232, 196, 126]], under: [220, 178, 108],
    rock: [210, 160, 96], rockVar: [36, 28, 18], speck: [255, 240, 200], speckRate: 0.975,
    liquid: ['rgba(30,110,150,0.88)', 'rgba(70,170,200,0.5)', 'rgba(220,250,255,0.55)'], splash: '#c8f0ff',
  },
  sky: {
    sky: ['#5aa0e8', '#8cc4f2', '#cfe6fa', '#f4f9ff'], stars: 0, sun: [255, 255, 240], sunGlow: '255,255,230', sunY: 0.15, sunR: 30, clouds: true,
    mount: ['#b8d4ee', '#9cc0e4'], top: [[130, 214, 96], [92, 176, 74]], under: [150, 120, 92],
    rock: [150, 126, 104], rockVar: [40, 34, 26], speck: [240, 236, 220], speckRate: 0.97,
    liquid: ['rgba(60,120,190,0.8)', 'rgba(120,180,230,0.5)', 'rgba(240,250,255,0.6)'], splash: '#e6f4ff',
  },
};
