// Distinct creature ecology and AI: Moss Stag, Ember Beetle, Ash Hound, and Gloom Wraith.

import { CREATURE_SPECS } from './config.js';
import { getPhaseInfo } from './weather.js';
import { isPointInPond } from './world.js';

export function spawnCreature(world, kind, x, y) {
  const spec = CREATURE_SPECS[kind];
  if (!spec) return null;
  return {
    id: world.nextEntityId++,
    kind,
    name: spec.name,
    role: spec.role,
    x,
    y,
    vx: 0,
    vy: 0,
    hp: spec.hp,
    maxHp: spec.hp,
    speed: spec.speed,
    radius: spec.radius,
    damage: spec.damage,
    chillDamage: spec.chillDamage || 0,
    drops: spec.drops,
    facing: 1,
    hitFlash: 0,
    burnTimer: 0,
    attackCooldown: 0,
    wanderAngle: (world.nextEntityId * 2.1) % (Math.PI * 2),
    wanderTimer: 2,
    animPhase: (world.nextEntityId * 0.9) % 6.28,
  };
}

export function populateInitialCreatures(world, rand) {
  const creatures = [];
  const types = [
    ['stag', 7],
    ['beetle', 8],
    ['hound', 5],
  ];
  for (const [kind, count] of types) {
    for (let i = 0; i < count; i++) {
      const angle = rand() * Math.PI * 2;
      const dist = kind === 'hound' ? 480 + rand() * 520 : 240 + rand() * 680;
      const x = Math.max(120, Math.min(world.width - 120, world.spawn.x + Math.cos(angle) * dist));
      const y = Math.max(120, Math.min(world.height - 120, world.spawn.y + Math.sin(angle) * dist));
      if (!isPointInPond(world, x, y, 24)) {
        creatures.push(spawnCreature(world, kind, x, y));
      }
    }
  }
  return creatures;
}

export function isPositionLit(world, x, y) {
  for (const s of world.structures) {
    if (s.lightRadius <= 0) continue;
    const fuelFactor = s.kind === 'campfire' ? Math.max(0.2, s.fuel / s.maxFuel) : 1;
    if (s.kind === 'campfire' && s.fuel <= 0) continue;
    if (Math.hypot(x - s.x, y - s.y) < s.lightRadius * fuelFactor * 0.85) return true;
  }
  return false;
}

