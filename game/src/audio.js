// Synthesised sound for Emberfall Hollow: every effect is built from
// oscillators and filtered noise in WebAudio. No audio files, no network.
export function createAudio() {
  const audio = {
    ctx: null,
    master: null,
    muted: false,
    windGain: null,
    fireGain: null,
    rainGain: null,
    noiseBuffer: null,
    crackleTimer: 0,
  };

  audio.ensure = () => {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.5;
      audio.master.connect(audio.ctx.destination);

      const len = audio.ctx.sampleRate * 2;
      audio.noiseBuffer = audio.ctx.createBuffer(1, len, audio.ctx.sampleRate);
      const data = audio.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Wind: looping noise through a low-pass filter.
      const wind = audio.ctx.createBufferSource();
      wind.buffer = audio.noiseBuffer;
      wind.loop = true;
      const windFilter = audio.ctx.createBiquadFilter();
      windFilter.type = 'lowpass';
      windFilter.frequency.value = 320;
      audio.windGain = audio.ctx.createGain();
      audio.windGain.gain.value = 0.035;
      wind.connect(windFilter);
      windFilter.connect(audio.windGain);
      audio.windGain.connect(audio.master);
      wind.start();

      // Fire crackle bed: band-passed noise, gain follows nearness to fire.
      const fire = audio.ctx.createBufferSource();
      fire.buffer = audio.noiseBuffer;
      fire.loop = true;
      fire.playbackRate.value = 0.7;
      const fireFilter = audio.ctx.createBiquadFilter();
      fireFilter.type = 'bandpass';
      fireFilter.frequency.value = 900;
      fireFilter.Q.value = 0.6;
      audio.fireGain = audio.ctx.createGain();
      audio.fireGain.gain.value = 0;
      fire.connect(fireFilter);
      fireFilter.connect(audio.fireGain);
      audio.fireGain.connect(audio.master);
      fire.start();

      // Rain bed: high-passed noise.
      const rain = audio.ctx.createBufferSource();
      rain.buffer = audio.noiseBuffer;
      rain.loop = true;
      rain.playbackRate.value = 1.4;
      const rainFilter = audio.ctx.createBiquadFilter();
      rainFilter.type = 'highpass';
      rainFilter.frequency.value = 1400;
      audio.rainGain = audio.ctx.createGain();
      audio.rainGain.gain.value = 0;
      rain.connect(rainFilter);
      rainFilter.connect(audio.rainGain);
      audio.rainGain.connect(audio.master);
      rain.start();
    } catch {
      audio.ctx = null;
    }
  };

  audio.setMuted = (muted) => {
    audio.muted = muted;
    if (audio.master) audio.master.gain.value = muted ? 0 : 0.5;
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const osc = audio.ctx.createOscillator();
    const gain = audio.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(audio.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, filterFreq, vol, type = 'lowpass') {
    if (!audio.ctx || audio.muted) return;
    const t = audio.ctx.currentTime;
    const src = audio.ctx.createBufferSource();
    src.buffer = audio.noiseBuffer;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(audio.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  audio.sfx = (name) => {
    if (!audio.ctx || audio.muted) return;
    switch (name) {
      case 'chop': noiseBurst(0.09, 700, 0.5); tone(140, 0.08, 'sine', 0.35, 70); break;
      case 'pickup': tone(660, 0.09, 'sine', 0.25, 880); tone(990, 0.12, 'sine', 0.18, 1320); break;
      case 'eat': tone(300, 0.1, 'triangle', 0.3, 420); tone(420, 0.12, 'triangle', 0.22, 520); break;
      case 'craft': tone(523, 0.12, 'triangle', 0.25); tone(659, 0.12, 'triangle', 0.25); tone(784, 0.2, 'triangle', 0.25); break;
      case 'hurt': tone(180, 0.25, 'sawtooth', 0.3, 60); noiseBurst(0.15, 300, 0.3); break;
      case 'swing': noiseBurst(0.12, 1800, 0.18, 'bandpass'); break;
      case 'wolfHit': tone(220, 0.12, 'square', 0.25, 110); noiseBurst(0.08, 500, 0.3); break;
      case 'wolfDie': tone(320, 0.5, 'sawtooth', 0.25, 50); break;
      case 'growl': tone(70, 0.7, 'sawtooth', 0.22, 55); tone(95, 0.6, 'square', 0.1, 60); break;
      case 'fire': noiseBurst(0.3, 1200, 0.25, 'bandpass'); tone(196, 0.2, 'sine', 0.15, 262); break;
      case 'build': tone(392, 0.1, 'triangle', 0.28); tone(330, 0.1, 'triangle', 0.28); tone(262, 0.22, 'triangle', 0.3); break;
      case 'dawn': tone(262, 0.3, 'sine', 0.2); tone(392, 0.35, 'sine', 0.2); tone(523, 0.5, 'sine', 0.18); break;
      case 'denied': tone(160, 0.15, 'square', 0.18, 120); break;
      default: break;
    }
  };

  // Called every frame: fire crackle pops and bed levels follow the world.
  audio.update = (dt, fireNear, rain) => {
    if (!audio.ctx) return;
    const target = audio.muted ? 0 : (fireNear ? 0.05 : 0);
    if (audio.fireGain) audio.fireGain.gain.setTargetAtTime(target, audio.ctx.currentTime, 0.4);
    if (audio.rainGain) audio.rainGain.gain.setTargetAtTime(audio.muted ? 0 : rain * 0.05, audio.ctx.currentTime, 0.5);
    if (audio.windGain) audio.windGain.gain.setTargetAtTime(audio.muted ? 0 : 0.03 + rain * 0.02, audio.ctx.currentTime, 0.5);
    if (fireNear && !audio.muted) {
      audio.crackleTimer -= dt;
      if (audio.crackleTimer <= 0) {
        audio.crackleTimer = 0.12 + Math.random() * 0.5;
        noiseBurst(0.03 + Math.random() * 0.04, 1800 + Math.random() * 1500, 0.06 + Math.random() * 0.1, 'bandpass');
      }
    }
  };

  return audio;
}
