// Main game loop, input wiring, camera look-ahead, and deterministic screenshot scene setup for Cinderfen.

import { createAudioEngine } from './audio.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH, RECIPES, RESOURCE_TYPES } from './config.js';
import { canPlaceStructure, craftInstantRecipe, getRecipeById, placeStructure, stokeNearestCampfire, updateStructures } from './crafting.js';
import { populateInitialCreatures, spawnCreature, updateCreatures } from './creatures.js';
import { renderHud } from './hud.js';
import { addItem, consumeBestFood, createInventory } from './inventory.js';
import { createPlayer, performActionStrike, triggerDash, updatePlayer } from './player.js';
import { createRenderer, renderWorld } from './renderer.js';
import { createWeatherState, updateWeather } from './weather.js';
import { createRng, generateWorld } from './world.js';

const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const titleOverlay = document.getElementById('title-overlay');
const gameoverOverlay = document.getElementById('gameover-overlay');
const gameoverStats = document.getElementById('gameover-stats');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');

const audio = createAudioEngine();
const renderer = createRenderer();

function spawnParticle(world, x, y, color, speed = 55) {
  const angle = Math.random() * Math.PI * 2;
  const mag = speed * (0.4 + Math.random() * 0.8);
  world.particles.push({
    x,
    y,
    vx: Math.cos(angle) * mag,
    vy: Math.sin(angle) * mag - 18,
    color,
    size: 2 + Math.random() * 3,
    life: 0.45 + Math.random() * 0.3,
    maxLife: 0.75,
  });
}

function spawnFloatingText(world, x, y, text, color = '#fff2d6') {
  world.floatingTexts.push({ x, y, text, color, life: 1.15 });
}

function createGameState(seed = 42) {
  const rand = createRng(seed);
  const world = generateWorld(seed);
  const player = createPlayer(world.spawn.x, world.spawn.y);
  const inventory = createInventory();
  const weather = createWeatherState();
  const creatures = populateInitialCreatures(world, rand);

  return {
    rand,
    world,
    player,
    inventory,
    weather,
    creatures,
    keys: {},
    mouse: { x: CANVAS_WIDTH / 2 + 120, y: CANVAS_HEIGHT / 2 },
    camera: { x: player.x - CANVAS_WIDTH / 2, y: player.y - CANVAS_HEIGHT / 2, shake: 0, shakeX: 0, shakeY: 0 },
    selectedBuild: null,
    craftOpen: false,
    placementPreview: null,
    running: false,
    gameOver: false,
    elapsed: 0,
  };
}

let state = createGameState(42);

function handleNodeHit(node) {
  const { world, player } = state;
  audio.playChop();
  const col = node.kind === 'tree' ? '#9e683b' : node.kind === 'berry' ? '#ff6987' : node.kind === 'ember_rock' ? '#ff9436' : '#aebbc7';
  for (let i = 0; i < 6; i++) spawnParticle(world, node.x, node.y - 6, col, 75);
  if (node.hp <= 0) {
    for (const [itemId, count] of Object.entries(node.yields)) {
      for (let k = 0; k < count; k++) {
        world.pickups.push({
          x: node.x + (state.rand() - 0.5) * 26,
          y: node.y + (state.rand() - 0.5) * 26,
          itemId,
        });
      }
    }
    player.gathered += 1;
    const idx = world.nodes.indexOf(node);
    if (idx !== -1) world.nodes.splice(idx, 1);
  }
}

function handleCreatureKilled(creature) {
  const { world, player } = state;
  player.kills += 1;
  for (let i = 0; i < 10; i++) spawnParticle(world, creature.x, creature.y, '#ff9848', 95);
  for (const [itemId, count] of Object.entries(creature.drops)) {
    for (let k = 0; k < count; k++) {
      world.pickups.push({ x: creature.x + (state.rand() - 0.5) * 24, y: creature.y + (state.rand() - 0.5) * 24, itemId });
    }
  }
  spawnFloatingText(world, creature.x, creature.y - 20, `${creature.name} defeated!`, '#ffd478');
}

function handlePlayerHit(creature) {
  const { player, world, camera } = state;
  if (player.dashTimer > 0) return;
  player.hp = Math.max(0, player.hp - creature.damage);
  if (creature.chillDamage) player.warmth = Math.max(0, player.warmth - creature.chillDamage);
  player.hitFlash = 1;
  camera.shake = 7;
  audio.playHurt();
  spawnFloatingText(world, player.x, player.y - 28, `-${creature.damage}`, '#ff6b6b');
}

