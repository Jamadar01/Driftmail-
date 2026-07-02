// Tiny procedural sound effects via WebAudio — no assets needed.
// Every call is wrapped so audio problems can never break the game.
let ctx = null;

function ensure() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function blip({ type = 'square', from = 880, to = 220, dur = 0.1, vol = 0.1, delay = 0 }) {
  try {
    const ac = ensure();
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    // no audio — fine
  }
}

export const sfx = {
  pew() {
    blip({ type: 'square', from: 900, to: 260, dur: 0.08, vol: 0.06 });
  },
  pop() {
    blip({ type: 'triangle', from: 340, to: 70, dur: 0.16, vol: 0.16 });
    blip({ type: 'sine', from: 700, to: 900, dur: 0.09, vol: 0.07 });
  },
  hurt() {
    blip({ type: 'sawtooth', from: 220, to: 55, dur: 0.28, vol: 0.14 });
  },
  wave() {
    blip({ type: 'triangle', from: 440, to: 440, dur: 0.12, vol: 0.09 });
    blip({ type: 'triangle', from: 660, to: 660, dur: 0.18, vol: 0.09, delay: 0.13 });
  },
  gameOver() {
    blip({ type: 'triangle', from: 330, to: 110, dur: 0.7, vol: 0.12 });
  },
};