export function updateCreatures(creatures, player, world, weather, dt, rand, callbacks) {
  const phaseInfo = getPhaseInfo(weather.timeOfDay);
  const isDark = phaseInfo.phase === 'night' || phaseInfo.phase === 'dusk';

  // Spawn nocturnal threats when darkness deepens
  const hostileCount = creatures.filter((c) => c.kind === 'hound' || c.kind === 'wraith').length;
  const maxHostiles = phaseInfo.phase === 'night' ? 9 : phaseInfo.phase === 'dusk' ? 6 : 3;
  if (hostileCount < maxHostiles && rand() < dt * 0.45) {
    const angle = rand() * Math.PI * 2;
    const dist = 520 + rand() * 180;
    const sx = Math.max(100, Math.min(world.width - 100, player.x + Math.cos(angle) * dist));
    const sy = Math.max(100, Math.min(world.height - 100, player.y + Math.sin(angle) * dist));
    if (!isPointInPond(world, sx, sy, 20)) {
      const kind = phaseInfo.phase === 'night' && rand() < 0.48 ? 'wraith' : 'hound';
      creatures.push(spawnCreature(world, kind, sx, sy));
    }
  }

  for (let i = creatures.length - 1; i >= 0; i--) {
    const c = creatures[i];
    c.animPhase += dt * 5.2;
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt * 5);
    if (c.attackCooldown > 0) c.attackCooldown = Math.max(0, c.attackCooldown - dt);

    if (c.burnTimer > 0) {
      c.burnTimer -= dt;
      c.hp -= dt * 7.5;
      if (rand() < dt * 9) {
        callbacks.spawnParticle(world, c.x, c.y - 8, '#ff9438', 18);
      }
    }

    if (c.hp <= 0) {
      callbacks.onCreatureKilled(c);
      creatures.splice(i, 1);
      continue;
    }

    const dx = player.x - c.x;
    const dy = player.y - c.y;
    const dist = Math.hypot(dx, dy) || 1;
    let desiredVx = 0;
    let desiredVy = 0;

    if (c.role === 'passive') {
      if (dist < 175) {
        desiredVx = (-dx / dist) * c.speed * 1.15;
        desiredVy = (-dy / dist) * c.speed * 1.15;
      } else {
        c.wanderTimer -= dt;
        if (c.wanderTimer <= 0) {
          c.wanderAngle = rand() * Math.PI * 2;
          c.wanderTimer = 2 + rand() * 3;
        }
        desiredVx = Math.cos(c.wanderAngle) * c.speed * 0.35;
        desiredVy = Math.sin(c.wanderAngle) * c.speed * 0.35;
      }
    } else if (c.role === 'neutral') {
      if (c.hp < c.maxHp && dist < 240) {
        desiredVx = (dx / dist) * c.speed * 1.1;
        desiredVy = (dy / dist) * c.speed * 1.1;
      } else {
        c.wanderTimer -= dt;
        if (c.wanderTimer <= 0) {
          c.wanderAngle = rand() * Math.PI * 2;
          c.wanderTimer = 2.5 + rand() * 2.5;
        }
        desiredVx = Math.cos(c.wanderAngle) * c.speed * 0.4;
        desiredVy = Math.sin(c.wanderAngle) * c.speed * 0.4;
      }
    } else if (c.role === 'night_stalker') {
      // Gloom Wraiths recoil from bright firelight and dissolve in full daylight
      if (phaseInfo.phase === 'day') {
        c.hp -= dt * 16;
      }
      if (isPositionLit(world, c.x, c.y)) {
        desiredVx = (-dx / dist) * c.speed * 0.9;
        desiredVy = (-dy / dist) * c.speed * 0.9;
      } else if (dist < 420) {
        desiredVx = (dx / dist) * c.speed;
        desiredVy = (dy / dist) * c.speed;
      }
    } else if (c.role === 'hostile') {
      const aggroRange = isDark ? 440 : 250;
      if (dist < aggroRange) {
        desiredVx = (dx / dist) * c.speed * (isDark ? 1.08 : 0.85);
        desiredVy = (dy / dist) * c.speed * (isDark ? 1.08 : 0.85);
      } else {
        c.wanderTimer -= dt;
        if (c.wanderTimer <= 0) {
          c.wanderAngle = rand() * Math.PI * 2;
          c.wanderTimer = 1.8 + rand() * 2.5;
        }
        desiredVx = Math.cos(c.wanderAngle) * c.speed * 0.38;
        desiredVy = Math.sin(c.wanderAngle) * c.speed * 0.38;
      }
    }

    c.vx += (desiredVx - c.vx) * Math.min(1, dt * 6);
    c.vy += (desiredVy - c.vy) * Math.min(1, dt * 6);
    if (Math.abs(c.vx) > 6) c.facing = c.vx >= 0 ? 1 : -1;

    const nx = Math.max(40, Math.min(world.width - 40, c.x + c.vx * dt));
    const ny = Math.max(40, Math.min(world.height - 40, c.y + c.vy * dt));

    // Check collision against player-built barricades and structures
    let blocked = false;
    for (const s of world.structures) {
      const sd = Math.hypot(nx - s.x, ny - s.y);
      if (sd < c.radius + s.radius) {
        blocked = true;
        if ((c.role === 'hostile' || c.role === 'night_stalker') && c.attackCooldown <= 0) {
          s.hp -= c.damage * 0.7;
          s.hitFlash = 1;
          c.attackCooldown = 0.95;
          if (s.thorns) {
            c.hp -= s.thorns;
            c.hitFlash = 1;
            callbacks.spawnText(world, c.x, c.y - 24, `-${s.thorns} Spikes`, '#ffd07b');
          }
        }
        break;
      }
    }

    if (!blocked && (c.role === 'night_stalker' || !isPointInPond(world, nx, ny, 4))) {
      c.x = nx;
      c.y = ny;
    }

    // Attack player if close
    if ((c.role === 'hostile' || c.role === 'night_stalker' || (c.role === 'neutral' && c.hp < c.maxHp)) && dist < c.radius + player.radius + 8 && c.attackCooldown <= 0) {
      c.attackCooldown = 1.05;
      callbacks.onPlayerHit(c);
    }
  }
}