function updateEffects(dt) {
  const { world } = state;
  for (let i = world.particles.length - 1; i >= 0; i--) {
    const p = world.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) world.particles.splice(i, 1);
  }
  for (let i = world.floatingTexts.length - 1; i >= 0; i--) {
    const ft = world.floatingTexts[i];
    ft.y -= 28 * dt;
    ft.life -= dt;
    if (ft.life <= 0) world.floatingTexts.splice(i, 1);
  }
  for (const n of world.nodes) {
    if (n.hitFlash > 0) n.hitFlash = Math.max(0, n.hitFlash - dt * 5);
  }
}

function updateCamera(dt) {
  const { player, mouse, camera, world } = state;
  // Look-ahead toward mouse cursor so threats at the screen edge appear early
  const lookX = (mouse.x - CANVAS_WIDTH / 2) * 0.18;
  const lookY = (mouse.y - CANVAS_HEIGHT / 2) * 0.18;
  const targetX = Math.max(0, Math.min(world.width - CANVAS_WIDTH, player.x - CANVAS_WIDTH / 2 + lookX));
  const targetY = Math.max(0, Math.min(world.height - CANVAS_HEIGHT, player.y - CANVAS_HEIGHT / 2 + lookY));
  camera.x += (targetX - camera.x) * Math.min(1, dt * 8);
  camera.y += (targetY - camera.y) * Math.min(1, dt * 8);

  if (camera.shake > 0) {
    camera.shake = Math.max(0, camera.shake - dt * 28);
    camera.shakeX = (Math.random() - 0.5) * camera.shake * 2;
    camera.shakeY = (Math.random() - 0.5) * camera.shake * 2;
  } else {
    camera.shakeX = 0;
    camera.shakeY = 0;
  }
}

function stepGame(dt) {
  if (!state.running || state.gameOver) return;
  state.elapsed += dt;

  const worldMouseX = state.mouse.x + state.camera.x;
  const worldMouseY = state.mouse.y + state.camera.y;
  state.player.aimAngle = Math.atan2(worldMouseY - state.player.y, worldMouseX - state.player.x);
  state.player.facing = Math.cos(state.player.aimAngle) >= 0 ? 1 : -1;

  if (state.selectedBuild) {
    const r = state.selectedBuild === 'shelter' ? 34 : 21;
    state.placementPreview = {
      x: worldMouseX,
      y: worldMouseY,
      radius: r,
      valid: canPlaceStructure(state.world, worldMouseX, worldMouseY, r),
    };
  } else {
    state.placementPreview = null;
  }

  updateWeather(state.weather, dt, state.rand);
  updateStructures(state.world, state.weather, dt);
  updatePlayer(state.player, state.keys, state.world, state.weather, dt, {
    onPickup: (p) => {
      addItem(state.inventory, p.itemId, 1);
      audio.playPickup();
      const spec = RESOURCE_TYPES[p.itemId];
      spawnFloatingText(state.world, state.player.x, state.player.y - 26, `+1 ${spec ? spec.name : p.itemId}`, spec ? spec.accent : '#fff');
    },
  });
  updateCreatures(state.creatures, state.player, state.world, state.weather, dt, state.rand, {
    spawnParticle,
    spawnText: spawnFloatingText,
    onCreatureKilled: handleCreatureKilled,
    onPlayerHit: handlePlayerHit,
  });
  updateEffects(dt);
  updateCamera(dt);

  if (state.player.hp <= 0) {
    state.gameOver = true;
    gameoverStats.textContent = `Survived to Day ${state.weather.day} · Gathered ${state.player.gathered} nodes · Defeated ${state.player.kills} creatures.`;
    gameoverOverlay.classList.remove('hidden');
  }
}

function selectRecipeSlot(key) {
  const recipe = RECIPES.find((r) => r.key === key);
  if (!recipe) return;
  if (recipe.kind === 'structure') {
    state.selectedBuild = state.selectedBuild === recipe.id ? null : recipe.id;
  } else if (craftInstantRecipe(recipe.id, state.player, state.inventory, state.world, spawnFloatingText)) {
    audio.playCraft();
  }
}

