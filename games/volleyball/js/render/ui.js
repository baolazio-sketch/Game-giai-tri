import { DEFAULT_WIN_SCORE } from '../config.js';

export function createUiController(handlers) {
  const menuOverlay = document.getElementById('menu-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');
  const touchControls = document.getElementById('touch-controls');

  const btnStart = document.getElementById('btn-start');
  const btnPause = document.getElementById('btn-pause');
  const btnRestart = document.getElementById('btn-restart');
  const btnResetBall = document.getElementById('btn-reset-ball');
  const btnTouchToggle = document.getElementById('btn-touch-toggle');
  const btnSound = document.getElementById('btn-sound');

  const btnResume = document.getElementById('btn-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseMode = document.getElementById('btn-pause-mode');

  const btnOverRestart = document.getElementById('btn-over-restart');
  const btnOverMode = document.getElementById('btn-over-mode');

  const scoreGroup = document.getElementById('score-group');
  const hudScoreLeft = document.getElementById('hud-score-left');
  const hudScoreRight = document.getElementById('hud-score-right');
  const hudModeBadge = document.getElementById('hud-mode-badge');
  const hudPhaseBanner = document.getElementById('hud-phase-banner');
  const scoreSection = document.getElementById('win-score-section');
  const overTitle = document.getElementById('over-title');
  const overScore = document.getElementById('over-score');

  const modeTabs = Array.from(document.querySelectorAll('[data-mode]'));
  const scorePills = Array.from(document.querySelectorAll('[data-win-score]'));

  let selectedMode = 'practice';
  let selectedWinScore = DEFAULT_WIN_SCORE;

  const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  let touchEnabled = isTouchDevice;

  function syncModeSelection() {
    modeTabs.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === selectedMode);
    });
    const isPractice = selectedMode === 'practice';
    scoreSection.classList.toggle('dimmed', isPractice);
    scorePills.forEach((p) => { p.disabled = isPractice; });
  }

  function syncScoreSelection() {
    scorePills.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.winScore) === selectedWinScore);
    });
  }

  function setButtonParts(btn, icon, label) {
    const iconEl = btn.querySelector('.btn-icon');
    const labelEl = btn.querySelector('.btn-label');
    if (iconEl) iconEl.textContent = icon;
    if (labelEl) labelEl.textContent = label;
    btn.setAttribute('aria-label', label);
    btn.title = label;
  }

  function syncTouchControlsVisibility(inGameplay) {
    touchControls.classList.toggle('active', touchEnabled && inGameplay);
    setButtonParts(btnTouchToggle, '🎮', touchEnabled ? 'Ẩn nút' : 'Nút cảm ứng');
  }

  modeTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMode = btn.dataset.mode;
      syncModeSelection();
    });
  });

  scorePills.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedWinScore = Number(btn.dataset.winScore);
      syncScoreSelection();
    });
  });

  btnStart.addEventListener('click', () => {
    handlers.onStart({ mode: selectedMode, winScore: selectedWinScore });
  });

  btnPause.addEventListener('click', () => handlers.onTogglePause());
  btnResume.addEventListener('click', () => handlers.onTogglePause(false));
  btnRestart.addEventListener('click', () => handlers.onRestart());
  btnPauseRestart.addEventListener('click', () => handlers.onRestart());
  btnOverRestart.addEventListener('click', () => handlers.onRestart());

  btnPauseMode.addEventListener('click', () => handlers.onOpenMenu());
  btnOverMode.addEventListener('click', () => handlers.onOpenMenu());

  btnResetBall.addEventListener('click', () => handlers.onResetPracticeBall());

  btnTouchToggle.addEventListener('click', () => {
    touchEnabled = !touchEnabled;
    const inPlay = menuOverlay.classList.contains('hidden') &&
      pauseOverlay.classList.contains('hidden') &&
      gameoverOverlay.classList.contains('hidden');
    syncTouchControlsVisibility(inPlay);
  });

  btnSound.addEventListener('click', () => {
    const muted = handlers.onToggleMute();
    setButtonParts(btnSound, muted ? '🔇' : '🔊', muted ? 'Tắt tiếng' : 'Âm thanh');
  });

  syncModeSelection();
  syncScoreSelection();

  return {
    updateFromMatch(matchState) {
      const inMenu = matchState.phase === 'menu';
      const inPause = !inMenu && matchState.paused && matchState.phase !== 'match_over';
      const inOver = matchState.phase === 'match_over';
      const inGameplay = !inMenu && !inPause && !inOver;

      menuOverlay.classList.toggle('hidden', !inMenu);
      pauseOverlay.classList.toggle('hidden', !inPause);
      gameoverOverlay.classList.toggle('hidden', !inOver);

      const isPractice = matchState.mode === 'practice';
      btnResetBall.style.display = (!inMenu && isPractice) ? 'inline-flex' : 'none';
      btnPause.style.display = inMenu ? 'none' : 'inline-flex';
      btnRestart.style.display = inMenu ? 'none' : 'inline-flex';
      scoreGroup.style.display = inMenu ? 'none' : 'flex';

      if (isPractice) {
        hudScoreLeft.textContent = `Rally: ${matchState.rallyCount}`;
        hudScoreRight.textContent = `Kỷ lục: ${matchState.bestRally}`;
        hudModeBadge.textContent = 'CHẾ ĐỘ LUYỆN TẬP';
      } else {
        hudScoreLeft.textContent = String(matchState.scores.left);
        hudScoreRight.textContent = String(matchState.scores.right);
        const modeLabel = matchState.mode === 'ai' ? '1P vs AI' : '2P Cùng Máy';
        hudModeBadge.textContent = `${modeLabel} • Mục tiêu ${matchState.winScore} điểm`;
      }

      if (matchState.phase === 'serve_ready') {
        hudPhaseBanner.textContent = matchState.serveSide === 'left'
          ? 'GIAO BÓNG — BÊN TRÁI'
          : 'GIAO BÓNG — BÊN PHẢI';
        hudPhaseBanner.classList.add('show');
      } else if (matchState.phase === 'point_scored') {
        hudPhaseBanner.textContent = 'GHI ĐIỂM!';
        hudPhaseBanner.classList.add('show');
      } else {
        hudPhaseBanner.classList.remove('show');
      }

      if (inOver) {
        const winText = matchState.winner === 'left'
          ? '🏆 NGƯỜI CHƠI TRÁI CHIẾN THẮNG!'
          : (matchState.mode === 'ai' ? '🤖 MÁY CHIẾN THẮNG!' : '🏆 NGƯỜI CHƠI PHẢI CHIẾN THẮNG!');
        overTitle.textContent = winText;
        overScore.textContent = `Tỷ số cuối: ${matchState.scores.left} - ${matchState.scores.right}`;
      }

      syncTouchControlsVisibility(inGameplay);
    }
  };
}
