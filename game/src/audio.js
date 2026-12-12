// Tiny WebAudio synth: short blips for game events. No audio files, the
// AudioContext is created lazily on first use, and M mutes everything.
export function createAudio() {
  let context = null;
  let muted = false;

  function ensure() {
    if (context) return context;
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    context = new Ctor();
    return context;
  }

  function blip(freq, dur, type = 'sine', gain = 0.12, slideTo = null) {
    // Muted means silent: no context is even created.
    if (muted) return;
    const ac = ensure();
    if (!ac) return;
    if (ac.state === 'suspended') ac.resume().catch(() => {});
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ac.currentTime);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ac.currentTime + dur);
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + dur);
  }

  return {
    key() { blip(880, 0.12, 'sine', 0.12, 1320); },
    gate() { blip(392, 0.25, 'triangle', 0.14, 784); },
    secret() { blip(660, 0.1, 'sine', 0.1, 990); setTimeout(() => blip(990, 0.14, 'sine', 0.1), 90); },
    hit() { blip(160, 0.2, 'sawtooth', 0.12, 70); },
    win() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.18, 'triangle', 0.12), i * 120)); },
    lose() { blip(220, 0.5, 'sawtooth', 0.1, 55); },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() { return muted; },
  };
}
