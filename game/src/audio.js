// Procedural Web Audio synthesizer for hits, chopping, pickups, crafting, and fire crackle.

export function createAudioEngine() {
  let ctx = null;

  const ensureContext = () => {
    if (!ctx && typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctor();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };

  const playTone = (freq, endFreq, duration, type = 'triangle', volume = 0.09) => {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration);
  };

  return {
    playChop: () => playTone(190, 72, 0.11, 'square', 0.06),
    playStrike: () => playTone(320, 110, 0.14, 'sawtooth', 0.08),
    playPickup: () => playTone(520, 780, 0.1, 'sine', 0.07),
    playCraft: () => {
      playTone(340, 510, 0.12, 'triangle', 0.08);
      setTimeout(() => playTone(510, 680, 0.14, 'triangle', 0.07), 70);
    },
    playHurt: () => playTone(150, 55, 0.18, 'sawtooth', 0.1),
  };
}
