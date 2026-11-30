// Procedural sound: no audio files, every effect is a small WebAudio patch built at play
// time. The context is created on the first user gesture, so the game stays silent (and
// error-free) until the player interacts.

export function createAudio() {
  let context = null;

  function ensure() {
    if (context === null) {
      try {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        context = new Ctor();
      } catch {
        return null;
      }
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (ctx === null) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function noiseBurst(dur, gain, lowpass) {
    const ctx = ensure();
    if (ctx === null) return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index += 1) data[index] = (Math.random() * 2 - 1) * (1 - index / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.001, now + dur);
    source.connect(filter);
    filter.connect(amp);
    amp.connect(ctx.destination);
    source.start(now);
  }

  return {
    /** Warm the context up after a gesture, so the first effect is not late. */
    unlock() {
      ensure();
    },
    swing() {
      noiseBurst(0.09, 0.10, 2400);
    },
    chop() {
      noiseBurst(0.07, 0.22, 900);
      tone(140, 0.07, 'triangle', 0.16, 70);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.14, 990);
    },
    craft() {
      tone(523, 0.1, 'sine', 0.14);
      setTimeout(() => tone(784, 0.14, 'sine', 0.14), 90);
    },
    eat() {
      tone(300, 0.08, 'triangle', 0.14, 180);
      setTimeout(() => tone(260, 0.08, 'triangle', 0.12, 160), 110);
    },
    hurt() {
      tone(110, 0.22, 'sawtooth', 0.2, 55);
      noiseBurst(0.12, 0.12, 500);
    },
    wolfDown() {
      tone(392, 0.12, 'square', 0.1, 196);
      setTimeout(() => tone(523, 0.18, 'square', 0.1, 262), 100);
    },
    dawn() {
      tone(523, 0.16, 'sine', 0.12);
      setTimeout(() => tone(659, 0.16, 'sine', 0.12), 130);
      setTimeout(() => tone(784, 0.24, 'sine', 0.12), 260);
    },
    night() {
      tone(196, 0.3, 'triangle', 0.14, 98);
    },
    win() {
      [523, 659, 784, 1047].forEach((freq, index) => setTimeout(() => tone(freq, 0.22, 'sine', 0.13), index * 140));
    },
    over() {
      [330, 262, 196, 131].forEach((freq, index) => setTimeout(() => tone(freq, 0.28, 'triangle', 0.13), index * 170));
    },
  };
}
