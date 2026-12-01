// Painterly 2D world renderer with offscreen radial firelight, weather layers, creatures, and combat VFX.

import { CANVAS_HEIGHT, CANVAS_WIDTH, RESOURCE_TYPES } from './config.js';
import { getPhaseInfo } from './weather.js';

export function createRenderer() {
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = CANVAS_WIDTH;
  lightCanvas.height = CANVAS_HEIGHT;
  const lightCtx = lightCanvas.getContext('2d');

  return { lightCanvas, lightCtx };
}

export function renderWorld(ctx, renderer, state, time) {
  const { world, player, creatures, weather, camera, placementPreview } = state;
  const phaseInfo = getPhaseInfo(weather.timeOfDay);

  ctx.save();
  ctx.translate(-camera.x + camera.shakeX, -camera.y + camera.shakeY);

  // Base mire ground
  ctx.fillStyle = '#1d2b22';
  ctx.fillRect(camera.x - 40, camera.y - 40, CANVAS_WIDTH + 80, CANVAS_HEIGHT + 80);

  // Biome ground patches
  for (const patch of world.groundPatches) {
    if (patch.x + patch.r < camera.x || patch.x - patch.r > camera.x + CANVAS_WIDTH) continue;
    if (patch.y + patch.r < camera.y || patch.y - patch.r > camera.y + CANVAS_HEIGHT) continue;
    ctx.fillStyle = patch.tone === 'moss' ? 'rgba(46, 76, 52, 0.45)' : patch.tone === 'peat' ? 'rgba(38, 30, 24, 0.42)' : 'rgba(66, 62, 58, 0.3)';
    ctx.beginPath();
    ctx.arc(patch.x, patch.y, patch.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bioluminescent mire ponds
  for (const pond of world.ponds) {
    ctx.save();
    ctx.translate(pond.x, pond.y);
    ctx.rotate(pond.rot);
    ctx.fillStyle = '#15363f';
    ctx.beginPath();
    ctx.ellipse(0, 0, pond.rx + 6, pond.ry + 6, 0, 0, Math.PI * 2);
    ctx.fill();
    const grad = ctx.createRadialGradient(-10, -8, 6, 0, 0, pond.rx);
    grad.addColorStop(0, '#367d8a');
    grad.addColorStop(0.65, '#1d5361');
    grad.addColorStop(1, '#13323b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, pond.rx, pond.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Gentle ripple highlight
    ctx.strokeStyle = 'rgba(155, 232, 240, 0.25)';
    ctx.lineWidth = 2;
    const ripple = 0.55 + Math.sin(time * 2 + pond.x) * 0.08;
    ctx.beginPath();
    ctx.ellipse(0, 0, pond.rx * ripple, pond.ry * ripple, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Caldera ember vents
  for (const vent of world.emberVents) {
    const pulse = 0.65 + Math.sin(time * 3.5 + vent.phase) * 0.25;
    const g = ctx.createRadialGradient(vent.x, vent.y, 2, vent.x, vent.y, vent.r * 1.4);
    g.addColorStop(0, `rgba(255, 166, 66, ${0.75 * pulse})`);
    g.addColorStop(0.5, `rgba(214, 76, 26, ${0.42 * pulse})`);
    g.addColorStop(1, 'rgba(30, 18, 12, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(vent.x, vent.y, vent.r * 1.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Gather renderables sorted by Y for natural 2.5D depth
  const drawList = [];
  for (const n of world.nodes) {
    if (n.x < camera.x - 80 || n.x > camera.x + CANVAS_WIDTH + 80) continue;
    if (n.y < camera.y - 80 || n.y > camera.y + CANVAS_HEIGHT + 80) continue;
    drawList.push({ y: n.y, draw: () => drawNode(ctx, n, time) });
  }
  for (const s of world.structures) {
    drawList.push({ y: s.y, draw: () => drawStructure(ctx, s, time) });
  }
  for (const p of world.pickups) {
    drawList.push({ y: p.y, draw: () => drawPickup(ctx, p, time) });
  }
  for (const c of creatures) {
    drawList.push({ y: c.y, draw: () => drawCreature(ctx, c, time) });
  }
  drawList.push({ y: player.y, draw: () => drawPlayer(ctx, player, time) });
  drawList.sort((a, b) => a.y - b.y);
  for (const item of drawList) item.draw();

  // Build placement ghost preview
  if (placementPreview) {
    ctx.save();
    ctx.globalAlpha = 0.62;
    ctx.strokeStyle = placementPreview.valid ? '#8cf09b' : '#ff6b6b';
    ctx.fillStyle = placementPreview.valid ? 'rgba(140, 240, 155, 0.2)' : 'rgba(255, 107, 107, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(placementPreview.x, placementPreview.y, placementPreview.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Particles
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Floating combat & pickup texts
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  for (const ft of world.floatingTexts) {
    ctx.globalAlpha = Math.min(1, ft.life * 1.6);
    ctx.fillStyle = '#0e0b08';
    ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Atmospheric lighting layer (dawn/dusk tint + radial firelight cutout at dusk & night)
  renderLightingLayer(ctx, renderer, state, phaseInfo, time);

  // Weather overlay (mist wisps, storm rain, lightning)
  renderWeatherOverlay(ctx, weather);
}

function drawNode(ctx, n, time) {
  ctx.save();
  ctx.translate(n.x, n.y);
  const shake = n.hitFlash > 0 ? Math.sin(time * 55) * 4 * n.hitFlash : 0;
  ctx.translate(shake, 0);

  // Ground shadow
  ctx.fillStyle = 'rgba(7, 11, 9, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 10, n.radius * 1.05, n.radius * 0.46, 0, 0, Math.PI * 2);
  ctx.fill();

  if (n.kind === 'tree') {
    const sway = Math.sin(time * 1.6 + n.swayOffset) * 2.4;
    ctx.fillStyle = '#4e3524';
    ctx.fillRect(-6, -14, 12, 26);
    const layers = [
      { y: -14, w: 30, h: 24, col: '#1f4a32' },
      { y: -30, w: 24, h: 22, col: '#2a5f3f' },
      { y: -44, w: 17, h: 18, col: '#3a7a4f' },
    ];
    for (const l of layers) {
      ctx.fillStyle = n.hitFlash > 0.4 ? '#8bd99a' : l.col;
      ctx.beginPath();
      ctx.moveTo(sway, l.y - l.h);
      ctx.lineTo(-l.w * n.scale, l.y + 6);
      ctx.lineTo(l.w * n.scale, l.y + 6);
      ctx.closePath();
      ctx.fill();
    }
  } else if (n.kind === 'flint') {
    ctx.fillStyle = n.hitFlash > 0.4 ? '#e0ebf5' : '#65727e';
    ctx.beginPath();
    ctx.moveTo(-18, 8);
    ctx.lineTo(-12, -13);
    ctx.lineTo(4, -18);
    ctx.lineTo(19, -4);
    ctx.lineTo(15, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#9aa8b5';
    ctx.beginPath();
    ctx.moveTo(-10, -10);
    ctx.lineTo(4, -16);
    ctx.lineTo(9, -3);
    ctx.lineTo(-6, -1);
    ctx.closePath();
    ctx.fill();
  } else if (n.kind === 'ember_rock') {
    ctx.fillStyle = '#382a26';
    ctx.beginPath();
    ctx.moveTo(-19, 9);
    ctx.lineTo(-14, -14);
    ctx.lineTo(3, -19);
    ctx.lineTo(20, -5);
    ctx.lineTo(15, 10);
    ctx.closePath();
    ctx.fill();
    const glow = 0.7 + Math.sin(time * 4 + n.id) * 0.25;
    ctx.strokeStyle = `rgba(255, 152, 54, ${glow})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, 3);
    ctx.lineTo(-1, -8);
    ctx.lineTo(9, -1);
    ctx.stroke();
  } else if (n.kind === 'berry') {
    ctx.fillStyle = '#255736';
    ctx.beginPath();
    ctx.arc(-7, -2, 13, 0, Math.PI * 2);
    ctx.arc(8, -1, 12, 0, Math.PI * 2);
    ctx.arc(0, -10, 13, 0, Math.PI * 2);
    ctx.fill();
    const spots = [[-7, -6], [5, -9], [8, 1], [-2, 2], [1, -14]];
    for (const [bx, by] of spots) {
      ctx.fillStyle = '#ff5e82';
      ctx.beginPath();
      ctx.arc(bx, by, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffd1dc';
      ctx.beginPath();
      ctx.arc(bx - 1, by - 1, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (n.kind === 'reed') {
    ctx.strokeStyle = '#7bbd6e';
    ctx.lineWidth = 3;
    for (let k = -2; k <= 2; k++) {
      const sway = Math.sin(time * 2.4 + n.swayOffset + k) * 4;
      ctx.beginPath();
      ctx.moveTo(k * 5, 8);
      ctx.quadraticCurveTo(k * 6 + sway, -6, k * 7 + sway * 1.4, -20);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStructure(ctx, s, time) {
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 10, s.radius * 1.1, s.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();

  if (s.kind === 'campfire') {
    // Stone ring
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillStyle = '#737d87';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 16, Math.sin(a) * 10 + 3, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Crossed logs
    ctx.strokeStyle = '#5c3820';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-12, 6); ctx.lineTo(12, -2);
    ctx.moveTo(-12, -2); ctx.lineTo(12, 6);
    ctx.stroke();
    if (s.fuel > 0) {
      const f = Math.max(0.4, s.fuel / s.maxFuel);
      const flick = Math.sin(time * 13 + s.flickerSeed) * 3;
      ctx.fillStyle = '#ff6d1f';
      ctx.beginPath();
      ctx.moveTo(-11 * f, 4);
      ctx.quadraticCurveTo(flick, -28 * f, 11 * f, 4);
      ctx.fill();
      ctx.fillStyle = '#ffd86b';
      ctx.beginPath();
      ctx.moveTo(-6 * f, 4);
      ctx.quadraticCurveTo(-flick * 0.6, -18 * f, 6 * f, 4);
      ctx.fill();
    }
    // Fuel bar beneath campfire
    ctx.fillStyle = 'rgba(15, 11, 8, 0.78)';
    ctx.fillRect(-18, 17, 36, 5);
    ctx.fillStyle = s.fuel > 25 ? '#f59d3d' : '#e34b4b';
    ctx.fillRect(-17, 18, 34 * (s.fuel / s.maxFuel), 3);
  } else if (s.kind === 'lantern') {
    ctx.fillStyle = '#614129';
    ctx.fillRect(-4, -36, 8, 44);
    ctx.fillRect(-4, -36, 18, 5);
    const glow = 0.8 + Math.sin(time * 6 + s.flickerSeed) * 0.2;
    ctx.fillStyle = `rgba(255, 209, 102, ${glow})`;
    ctx.beginPath();
    ctx.arc(12, -24, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#c99749';
    ctx.lineWidth = 2;
    ctx.strokeRect(7, -30, 10, 12);
  } else if (s.kind === 'barricade') {
    ctx.fillStyle = s.hitFlash > 0.3 ? '#ffd8a8' : '#7a5233';
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(k * 9 - 4, 10);
      ctx.lineTo(k * 9, -18);
      ctx.lineTo(k * 9 + 4, 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = '#4f331d';
    ctx.fillRect(-22, -4, 44, 6);
  } else if (s.kind === 'shelter') {
    // Timber hut with warm glowing window
    ctx.fillStyle = '#5e3d26';
    ctx.fillRect(-28, -22, 56, 32);
    ctx.fillStyle = '#3b2416';
    ctx.beginPath();
    ctx.moveTo(-36, -18);
    ctx.lineTo(0, -48);
    ctx.lineTo(36, -18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#9c6f44';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffcb6b';
    ctx.fillRect(-8, -12, 16, 13);
    ctx.strokeStyle = '#3b2416';
    ctx.strokeRect(-8, -12, 16, 13);
  }
  ctx.restore();
}

function drawPickup(ctx, p, time) {
  const bob = Math.sin(time * 5 + p.x) * 3;
  const spec = RESOURCE_TYPES[p.itemId] || { color: '#fff', accent: '#fff' };
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 9 - bob, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.color;
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.accent;
  ctx.beginPath();
  ctx.arc(-2, -2, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCreature(ctx, c, time) {
  ctx.save();
  ctx.translate(c.x, c.y);
  const bob = Math.sin(c.animPhase) * 2.5;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(0, 12, c.radius * 1.05, c.radius * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.scale(c.facing, 1);

  if (c.kind === 'stag') {
    ctx.fillStyle = c.hitFlash > 0.3 ? '#fff' : '#8c7356';
    ctx.beginPath();
    ctx.ellipse(0, bob, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(13, -8 + bob, 7, 0, Math.PI * 2);
    ctx.fill();
    // Mossy antlers
    ctx.strokeStyle = '#89d47d';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(14, -14 + bob); ctx.lineTo(19, -24 + bob);
    ctx.moveTo(16, -19 + bob); ctx.lineTo(24, -20 + bob);
    ctx.stroke();
  } else if (c.kind === 'beetle') {
    ctx.fillStyle = c.hitFlash > 0.3 ? '#fff' : '#332420';
    ctx.beginPath();
    ctx.ellipse(0, bob, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff8c33';
    ctx.beginPath();
    ctx.ellipse(-2, -2 + bob, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.kind === 'hound') {
    ctx.fillStyle = c.hitFlash > 0.3 ? '#8c3b36' : '#3a3c42';
    ctx.beginPath();
    ctx.ellipse(0, bob, 17, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(14, -5 + bob, 8, 0, Math.PI * 2);
    ctx.fill();
    // Pointed ears & glowing crimson eyes
    ctx.beginPath();
    ctx.moveTo(10, -11 + bob); ctx.lineTo(13, -19 + bob); ctx.lineTo(17, -11 + bob);
    ctx.fill();
    ctx.fillStyle = '#ff3b3b';
    ctx.beginPath();
    ctx.arc(17, -7 + bob, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8edf2';
    ctx.fillRect(19, -2 + bob, 3, 4);
  } else if (c.kind === 'wraith') {
    const floatY = Math.sin(time * 3.5 + c.id) * 5;
    const g = ctx.createRadialGradient(0, floatY, 3, 0, floatY, 24);
    g.addColorStop(0, 'rgba(138, 92, 246, 0.85)');
    g.addColorStop(0.6, 'rgba(54, 29, 97, 0.72)');
    g.addColorStop(1, 'rgba(20, 12, 38, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, floatY, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e4d4ff';
    ctx.beginPath();
    ctx.arc(5, floatY - 3, 2.5, 0, Math.PI * 2);
    ctx.arc(-3, floatY - 3, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Compact health bar when damaged or hostile
  if (c.hp < c.maxHp || c.role === 'hostile' || c.role === 'night_stalker') {
    ctx.fillStyle = 'rgba(10, 10, 12, 0.75)';
    ctx.fillRect(-16, -26, 32, 5);
    ctx.fillStyle = c.role === 'passive' ? '#8de07e' : '#f25757';
    ctx.fillRect(-15, -25, 30 * Math.max(0, c.hp / c.maxHp), 3);
  }
  ctx.restore();
}

function drawPlayer(ctx, player, time) {
  ctx.save();
  ctx.translate(player.x, player.y);
  const bob = Math.sin(player.walkCycle) * 2.2;

  // Shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 15, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Cloak / torso
  ctx.fillStyle = player.hitFlash > 0.3 ? '#ff9999' : player.hasCloak ? '#2f6e59' : '#435869';
  ctx.beginPath();
  ctx.moveTo(-13, 12);
  ctx.lineTo(-9, -8 + bob);
  ctx.lineTo(9, -8 + bob);
  ctx.lineTo(13, 12);
  ctx.closePath();
  ctx.fill();

  // Hooded head & scarf
  ctx.fillStyle = '#e8c49b';
  ctx.beginPath();
  ctx.arc(0, -14 + bob, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = player.hasCloak ? '#d9983f' : '#b85037';
  ctx.fillRect(-9, -8 + bob, 18, 4);

  // Equipped weapon (Ember Spear or Flint Hatchet)
  ctx.save();
  ctx.rotate(player.aimAngle);
  if (player.hasSpear) {
    ctx.strokeStyle = '#8c5730';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(4, 4);
    ctx.lineTo(36, 4);
    ctx.stroke();
    ctx.fillStyle = '#ff9933';
    ctx.beginPath();
    ctx.moveTo(34, -1);
    ctx.lineTo(48, 4);
    ctx.lineTo(34, 9);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#7d5232';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(6, 5);
    ctx.lineTo(24, 5);
    ctx.stroke();
    ctx.fillStyle = '#b9c6d4';
    ctx.fillRect(19, -1, 8, 9);
  }
  ctx.restore();

  // Swing arc VFX
  if (player.swingTimer > 0) {
    const t = player.swingTimer / 0.22;
    ctx.save();
    ctx.rotate(player.swingAngle);
    ctx.strokeStyle = player.hasSpear ? `rgba(255, 168, 66, ${t})` : `rgba(235, 240, 250, ${t})`;
    ctx.lineWidth = player.hasSpear ? 9 : 6;
    ctx.beginPath();
    ctx.arc(0, 0, player.hasSpear ? 56 : 42, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

function renderLightingLayer(ctx, renderer, state, phaseInfo, time) {
  const { world, player, camera, weather } = state;
  const darkness = Math.min(0.86, phaseInfo.darkness + (weather.kind === 'storm' ? 0.16 : 0));
  if (darkness <= 0.02) return;

  const lctx = renderer.lightCtx;
  lctx.globalCompositeOperation = 'source-over';
  lctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  const tint = phaseInfo.phase === 'dusk' ? `rgba(28, 16, 36, ${darkness})` : `rgba(8, 12, 24, ${darkness})`;
  lctx.fillStyle = tint;
  lctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

  // Carve warm radial light pools
  lctx.globalCompositeOperation = 'destination-out';
  const punchLight = (wx, wy, radius) => {
    const sx = wx - camera.x;
    const sy = wy - camera.y;
    if (sx + radius < 0 || sx - radius > CANVAS_WIDTH || sy + radius < 0 || sy - radius > CANVAS_HEIGHT) return;
    const g = lctx.createRadialGradient(sx, sy, radius * 0.12, sx, sy, radius);
    g.addColorStop(0, 'rgba(0, 0, 0, 1)');
    g.addColorStop(0.65, 'rgba(0, 0, 0, 0.65)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lctx.fillStyle = g;
    lctx.beginPath();
    lctx.arc(sx, sy, radius, 0, Math.PI * 2);
    lctx.fill();
  };

  punchLight(player.x, player.y, player.hasSpear ? 155 : 115);
  for (const s of world.structures) {
    if (s.lightRadius <= 0) continue;
    if (s.kind === 'campfire' && s.fuel <= 0) continue;
    const fuelScale = s.kind === 'campfire' ? Math.max(0.35, s.fuel / s.maxFuel) : 1;
    const flicker = 1 + Math.sin(time * 9 + s.flickerSeed) * 0.04;
    punchLight(s.x, s.y, s.lightRadius * fuelScale * flicker);
  }
  for (const vent of world.emberVents) {
    punchLight(vent.x, vent.y, vent.r * 2.3);
  }

  ctx.drawImage(renderer.lightCanvas, 0, 0);

  // Warm additive glow around active fire sources
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of world.structures) {
    if ((s.kind === 'campfire' && s.fuel > 0) || s.kind === 'lantern') {
      const sx = s.x - camera.x;
      const sy = s.y - camera.y;
      const r = s.lightRadius * 0.68;
      const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, r);
      g.addColorStop(0, 'rgba(255, 165, 65, 0.24)');
      g.addColorStop(1, 'rgba(255, 110, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function renderWeatherOverlay(ctx, weather) {
  if (weather.kind === 'mist' || weather.intensity > 0.05) {
    if (weather.kind === 'mist') {
      ctx.save();
      for (const w of weather.mistWisps) {
        ctx.fillStyle = `rgba(182, 212, 206, ${0.08 * weather.intensity})`;
        ctx.beginPath();
        ctx.ellipse(w.x, w.y, w.r * 1.8, w.r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (weather.kind === 'storm') {
      ctx.save();
      ctx.strokeStyle = `rgba(175, 210, 240, ${0.42 * weather.intensity})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (const d of weather.rainDrops) {
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x - d.len * 0.24, d.y + d.len);
      }
      ctx.stroke();
      if (weather.lightningFlash > 0.05) {
        ctx.fillStyle = `rgba(220, 236, 255, ${weather.lightningFlash * 0.28})`;
        ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      }
      ctx.restore();
    }
  }
}
