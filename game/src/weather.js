// Day-night cycle, dynamic weather (clear, mist, storm), lightning flashes, and ambient chill calculation.

import { DAY_LENGTH_SECONDS } from './config.js';

export function createWeatherState() {
  return {
    day: 1,
    timeOfDay: 0.22, // 0..1: 0.0-0.15 dawn, 0.15-0.55 day, 0.55-0.72 dusk, 0.72-1.0 night
    kind: 'clear',   // 'clear' | 'mist' | 'storm'
    intensity: 0,
    weatherTimer: 32,
    lightningFlash: 0,
    rainDrops: Array.from({ length: 160 }, (_, i) => ({
      x: (i * 97) % 1280,
      y: (i * 53) % 720,
      len: 14 + (i % 12),
      speed: 520 + (i % 6) * 45,
    })),
    mistWisps: Array.from({ length: 18 }, (_, i) => ({
      x: (i * 173) % 1400,
      y: (i * 89) % 720,
      r: 90 + (i % 5) * 35,
      speed: 14 + (i % 4) * 6,
    })),
  };
}

export function getPhaseInfo(timeOfDay) {
  if (timeOfDay < 0.14) return { phase: 'dawn', label: 'Dawn', darkness: 0.34 * (1 - timeOfDay / 0.14), threatMult: 0.5 };
  if (timeOfDay < 0.54) return { phase: 'day', label: 'Day', darkness: 0.0, threatMult: 0.25 };
  if (timeOfDay < 0.72) {
    const t = (timeOfDay - 0.54) / 0.18;
    return { phase: 'dusk', label: 'Dusk', darkness: t * 0.52, threatMult: 0.85 };
  }
  const nightT = (timeOfDay - 0.72) / 0.28;
  const bell = Math.sin(nightT * Math.PI);
  return { phase: 'night', label: 'Night', darkness: 0.52 + bell * 0.36, threatMult: 1.55 };
}

export function updateWeather(weather, dt, rand) {
  weather.timeOfDay += dt / DAY_LENGTH_SECONDS;
  if (weather.timeOfDay >= 1) {
    weather.timeOfDay -= 1;
    weather.day += 1;
  }

  weather.weatherTimer -= dt;
  if (weather.weatherTimer <= 0) {
    const roll = rand();
    if (roll < 0.45) {
      weather.kind = 'clear';
      weather.weatherTimer = 28 + rand() * 18;
    } else if (roll < 0.75) {
      weather.kind = 'mist';
      weather.weatherTimer = 24 + rand() * 16;
    } else {
      weather.kind = 'storm';
      weather.weatherTimer = 22 + rand() * 16;
    }
  }

  const targetIntensity = weather.kind === 'storm' ? 1.0 : weather.kind === 'mist' ? 0.65 : 0.0;
  weather.intensity += (targetIntensity - weather.intensity) * Math.min(1, dt * 1.4);

  if (weather.kind === 'storm') {
    if (weather.lightningFlash > 0) {
      weather.lightningFlash = Math.max(0, weather.lightningFlash - dt * 2.8);
    } else if (rand() < dt * 0.18) {
      weather.lightningFlash = 0.85;
    }
  } else {
    weather.lightningFlash = 0;
  }

  for (const drop of weather.rainDrops) {
    drop.x -= drop.speed * 0.24 * dt;
    drop.y += drop.speed * dt;
    if (drop.y > 740) {
      drop.y = -20;
      drop.x = (drop.x + 1480) % 1400;
    }
    if (drop.x < -30) drop.x += 1360;
  }

  for (const wisp of weather.mistWisps) {
    wisp.x += wisp.speed * dt;
    if (wisp.x > 1420) wisp.x = -140;
  }
}

export function computeAmbientChill(weather) {
  const phase = getPhaseInfo(weather.timeOfDay).phase;
  let chill = phase === 'night' ? 4.4 : phase === 'dusk' ? 2.1 : phase === 'dawn' ? 1.5 : 0.4;
  if (weather.kind === 'storm') chill += 3.2;
  else if (weather.kind === 'mist') chill += 1.0;
  return chill;
}
