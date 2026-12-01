// Player state, responsive movement, dodge dash, harvesting, combat strikes, and survival vitals.

import { computeAmbientChill } from './weather.js';
import { isPointInPond } from './world.js';

export function createPlayer(x, y) {
  return {
    x,
    y,
    vx: 0,
    vy: 0,
    radius: 15,
    speed: 196,
    hp: 100,
    maxHp: 100,
    hunger: 100,
    warmth: 100,
    aimAngle: 0,
    facing: 1,
    hasSpear: false,
    hasCloak: false,
    swingTimer: 0,
    swingAngle: 0,
    attackCooldown: 0,
    dashTimer: 0,
    dashCooldown: 0,
    hitFlash: 0,
    walkCycle: 0,
    kills: 0,
    gathered: 0,
  };
}

export function triggerDash(player, keys) {
  if (player.dashCooldown > 0) return false;
  let dx = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
  let dy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
  if (dx === 0 && dy === 0) {
    dx = Math.cos(player.aimAngle);
    dy = Math.sin(player.aimAngle);
  }
  const len = Math.hypot(dx, dy) || 1;
  player.vx = (dx / len) * 520;
  player.vy = (dy / len) * 520;
  player.dashTimer = 0.16;
  player.dashCooldown = 1.35;
  return true;
}

export function performActionStrike(player, world, creatures, callbacks) {
  if (player.attackCooldown > 0) return false;
  const reach = player.hasSpear ? 92 : 66;
  const dmg = player.hasSpear ? 24 : 13;
  player.attackCooldown = player.hasSpear ? 0.34 : 0.38;
  player.swingTimer = 0.22;
  player.swingAngle = player.aimAngle;

  let hitSomething = false;

  // Hit creatures in front arc
  for (const c of creatures) {
    const dx = c.x - player.x;
    const dy = c.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist > reach + c.radius) continue;
    const angleDiff = Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - player.aimAngle), Math.cos(Math.atan2(dy, dx) - player.aimAngle)));
    if (angleDiff < 1.05 || dist < 34) {
      c.hp -= dmg;
      c.hitFlash = 1;
      if (player.hasSpear) c.burnTimer = 2.8;
      const push = 165;
      c.vx += (dx / (dist || 1)) * push;
      c.vy += (dy / (dist || 1)) * push;
      callbacks.onHitFeedback(c.x, c.y, `-${dmg}`, player.hasSpear ? '#ff9d47' : '#ffe39f', 'creature');
      hitSomething = true;
    }
  }

  // Harvest nearest resource node in arc
  if (!hitSomething) {
    let bestNode = null;
    let bestDist = reach + 24;
    for (const n of world.nodes) {
      const dx = n.x - player.x;
      const dy = n.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        bestNode = n;
      }
    }
    if (bestNode) {
      bestNode.hp -= 12;
      bestNode.hitFlash = 1;
      hitSomething = true;
      callbacks.onNodeHit(bestNode);
    }
  }

  callbacks.onSwing(hitSomething);
  return true;
}

export function updatePlayer(player, keys, world, weather, dt, callbacks) {
  if (player.attackCooldown > 0) player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
  if (player.dashCooldown > 0) player.dashCooldown = Math.max(0, player.dashCooldown - dt);
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt * 4);

  if (player.dashTimer > 0) {
    player.dashTimer -= dt;
  } else {
    const ix = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
    const iy = (keys.s || keys.arrowdown ? 1 : 0) - (keys.w || keys.arrowup ? 1 : 0);
    const len = Math.hypot(ix, iy);
    const targetVx = len > 0 ? (ix / len) * player.speed : 0;
    const targetVy = len > 0 ? (iy / len) * player.speed : 0;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * 14);
    player.vy += (targetVy - player.vy) * Math.min(1, dt * 14);
    if (len > 0) player.walkCycle += dt * 9;
  }

  const nx = Math.max(36, Math.min(world.width - 36, player.x + player.vx * dt));
  const ny = Math.max(36, Math.min(world.height - 36, player.y + player.vy * dt));

  if (!isPointInPond(world, nx, player.y, 6)) player.x = nx;
  if (!isPointInPond(world, player.x, ny, 6)) player.y = ny;

  // Soft push out of solid nodes and structures
  for (const n of world.nodes) {
    const dx = player.x - n.x;
    const dy = player.y - n.y;
    const minD = player.radius + n.radius * 0.72;
    const d = Math.hypot(dx, dy);
    if (d > 0 && d < minD) {
      player.x += (dx / d) * (minD - d);
      player.y += (dy / d) * (minD - d);
    }
  }

  // Survival vitals: Hunger drains steadily; Warmth depends on firelight, shelter, cloak, and weather
  player.hunger = Math.max(0, player.hunger - dt * 0.72);

  let warmGain = 0;
  let sheltered = false;
  for (const s of world.structures) {
    const d = Math.hypot(player.x - s.x, player.y - s.y);
    if (s.kind === 'campfire' && s.fuel > 0 && d < s.lightRadius * 0.92) {
      warmGain += 12 * Math.max(0.35, s.fuel / s.maxFuel);
    } else if (s.kind === 'lantern' && d < s.lightRadius * 0.75) {
      warmGain += 4.5;
    } else if (s.kind === 'shelter' && d < 115) {
      sheltered = true;
      warmGain += 6.5;
      if (player.hunger > 30) player.hp = Math.min(player.maxHp, player.hp + dt * 2.2);
    }
  }

  const chill = computeAmbientChill(weather) * (player.hasCloak ? 0.5 : 1.0) * (sheltered ? 0.35 : 1.0);
  player.warmth = Math.max(0, Math.min(100, player.warmth + (warmGain - chill) * dt));

  if (player.hunger <= 0) player.hp = Math.max(0, player.hp - dt * 3.2);
  if (player.warmth <= 0) player.hp = Math.max(0, player.hp - dt * 3.8);

  // Collect nearby pickups
  for (let i = world.pickups.length - 1; i >= 0; i--) {
    const p = world.pickups[i];
    const d = Math.hypot(player.x - p.x, player.y - p.y);
    if (d < 95) {
      p.x += ((player.x - p.x) / (d || 1)) * 280 * dt;
      p.y += ((player.y - p.y) / (d || 1)) * 280 * dt;
    }
    if (d < player.radius + 14) {
      callbacks.onPickup(p);
      world.pickups.splice(i, 1);
    }
  }
}
