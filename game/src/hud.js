// World-matched carved timber & brass HUD: vitals, day-night dial, inventory, craft ledger, minimap, and threat indicators.

import { CANVAS_HEIGHT, CANVAS_WIDTH, INVENTORY_ORDER, RECIPES, RESOURCE_TYPES } from './config.js';
import { hasCost } from './inventory.js';
import { getPhaseInfo } from './weather.js';

function drawBrassPanel(ctx, x, y, w, h, radius = 8) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = 'rgba(24, 18, 14, 0.88)';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#b88b4a';
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 224, 166, 0.2)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 3, w - 6, h - 6, Math.max(2, radius - 2));
  ctx.stroke();
  ctx.restore();
}

export function renderHud(ctx, state) {
  const { player, inventory, weather, world, creatures, camera, selectedBuild, craftOpen } = state;
  const phaseInfo = getPhaseInfo(weather.timeOfDay);

  // 1. Top-left Vitals Plaque (Health, Hunger, Warmth)
  drawBrassPanel(ctx, 18, 16, 268, 118, 10);
  drawVitalBar(ctx, 32, 30, 240, 20, player.hp, 100, '#d64545', '#ff7a7a', 'HEALTH');
  drawVitalBar(ctx, 32, 60, 240, 20, player.hunger, 100, '#c97b2b', '#f7b55c', 'HUNGER');
  drawVitalBar(ctx, 32, 90, 240, 20, player.warmth, 100, '#2e7ba8', '#73c7f5', 'WARMTH');

  // Equipment badges under vitals
  if (player.hasSpear || player.hasCloak) {
    let bx = 20;
    ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    if (player.hasSpear) {
      drawBrassPanel(ctx, bx, 142, 118, 26, 6);
      ctx.fillStyle = '#ffb85c';
      ctx.fillText('✦ Ember Spear', bx + 10, 159);
      bx += 126;
    }
    if (player.hasCloak) {
      drawBrassPanel(ctx, bx, 142, 122, 26, 6);
      ctx.fillStyle = '#9be39e';
      ctx.fillText('✦ Woven Cloak', bx + 10, 159);
    }
  }

  // 2. Top-right Day/Night Celestial Dial & Weather + Minimap
  drawBrassPanel(ctx, CANVAS_WIDTH - 246, 16, 228, 76, 10);
  const dialX = CANVAS_WIDTH - 208;
  const dialY = 54;
  ctx.save();
  ctx.beginPath();
  ctx.arc(dialX, dialY, 24, 0, Math.PI * 2);
  ctx.fillStyle = phaseInfo.phase === 'night' ? '#131d36' : phaseInfo.phase === 'dusk' ? '#4a2538' : '#2a566b';
  ctx.fill();
  ctx.strokeStyle = '#c99b52';
  ctx.lineWidth = 2;
  ctx.stroke();
  const orbitAngle = weather.timeOfDay * Math.PI * 2 - Math.PI / 2;
  const orbX = dialX + Math.cos(orbitAngle) * 14;
  const orbY = dialY + Math.sin(orbitAngle) * 14;
  ctx.fillStyle = phaseInfo.phase === 'night' ? '#d8e6ff' : '#ffd25a';
  ctx.beginPath();
  ctx.arc(orbX, orbY, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.font = 'bold 16px "Palatino Linotype", Georgia, serif';
  ctx.fillStyle = '#f5e6c8';
  ctx.fillText(`DAY ${weather.day} · ${phaseInfo.label.toUpperCase()}`, CANVAS_WIDTH - 174, 46);
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = weather.kind === 'storm' ? '#8ac8ff' : weather.kind === 'mist' ? '#b8d9cf' : '#d6c19a';
  const weatherLabel = weather.kind === 'storm' ? '⛈ Caldera Storm' : weather.kind === 'mist' ? '☁ Mire Mist' : '☀ Clear Skies';
  ctx.fillText(weatherLabel, CANVAS_WIDTH - 174, 68);

  // Compact radar minimap beneath clock
  drawMinimap(ctx, CANVAS_WIDTH - 144, 102, 126, 98, world, player, creatures);

  // 3. Threat Compass Edge Warnings (shows danger before it arrives)
  drawThreatArrows(ctx, player, creatures, camera);

  // 4. Optional Craft & Build Ledger (left side)
  if (craftOpen) {
    drawCraftLedger(ctx, 18, 178, 332, 344, inventory, player, selectedBuild);
  }

  // 5. Bottom-center Inventory & Quick-Build Bar
  const slotW = 76;
  const gap = 8;
  const totalW = INVENTORY_ORDER.length * slotW + (INVENTORY_ORDER.length - 1) * gap + 24;
  const barX = Math.floor((CANVAS_WIDTH - totalW) / 2);
  const barY = CANVAS_HEIGHT - 92;
  drawBrassPanel(ctx, barX, barY, totalW, 76, 10);

  INVENTORY_ORDER.forEach((id, idx) => {
    const sx = barX + 12 + idx * (slotW + gap);
    const sy = barY + 10;
    const spec = RESOURCE_TYPES[id];
    const qty = inventory[id] || 0;

    ctx.fillStyle = 'rgba(12, 10, 8, 0.72)';
    ctx.strokeStyle = qty > 0 ? 'rgba(201, 155, 82, 0.7)' : 'rgba(120, 105, 88, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(sx, sy, slotW, 56, 6);
    ctx.fill();
    ctx.stroke();

    // Resource emblem
    ctx.fillStyle = spec.color;
    ctx.beginPath();
    ctx.arc(sx + 20, sy + 22, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = spec.accent;
    ctx.beginPath();
    ctx.arc(sx + 17, sy + 19, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // Quantity
    ctx.textAlign = 'right';
    ctx.font = 'bold 17px "Trebuchet MS", sans-serif';
    ctx.fillStyle = qty > 0 ? '#fff2d6' : '#7a6f61';
    ctx.fillText(String(qty), sx + slotW - 8, sy + 28);

    // Label
    ctx.textAlign = 'center';
    ctx.font = '11px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#cbb99a';
    ctx.fillText(spec.name.split(' ')[0], sx + slotW / 2, sy + 48);
  });

  // Compact control hint strip above inventory
  ctx.textAlign = 'center';
  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = 'rgba(243, 226, 194, 0.9)';
  const hint = selectedBuild
    ? `PLACING: ${selectedBuild.toUpperCase()} (Left Click to Place · Right Click to Cancel)`
    : '[1-4] Build  ·  [5-7] Craft  ·  [C] Craft Ledger  ·  [E] Eat  ·  [F] Stoke Fire  ·  [Space] Dash';
  ctx.fillText(hint, CANVAS_WIDTH / 2, barY - 10);
}

function drawVitalBar(ctx, x, y, w, h, val, max, fill, hi, label) {
  const pct = Math.max(0, Math.min(1, val / max));
  ctx.fillStyle = 'rgba(10, 8, 6, 0.85)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.fill();

  if (pct > 0) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, hi);
    grad.addColorStop(1, fill);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, (w - 4) * pct, h - 4, 4);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(201, 155, 82, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 5);
  ctx.stroke();

  ctx.font = 'bold 12px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#fff8ea';
  ctx.textAlign = 'left';
  ctx.fillText(label, x + 8, y + 14);
  ctx.textAlign = 'right';
  ctx.fillText(`${Math.round(val)}%`, x + w - 8, y + 14);
}

function drawCraftLedger(ctx, x, y, w, h, inventory, player, selectedBuild) {
  drawBrassPanel(ctx, x, y, w, h, 10);
  ctx.textAlign = 'left';
  ctx.font = 'bold 15px "Palatino Linotype", Georgia, serif';
  ctx.fillStyle = '#f2c278';
  ctx.fillText('✦ CRAFT & BUILD LEDGER', x + 14, y + 26);

  RECIPES.forEach((r, idx) => {
    const ry = y + 40 + idx * 42;
    const affordable = hasCost(inventory, r.cost);
    const owned = (r.id === 'spear' && player.hasSpear) || (r.id === 'cloak' && player.hasCloak);
    const active = selectedBuild === r.id;

    ctx.fillStyle = active ? 'rgba(230, 155, 58, 0.25)' : 'rgba(12, 9, 7, 0.62)';
    ctx.strokeStyle = active ? '#ffcb70' : affordable ? 'rgba(164, 214, 134, 0.55)' : 'rgba(130, 114, 96, 0.35)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(x + 12, ry, w - 24, 36, 6);
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 13px "Trebuchet MS", sans-serif';
    ctx.fillStyle = owned ? '#9ce09a' : affordable ? '#fff0cf' : '#9c8f7d';
    ctx.fillText(`[${r.key}] ${r.name}${owned ? ' (Owned)' : ''}`, x + 20, ry + 15);

    ctx.font = '11px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#bfb096';
    const costStr = Object.entries(r.cost).map(([k, v]) => `${v} ${k}`).join(' · ');
    ctx.fillText(`${costStr} — ${r.desc}`, x + 20, ry + 30);
  });
}

function drawMinimap(ctx, x, y, w, h, world, player, creatures) {
  drawBrassPanel(ctx, x, y, w, h, 8);
  const sx = (w - 12) / world.width;
  const sy = (h - 12) / world.height;
  const ox = x + 6;
  const oy = y + 6;

  ctx.fillStyle = '#142019';
  ctx.fillRect(ox, oy, w - 12, h - 12);

  for (const p of world.ponds) {
    ctx.fillStyle = '#245d6b';
    ctx.beginPath();
    ctx.arc(ox + p.x * sx, oy + p.y * sy, Math.max(2, p.rx * sx), 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of world.structures) {
    ctx.fillStyle = s.lightRadius > 0 ? '#ffb74d' : '#c99b52';
    ctx.fillRect(ox + s.x * sx - 2, oy + s.y * sy - 2, 4, 4);
  }
  for (const c of creatures) {
    if (c.role !== 'hostile' && c.role !== 'night_stalker') continue;
    ctx.fillStyle = '#ff4d4d';
    ctx.beginPath();
    ctx.arc(ox + c.x * sx, oy + c.y * sy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + player.x * sx, oy + player.y * sy, 3, 0, Math.PI * 2);
  ctx.fill();
}

function drawThreatArrows(ctx, player, creatures, camera) {
  for (const c of creatures) {
    if (c.role !== 'hostile' && c.role !== 'night_stalker') continue;
    const dist = Math.hypot(c.x - player.x, c.y - player.y);
    if (dist > 640) continue;
    const sx = c.x - camera.x;
    const sy = c.y - camera.y;
    if (sx > 40 && sx < CANVAS_WIDTH - 40 && sy > 40 && sy < CANVAS_HEIGHT - 40) continue;

    const angle = Math.atan2(c.y - player.y, c.x - player.x);
    const edgeX = Math.max(36, Math.min(CANVAS_WIDTH - 36, CANVAS_WIDTH / 2 + Math.cos(angle) * 560));
    const edgeY = Math.max(36, Math.min(CANVAS_HEIGHT - 36, CANVAS_HEIGHT / 2 + Math.sin(angle) * 300));
    ctx.save();
    ctx.translate(edgeX, edgeY);
    ctx.rotate(angle);
    ctx.fillStyle = c.kind === 'wraith' ? '#b88cff' : '#ff4f4f';
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-7, -6);
    ctx.lineTo(-7, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