// Input handlers
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  state.keys[k] = true;
  if (!state.running || state.gameOver) return;
  if (k === ' ') {
    e.preventDefault();
    triggerDash(state.player, state.keys);
  } else if (k === 'c') {
    state.craftOpen = !state.craftOpen;
  } else if (k === 'e') {
    const ate = consumeBestFood(state.player, state.inventory);
    if (ate) {
      audio.playPickup();
      spawnFloatingText(state.world, state.player.x, state.player.y - 30, ate.text, '#a8f09c');
    }
  } else if (k === 'f') {
    if (stokeNearestCampfire(state.player, state.world, state.inventory, spawnFloatingText)) {
      audio.playCraft();
    }
  } else if (k === 'escape') {
    state.selectedBuild = null;
    state.craftOpen = false;
  } else if (k >= '1' && k <= '7') {
    selectRecipeSlot(k);
  }
});

window.addEventListener('keyup', (e) => {
  state.keys[e.key.toLowerCase()] = false;
});

canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  state.mouse.x = ((e.clientX - rect.left) / rect.width) * CANVAS_WIDTH;
  state.mouse.y = ((e.clientY - rect.top) / rect.height) * CANVAS_HEIGHT;
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  state.selectedBuild = null;
});

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || !state.running || state.gameOver) return;
  const worldX = state.mouse.x + state.camera.x;
  const worldY = state.mouse.y + state.camera.y;

  if (state.selectedBuild) {
    const built = placeStructure(state.selectedBuild, worldX, worldY, state.world, state.inventory, spawnFloatingText);
    if (built) {
      audio.playCraft();
      state.selectedBuild = null;
    }
    return;
  }

  performActionStrike(state.player, state.world, state.creatures, {
    onNodeHit: handleNodeHit,
    onHitFeedback: (x, y, text, color) => {
      state.camera.shake = 4.5;
      audio.playStrike();
      for (let i = 0; i < 7; i++) spawnParticle(state.world, x, y, color, 85);
      spawnFloatingText(state.world, x, y - 22, text, color);
    },
    onSwing: (hit) => {
      if (!hit) audio.playStrike();
    },
  });
});

startBtn.addEventListener('click', () => {
  titleOverlay.classList.add('hidden');
  state.running = true;
});

restartBtn.addEventListener('click', () => {
  gameoverOverlay.classList.add('hidden');
  state = createGameState(Math.floor(Math.random() * 9999) + 1);
  state.running = true;
});

