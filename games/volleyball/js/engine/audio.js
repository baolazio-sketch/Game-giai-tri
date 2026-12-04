export function createAudioManager() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let muted = false;
  const lastPlayedAt = new Map();

  function unlock() {
    if (muted || !AudioCtx) return null;
    if (!ctx) {
      try { ctx = new AudioCtx(); } catch (_) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (_) {}
    }
    return ctx;
  }

  function canPlay(key, minGapMs = 45) {
    const now = performance.now();
    const prev = lastPlayedAt.get(key) || 0;
    if (now - prev < minGapMs) return false;
    lastPlayedAt.set(key, now);
    return true;
  }

  function playTone(freq, dur, type = 'sine', vol = 0.14, slideTo = null, delay = 0) {
    if (muted) return;
    const audio = unlock();
    if (!audio) return;
    try {
      const start = audio.currentTime + delay;
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), start + dur);
      }
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + dur + 0.04);
    } catch (_) {}
  }

  const handlers = {
    jump()   { if (canPlay('jump', 60))   playTone(250, 0.11, 'sine', 0.10, 440); },
    land()   { if (canPlay('land', 65))   playTone(135, 0.07, 'sine', 0.08, 85); },
    dive()   { if (canPlay('dive', 80))   playTone(210, 0.12, 'triangle', 0.11, 130); },
    hit()    { if (canPlay('hit', 45))    playTone(320, 0.09, 'triangle', 0.15, 480); },
    strike() { if (canPlay('strike', 55)) playTone(560, 0.16, 'sawtooth', 0.14, 175); },
    net()    { if (canPlay('net', 70))    playTone(190, 0.08, 'square', 0.07, 130); },
    bounce() { if (canPlay('bounce', 60)) playTone(160, 0.08, 'sine', 0.09, 100); },
    score()  {
      if (!canPlay('score', 200)) return;
      playTone(440, 0.12, 'triangle', 0.14, 660, 0);
      playTone(660, 0.22, 'triangle', 0.14, 880, 0.11);
    },
    win()    {
      if (!canPlay('win', 400)) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        playTone(f, 0.18, 'triangle', 0.14, null, idx * 0.11);
      });
    }
  };

  return {
    unlock,
    setMuted(next) {
      muted = Boolean(next);
      if (!muted) unlock();
    },
    isMuted() {
      return muted;
    },
    handleEvents(events) {
      for (const ev of events) {
        if (ev.type === 'jump') handlers.jump();
        else if (ev.type === 'land' && ev.impactVy > 3.5) handlers.land();
        else if (ev.type === 'dive') handlers.dive();
        else if (ev.type === 'ball_hit') ev.isStrike ? handlers.strike() : handlers.hit();
        else if (ev.type === 'net_hit') handlers.net();
        else if (ev.type === 'ground_bounce') handlers.bounce();
        else if (ev.type === 'ground_score') handlers.score();
        else if (ev.type === 'match_over') handlers.win();
      }
    }
  };
}
