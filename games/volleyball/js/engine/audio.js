const BGM_PATTERNS = {
  menu:   [261.63, 329.63, 392.00, 329.63, 293.66, 349.23, 440.00, 349.23],
  sunny:  [329.63, 392.00, 523.25, 392.00, 349.23, 440.00, 523.25, 440.00],
  calm:   [261.63, 311.13, 392.00, 466.16, 392.00, 311.13, 293.66, 349.23],
  arcade: [392.00, 493.88, 587.33, 493.88, 440.00, 523.25, 659.25, 523.25],
  mystic: [220.00, 261.63, 329.63, 415.30, 329.63, 261.63, 246.94, 329.63]
};

export function createAudioManager(initialSettings = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  let ctx = null;
  let unlocked = false;
  let bgmEnabled = initialSettings.bgmEnabled !== undefined ? Boolean(initialSettings.bgmEnabled) : true;
  let bgmVolume = Number.isFinite(initialSettings.bgmVolume) ? initialSettings.bgmVolume : 0.45;
  let sfxEnabled = initialSettings.sfxEnabled !== undefined ? Boolean(initialSettings.sfxEnabled) : true;
  let sfxVolume = Number.isFinite(initialSettings.sfxVolume) ? initialSettings.sfxVolume : 0.80;

  let currentTheme = 'menu';
  let bgmTimerId = 0;
  let bgmStep = 0;
  let bgmPaused = false;
  const lastPlayedAt = new Map();

  function ensureContext() {
    if (!AudioCtx) return null;
    if (!ctx) {
      try { ctx = new AudioCtx(); } catch (_) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') {
      try { ctx.resume(); } catch (_) {}
    }
    return ctx;
  }

  function unlock() {
    unlocked = true;
    const audio = ensureContext();
    if (audio && bgmEnabled && !bgmPaused && !bgmTimerId) {
      startBgmLoop();
    }
    return audio;
  }

  function canPlay(key, minGapMs = 45) {
    const now = performance.now();
    const prev = lastPlayedAt.get(key) || 0;
    if (now - prev < minGapMs) return false;
    lastPlayedAt.set(key, now);
    return true;
  }

  function playTone(freq, dur, type = 'sine', baseVol = 0.14, slideTo = null, delay = 0, isBgm = false) {
    if (isBgm) {
      if (!bgmEnabled || bgmVolume <= 0.01 || bgmPaused || !unlocked) return;
    } else {
      if (!sfxEnabled || sfxVolume <= 0.01 || !unlocked) return;
    }
    const audio = ensureContext();
    if (!audio || audio.state === 'suspended') return;

    const vol = baseVol * (isBgm ? bgmVolume : sfxVolume);
    if (vol <= 0.0005) return;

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
      gain.gain.exponentialRampToValueAtTime(vol, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(start);
      osc.stop(start + dur + 0.05);
    } catch (_) {}
  }

  function startBgmLoop() {
    if (bgmTimerId) return;
    bgmTimerId = setInterval(() => {
      if (!unlocked || !bgmEnabled || bgmPaused || bgmVolume <= 0.01) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      const notes = BGM_PATTERNS[currentTheme] || BGM_PATTERNS.menu;
      const freq = notes[bgmStep % notes.length];
      bgmStep += 1;
      playTone(freq, 0.34, 'triangle', 0.055, null, 0, true);
    }, 380);
  }

  function stopBgmLoop() {
    if (bgmTimerId) {
      clearInterval(bgmTimerId);
      bgmTimerId = 0;
    }
  }

  const sfx = {
    jump()          { if (canPlay('jump', 60))   playTone(250, 0.11, 'sine', 0.11, 440); },
    land()          { if (canPlay('land', 65))   playTone(135, 0.07, 'sine', 0.09, 85); },
    dive()          { if (canPlay('dive', 80))   playTone(210, 0.12, 'triangle', 0.11, 130); },
    hit()           { if (canPlay('hit', 45))    playTone(320, 0.09, 'triangle', 0.15, 480); },
    strike()        { if (canPlay('strike', 55)) playTone(560, 0.16, 'sawtooth', 0.14, 175); },
    net()           { if (canPlay('net', 70))    playTone(190, 0.08, 'square', 0.07, 130); },
    bounce()        { if (canPlay('bounce', 60)) playTone(160, 0.08, 'sine', 0.09, 100); },
    comboReady()    { if (canPlay('cready', 250)) { playTone(523, 0.10, 'triangle', 0.12, 659); playTone(784, 0.16, 'triangle', 0.12, 1046, 0.09); } },
    comboActivate() { if (canPlay('cact', 200))  playTone(440, 0.18, 'sawtooth', 0.11, 880); },
    comboHit(p = 640){ if (canPlay('chit', 120)) { playTone(p, 0.20, 'sawtooth', 0.15, 190); playTone(p * 1.5, 0.14, 'triangle', 0.12, p * 0.7, 0.04); } },
    afkWarn()       { if (canPlay('afkw', 500))  playTone(880, 0.14, 'square', 0.09, 660); },
    score()         {
      if (!canPlay('score', 200)) return;
      playTone(440, 0.12, 'triangle', 0.14, 660, 0);
      playTone(660, 0.22, 'triangle', 0.14, 880, 0.11);
    },
    win()           {
      if (!canPlay('win', 400)) return;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        playTone(f, 0.18, 'triangle', 0.14, null, idx * 0.11);
      });
    },
    ko()            {
      if (!canPlay('ko', 500)) return;
      playTone(180, 0.24, 'sawtooth', 0.18, 65, 0);
      playTone(523.25, 0.14, 'triangle', 0.16, 783.99, 0.06);
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
        playTone(f, 0.20, 'triangle', 0.15, null, 0.36 + idx * 0.11);
      });
    }
  };

  return {
    unlock,
    setTheme(theme) {
      currentTheme = BGM_PATTERNS[theme] ? theme : 'menu';
    },
    setBgmPaused(nextPaused) {
      bgmPaused = Boolean(nextPaused);
    },
    setBgmEnabled(next) {
      bgmEnabled = Boolean(next);
      if (bgmEnabled && unlocked && !bgmTimerId) startBgmLoop();
      if (!bgmEnabled) stopBgmLoop();
    },
    setBgmVolume(v) {
      bgmVolume = Math.max(0, Math.min(1, Number(v) || 0));
    },
    setSfxEnabled(next) {
      sfxEnabled = Boolean(next);
    },
    setSfxVolume(v) {
      sfxVolume = Math.max(0, Math.min(1, Number(v) || 0));
    },
    getConfig() {
      return { bgmEnabled, bgmVolume, sfxEnabled, sfxVolume };
    },
    handleEvents(events) {
      for (const ev of events) {
        if (ev.type === 'jump') sfx.jump();
        else if (ev.type === 'land' && ev.impactVy > 3.5) sfx.land();
        else if (ev.type === 'dive') sfx.dive();
        else if (ev.type === 'combo_ready') sfx.comboReady();
        else if (ev.type === 'combo_activate') sfx.comboActivate();
        else if (ev.type === 'combo_hit') sfx.comboHit(ev.sfxPitch || 640);
        else if (ev.type === 'ball_hit' && ev.strikeDir !== 'combo') ev.isStrike ? sfx.strike() : sfx.hit();
        else if (ev.type === 'net_hit') sfx.net();
        else if (ev.type === 'ground_bounce') sfx.bounce();
        else if (ev.type === 'afk_warning') sfx.afkWarn();
        else if (ev.type === 'ground_score') sfx.score();
        else if (ev.type === 'match_over') sfx.ko();
      }
    },
    dispose() {
      stopBgmLoop();
      if (ctx) {
        try { ctx.close(); } catch (_) {}
        ctx = null;
      }
    }
  };
}
