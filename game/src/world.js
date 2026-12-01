// Deterministic procedural world generator for Cinderfen: biomes, ponds, ember vents, and harvestable nodes.

import { WORLD_HEIGHT, WORLD_WIDTH } from './config.js';

export function createRng(seed) {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateWorld(seed = 42) {
  const rand = createRng(seed);
  const centerX = WORLD_WIDTH / 2;
  const centerY = WORLD_HEIGHT / 2;

  const ponds = [];
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + rand() * 0.4;
    const dist = 360 + rand() * 640;
    ponds.push({
      x: Math.max(200, Math.min(WORLD_WIDTH - 200, centerX + Math.cos(angle) * dist)),
      y: Math.max(200, Math.min(WORLD_HEIGHT - 200, centerY + Math.sin(angle) * dist)),
      rx: 75 + rand() * 75,
      ry: 55 + rand() * 55,
      rot: rand() * Math.PI,
    });
  }

  const emberVents = [];
  for (let i = 0; i < 14; i++) {
    const x = 180 + rand() * (WORLD_WIDTH - 360);
    const y = 180 + rand() * (WORLD_HEIGHT - 360);
    if (Math.hypot(x - centerX, y - centerY) < 150) continue;
    emberVents.push({ x, y, r: 22 + rand() * 20, phase: rand() * Math.PI * 2 });
  }

  const groundPatches = [];
  for (let i = 0; i < 95; i++) {
    groundPatches.push({
      x: rand() * WORLD_WIDTH,
      y: rand() * WORLD_HEIGHT,
      r: 45 + rand() * 110,
      tone: rand() < 0.45 ? 'moss' : rand() < 0.78 ? 'peat' : 'ash',
    });
  }

  const nodes = [];
  let nextId = 1;

  const tryPlaceNode = (kind, x, y, radius, hp, yieldMap) => {
    if (x < 90 || x > WORLD_WIDTH - 90 || y < 90 || y > WORLD_HEIGHT - 90) return false;
    if (Math.hypot(x - centerX, y - centerY) < 95) return false;
    for (const p of ponds) {
      const dx = (x - p.x) / (p.rx + 18);
      const dy = (y - p.y) / (p.ry + 18);
      if (dx * dx + dy * dy < 1) return false;
    }
    for (const n of nodes) {
      if (Math.hypot(x - n.x, y - n.y) < radius + n.radius + 18) return false;
    }
    nodes.push({
      id: nextId++,
      kind,
      x,
      y,
      radius,
      hp,
      maxHp: hp,
      yields: yieldMap,
      hitFlash: 0,
      swayOffset: rand() * Math.PI * 2,
      scale: 0.88 + rand() * 0.28,
    });
    return true;
  };

  // Guaranteed starter cluster near clearing so player can immediately gather wood, flint, berries, and reeds
  const starterRing = [
    { kind: 'tree', dx: -155, dy: -85, r: 24, hp: 36, y: { wood: 3 } },
    { kind: 'tree', dx: 175, dy: -110, r: 24, hp: 36, y: { wood: 3 } },
    { kind: 'flint', dx: -145, dy: 95, r: 20, hp: 32, y: { flint: 3 } },
    { kind: 'berry', dx: 150, dy: 85, r: 17, hp: 18, y: { berry: 3 } },
    { kind: 'ember_rock', dx: 235, dy: 15, r: 20, hp: 40, y: { ember: 2, flint: 1 } },
    { kind: 'reed', dx: -90, dy: -140, r: 16, hp: 16, y: { reed: 3 } },
  ];
  for (const s of starterRing) {
    tryPlaceNode(s.kind, centerX + s.dx, centerY + s.dy, s.r, s.hp, s.y);
  }

  for (let i = 0; i < 155; i++) {
    tryPlaceNode('tree', rand() * WORLD_WIDTH, rand() * WORLD_HEIGHT, 24, 36, { wood: 3 });
  }
  for (let i = 0; i < 65; i++) {
    tryPlaceNode('flint', rand() * WORLD_WIDTH, rand() * WORLD_HEIGHT, 20, 32, { flint: 2 });
  }
  for (let i = 0; i < 55; i++) {
    tryPlaceNode('berry', rand() * WORLD_WIDTH, rand() * WORLD_HEIGHT, 17, 18, { berry: 3 });
  }
  for (let i = 0; i < 42; i++) {
    tryPlaceNode('ember_rock', rand() * WORLD_WIDTH, rand() * WORLD_HEIGHT, 20, 42, { ember: 2, flint: 1 });
  }
  for (let i = 0; i < 55; i++) {
    tryPlaceNode('reed', rand() * WORLD_WIDTH, rand() * WORLD_HEIGHT, 16, 16, { reed: 3 });
  }

  return {
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    spawn: { x: centerX, y: centerY },
    ponds,
    emberVents,
    groundPatches,
    nodes,
    structures: [],
    pickups: [],
    particles: [],
    floatingTexts: [],
    nextEntityId: 1000,
  };
}

export function isPointInPond(world, x, y, pad = 0) {
  for (const p of world.ponds) {
    const dx = (x - p.x) / (p.rx + pad);
    const dy = (y - p.y) / (p.ry + pad);
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}