// Deterministic live-engine scene setup for real browser screenshots (?shot=cover|day|night|storm)
function applyShotPreset(shot) {
  state = createGameState(42);
  state.running = true;
  titleOverlay.classList.add('hidden');
  const cx = state.world.spawn.x;
  const cy = state.world.spawn.y;

  // Populate realistic mid-game inventory & built camp
  state.inventory = { wood: 9, flint: 6, berry: 5, ember: 4, reed: 4, stew: 2 };
  state.player.hasSpear = true;
  state.player.hasCloak = shot === 'night' || shot === 'storm';

  const addStruct = (id, dx, dy, fuel = 85) => {
    const rec = getRecipeById(id);
    state.world.structures.push({
      id: state.world.nextEntityId++,
      kind: rec.id,
      name: rec.name,
      x: cx + dx,
      y: cy + dy,
      radius: rec.id === 'shelter' ? 34 : 20,
      hp: rec.maxHp,
      maxHp: rec.maxHp,
      fuel,
      maxFuel: 100,
      lightRadius: rec.lightRadius || 0,
      thorns: rec.thorns || 0,
      hitFlash: 0,
      flickerSeed: dx * 0.1,
    });
  };

  addStruct('campfire', 24, 10, 82);
  addStruct('lantern', -110, -45, 100);
  addStruct('shelter', -88, -115, 100);
  addStruct('barricade', 112, -32, 100);
  addStruct('barricade', 118, 28, 100);

  if (shot === 'cover') {
    state.weather.day = 2;
    state.weather.timeOfDay = 0.67; // Atmospheric dusk
    state.weather.kind = 'mist';
    state.weather.intensity = 0.55;
    state.player.x = cx - 42;
    state.player.y = cy + 30;
    state.player.hp = 86;
    state.player.hunger = 74;
    state.player.warmth = 88;
    state.player.aimAngle = -0.18;
    state.player.swingTimer = 0.16;
    state.player.swingAngle = -0.18;
    state.creatures.push(spawnCreature(state.world, 'hound', cx + 172, cy - 16));
    state.creatures.push(spawnCreature(state.world, 'wraith', cx + 235, cy + 72));
    state.creatures.push(spawnCreature(state.world, 'stag', cx - 260, cy + 95));
    state.world.pickups.push({ x: cx - 86, y: cy + 62, itemId: 'ember' }, { x: cx - 64, y: cy + 78, itemId: 'wood' });
    spawnFloatingText(state.world, cx + 172, cy - 42, '-24', '#ff9d47');
    spawnFloatingText(state.world, cx - 78, cy + 40, '+1 Ember Core', '#ffd36e');
  } else if (shot === 'day') {
    state.weather.day = 2;
    state.weather.timeOfDay = 0.32; // Bright clear day
    state.weather.kind = 'clear';
    state.player.x = cx - 125;
    state.player.y = cy - 62;
    state.player.hp = 94;
    state.player.hunger = 82;
    state.player.warmth = 96;
    state.player.aimAngle = -2.4;
    state.player.swingTimer = 0.15;
    state.player.swingAngle = -2.4;
    state.creatures.push(spawnCreature(state.world, 'stag', cx + 145, cy - 125));
    state.creatures.push(spawnCreature(state.world, 'beetle', cx + 195, cy + 48));
    state.world.pickups.push({ x: cx - 150, y: cy - 72, itemId: 'wood' }, { x: cx - 135, y: cy - 88, itemId: 'wood' });
    spawnFloatingText(state.world, cx - 148, cy - 102, '+2 Charwood', '#d99b62');
  } else if (shot === 'night') {
    state.weather.day = 3;
    state.weather.timeOfDay = 0.85; // Deep night firelight defense
    state.weather.kind = 'clear';
    state.player.x = cx + 65;
    state.player.y = cy + 6;
    state.player.hp = 72;
    state.player.hunger = 61;
    state.player.warmth = 79;
    state.player.aimAngle = 0.08;
    state.player.swingTimer = 0.18;
    state.player.swingAngle = 0.08;
    const h1 = spawnCreature(state.world, 'hound', cx + 150, cy - 8);
    h1.hp = 34;
    h1.hitFlash = 0.8;
    const w1 = spawnCreature(state.world, 'wraith', cx + 215, cy + 65);
    const h2 = spawnCreature(state.world, 'hound', cx + 185, cy - 88);
    state.creatures.push(h1, w1, h2);
    spawnFloatingText(state.world, cx + 150, cy - 36, '-24 Burn', '#ff9d47');
    spawnFloatingText(state.world, cx + 112, cy - 58, '-14 Spikes', '#ffd07b');
  } else if (shot === 'storm') {
    state.weather.day = 3;
    state.weather.timeOfDay = 0.58; // Stormy afternoon with Craft Ledger open
    state.weather.kind = 'storm';
    state.weather.intensity = 1.0;
    state.weather.lightningFlash = 0.35;
    state.craftOpen = true;
    state.selectedBuild = 'lantern';
    state.player.x = cx + 30;
    state.player.y = cy + 44;
    state.player.hp = 88;
    state.player.hunger = 68;
    state.player.warmth = 64;
    state.placementPreview = { x: cx + 145, y: cy + 85, radius: 21, valid: true };
    state.creatures.push(spawnCreature(state.world, 'hound', cx + 245, cy - 60));
    spawnFloatingText(state.world, cx + 24, cy - 22, 'Stoked Fire (+38% Fuel)', '#ffb347');
  }

  state.camera.x = Math.max(0, Math.min(state.world.width - CANVAS_WIDTH, state.player.x - CANVAS_WIDTH / 2));
  state.camera.y = Math.max(0, Math.min(state.world.height - CANVAS_HEIGHT, state.player.y - CANVAS_HEIGHT / 2));
  renderWorld(ctx, renderer, state, 12.4);
  renderHud(ctx, state);
}

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot) {
  applyShotPreset(shot);
} else {
  titleOverlay.classList.remove('hidden');
  renderWorld(ctx, renderer, state, 0);
  renderHud(ctx, state);
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepGame(dt);
    renderWorld(ctx, renderer, state, now / 1000);
    renderHud(ctx, state);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
