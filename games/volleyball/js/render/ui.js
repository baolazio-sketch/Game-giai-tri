import { COMBO_MAX_ENERGY, AFK_FORFEIT_SECONDS } from '../config.js';
import { CHARACTER_GROUPS, CHARACTERS, getCharacterById } from '../content/characters.js';
import { ARENAS, getArenaById } from '../content/arenas.js';
import { BALLS, getBallById } from '../content/balls.js';

export function syncActionButtonSpikeUi(btnEl, {
  energy = 0,
  maxEnergy = COMBO_MAX_ENERGY,
  charged = false
} = {}) {
  const safeMax = Math.max(1, Number(maxEnergy) || COMBO_MAX_ENERGY);
  const clamped = Math.max(0, Math.min(safeMax, Math.floor(Number(energy) || 0)));
  const isReady = clamped >= safeMax || Boolean(charged);

  if (!btnEl) {
    return { isReady, energy: clamped };
  }

  const iconEl = btnEl.querySelector?.('#touch-action-icon') || btnEl.querySelector?.('.t-btn-icon');
  const labelEl = btnEl.querySelector?.('#touch-action-label') || btnEl.querySelector?.('.t-btn-label');
  const fillEl = btnEl.querySelector?.('#touch-spike-fill') || btnEl.querySelector?.('.t-spike-fill');
  const countEl = btnEl.querySelector?.('#touch-spike-count') || btnEl.querySelector?.('.t-spike-count');

  const nextIcon = isReady ? '🔥' : '⚡';
  const nextLabel = isReady ? 'SPIKE' : 'ĐÁNH';
  const nextCount = isReady ? `${safeMax}/${safeMax}` : `${clamped}/${safeMax}`;
  const nextWidth = isReady ? '100%' : `${(clamped / safeMax) * 100}%`;
  const nextAria = isReady ? 'SPIKE Tuyệt chiêu' : 'Đánh';

  if (iconEl && iconEl.textContent !== nextIcon) iconEl.textContent = nextIcon;
  if (labelEl && labelEl.textContent !== nextLabel) labelEl.textContent = nextLabel;
  if (fillEl && fillEl.style && fillEl.style.width !== nextWidth) fillEl.style.width = nextWidth;
  if (countEl && countEl.textContent !== nextCount) countEl.textContent = nextCount;

  btnEl.classList?.toggle('spike-ready', isReady);
  if (btnEl.dataset) {
    btnEl.dataset.spikeReady = isReady ? 'true' : 'false';
    btnEl.dataset.energy = String(clamped);
  }
  if (typeof btnEl.setAttribute === 'function') {
    if (btnEl.getAttribute('aria-label') !== nextAria) {
      btnEl.setAttribute('aria-label', nextAria);
    }
  }

  return { isReady, energy: clamped };
}

export function createUiController(initialSettings, handlers) {
  const menuOverlay = document.getElementById('menu-overlay');
  const pauseOverlay = document.getElementById('pause-overlay');
  const settingsOverlay = document.getElementById('settings-overlay');
  const gameoverOverlay = document.getElementById('gameover-overlay');
  const koOverlay = document.getElementById('ko-overlay');
  const koTitle = document.getElementById('ko-title');
  const koSub = document.getElementById('ko-sub');
  const overBadge = document.getElementById('over-badge');
  const howtoOverlay = document.getElementById('howto-overlay');
  const touchControls = document.getElementById('touch-controls');

  const btnStart = document.getElementById('btn-start');
  const btnHomeTop = document.getElementById('btn-home-top');
  const btnPause = document.getElementById('btn-pause');
  const btnRestart = document.getElementById('btn-restart');
  const btnResetBall = document.getElementById('btn-reset-ball');
  const btnPracticeCombo = document.getElementById('btn-practice-combo');
  const btnTouchToggle = document.getElementById('btn-touch-toggle');
  const btnSound = document.getElementById('btn-sound');
  const btnTouchAction = document.getElementById('btn-touch-action');
  const chkSkipHowto = document.getElementById('chk-skip-howto');
  const btnHowtoGo = document.getElementById('btn-howto-go');

  const btnOpenSettingsMenu = document.getElementById('btn-open-settings-menu');
  const btnOpenSettingsPause = document.getElementById('btn-open-settings-pause');
  const btnSettingsClose = document.getElementById('btn-settings-close');

  const btnResume = document.getElementById('btn-resume');
  const btnPauseRestart = document.getElementById('btn-pause-restart');
  const btnPauseMode = document.getElementById('btn-pause-mode');

  const btnOverRestart = document.getElementById('btn-over-restart');
  const btnOverMode = document.getElementById('btn-over-mode');

  const scoreGroup = document.getElementById('score-group');
  const hudScoreLeft = document.getElementById('hud-score-left');
  const hudScoreRight = document.getElementById('hud-score-right');
  const hudModeBadge = document.getElementById('hud-mode-badge');
  const hudTimer = document.getElementById('hud-timer');
  const hudPhaseBanner = document.getElementById('hud-phase-banner');
  const afkBanner = document.getElementById('afk-banner');
  const rotateHint = document.getElementById('rotate-hint');
  const btnDismissRotate = document.getElementById('btn-dismiss-rotate');

  const comboBarLeft = document.getElementById('combo-bar-left');
  const comboBarRight = document.getElementById('combo-bar-right');
  const hudP1Name = document.getElementById('hud-p1-name');
  const hudP2Name = document.getElementById('hud-p2-name');
  const hudP1Energy = document.getElementById('hud-p1-energy');
  const hudP2Energy = document.getElementById('hud-p2-energy');
  const hudP1Fill = document.getElementById('hud-p1-fill');
  const hudP2Fill = document.getElementById('hud-p2-fill');

  const aiDiffSection = document.getElementById('ai-diff-section');
  const p2pPanel = document.getElementById('p2p-panel');
  const btnP2pCreate = document.getElementById('btn-p2p-create');
  const btnP2pCopyCode = document.getElementById('btn-p2p-copy-code');
  const btnP2pCopy = document.getElementById('btn-p2p-copy');
  const p2pCodeInput = document.getElementById('p2p-code-input');
  const btnP2pJoin = document.getElementById('btn-p2p-join');
  const p2pStatusEl = document.getElementById('p2p-status');

  const scoreSection = document.getElementById('win-score-section');
  const rallyRuleSection = document.getElementById('rally-rule-section');
  const touchMoveHint = document.querySelector('.touch-move-hint');
  const charPickerPanel = document.getElementById('char-picker-panel');
  const charSummary = document.getElementById('char-summary');
  const btnToggleChars = document.getElementById('btn-toggle-chars');
  const btnRandomChar = document.getElementById('btn-random-char');
  const arenaPickerPanel = document.getElementById('arena-picker-panel');
  const arenaSummary = document.getElementById('arena-summary');
  const btnRandomArena = document.getElementById('btn-random-arena');
  const btnToggleArenas = document.getElementById('btn-toggle-arenas');
  const ballPickerPanel = document.getElementById('ball-picker-panel');
  const ballSummary = document.getElementById('ball-summary');
  const btnRandomBall = document.getElementById('btn-random-ball');
  const btnToggleBalls = document.getElementById('btn-toggle-balls');
  const charFilterRow = document.getElementById('char-filter-row');
  const charGrid = document.getElementById('char-grid');
  const charComboPreview = document.getElementById('char-combo-preview');
  const arenaGrid = document.getElementById('arena-grid');
  const ballGrid = document.getElementById('ball-grid');

  const overTitle = document.getElementById('over-title');
  const overReason = document.getElementById('over-reason');
  const overScore = document.getElementById('over-score');

  // Settings controls
  const chkBgm = document.getElementById('chk-bgm');
  const rngBgm = document.getElementById('rng-bgm');
  const chkSfx = document.getElementById('chk-sfx');
  const rngSfx = document.getElementById('rng-sfx');
  const btnHandRight = document.getElementById('btn-hand-right');
  const btnHandLeft = document.getElementById('btn-hand-left');
  const rngTouchScale = document.getElementById('rng-touch-scale');
  const rngTouchOpacity = document.getElementById('rng-touch-opacity');
  const btnGfxHigh = document.getElementById('btn-gfx-high');
  const btnGfxLow = document.getElementById('btn-gfx-low');
  const chkBgFx = document.getElementById('chk-bg-fx');

  const modeTabs = Array.from(document.querySelectorAll('[data-mode]'));
  const diffTabs = Array.from(document.querySelectorAll('[data-diff]'));
  const scorePills = Array.from(document.querySelectorAll('[data-win-score]'));
  const rallyRuleTabs = Array.from(document.querySelectorAll('[data-rally-rule]'));
  const charSideTabs = Array.from(document.querySelectorAll('[data-char-side]'));

  const cfg = { ...initialSettings };
  let editingSide = 'left';
  let activeGroup = 'all';
  let charsExpanded = false;
  let arenasExpanded = false;
  let ballsExpanded = false;
  let settingsOpen = false;
  let howtoOpen = false;
  let rotateDismissed = false;
  let rotateTimer = null;
  let moveHintDismissed = false;
  let moveHintTimer = null;
  let p2pReady = false;
  let p2pRole = null;
  let koTriggered = false;
  let overModalReady = false;
  let koTimer = null;
  const KO_DURATION_MS = 1850;

  function cancelKoSequence() {
    if (koTimer) {
      clearTimeout(koTimer);
      koTimer = null;
    }
    koTriggered = false;
    overModalReady = false;
    if (koOverlay) {
      koOverlay.classList.remove('show');
      koOverlay.setAttribute('aria-hidden', 'true');
    }
  }

  const isTouchDevice = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
  let touchEnabled = isTouchDevice;

  function setText(el, next) {
    if (el && el.textContent !== next) el.textContent = next;
  }

  function setDisplay(el, next) {
    if (el && el.style.display !== next) el.style.display = next;
  }

  function setButtonParts(btn, icon, label) {
    const iconEl = btn.querySelector('.btn-icon');
    const labelEl = btn.querySelector('.btn-label');
    if (iconEl && iconEl.textContent !== icon) iconEl.textContent = icon;
    if (labelEl && labelEl.textContent !== label) labelEl.textContent = label;
    if (btn.getAttribute('aria-label') !== label) btn.setAttribute('aria-label', label);
    if (btn.title !== label) btn.title = label;
  }

  function syncModeDiffScoreUI() {
    modeTabs.forEach((b) => b.classList.toggle('active', b.dataset.mode === cfg.mode));
    diffTabs.forEach((b) => b.classList.toggle('active', b.dataset.diff === cfg.difficulty));
    scorePills.forEach((b) => b.classList.toggle('active', Number(b.dataset.winScore) === cfg.winScore));
    rallyRuleTabs.forEach((b) => b.classList.toggle('active', b.dataset.rallyRule === cfg.rallyRule));

    const isPractice = cfg.mode === 'practice';
    const isContinuous = cfg.rallyRule === 'continuous';
    const isAi = cfg.mode === 'ai';
    const is2v2 = cfg.mode === 'p2p2v2';
    const isOnline = cfg.mode === 'p2p' || is2v2;
    if (rallyRuleSection) rallyRuleSection.classList.toggle('dimmed', false);
    rallyRuleTabs.forEach((b) => { b.disabled = false; });
    scoreSection.classList.toggle('dimmed', isPractice || isContinuous);
    scorePills.forEach((b) => { b.disabled = isPractice || isContinuous; });
    aiDiffSection.classList.toggle('dimmed', !(isAi || is2v2));
    diffTabs.forEach((b) => { b.disabled = !(isAi || is2v2); });
    p2pPanel.classList.toggle('hidden', !isOnline);

    if (charSideTabs[0] && charSideTabs[1]) {
      charSideTabs[0].textContent = is2v2 ? 'P1 (Chủ phòng)' : 'P1 (Trái)';
      charSideTabs[1].textContent = is2v2 ? 'P2 (Đồng đội)' : 'P2 / Máy (Phải)';
    }

    if (isOnline) {
      btnStart.disabled = !(p2pRole === 'host' && p2pReady);
      btnStart.textContent = p2pRole === 'guest'
        ? 'ĐANG CHỜ CHỦ PHÒNG...'
        : (p2pReady ? (is2v2 ? 'BẮT ĐẦU 2vs2!' : 'BẮT ĐẦU TRẬN ĐẤU!') : 'TẠO HOẶC VÀO PHÒNG TRƯỚC');
    } else {
      btnStart.disabled = false;
      btnStart.textContent = 'BẮT ĐẦU TRẬN ĐẤU!';
    }
  }

  function renderCharacterFilters() {
    charFilterRow.textContent = '';
    CHARACTER_GROUPS.forEach((grp) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mini-tab' + (grp.id === activeGroup ? ' active' : '');
      btn.textContent = grp.label;
      btn.addEventListener('click', () => {
        activeGroup = grp.id;
        renderCharacterFilters();
        renderCharacterGrid();
      });
      charFilterRow.appendChild(btn);
    });
  }

  function getActiveCharSlotKey() {
    if (cfg.mode === 'p2p2v2') {
      return editingSide === 'left' ? 'leftCharId' : 'left2CharId';
    }
    return editingSide === 'left' ? 'leftCharId' : 'rightCharId';
  }

  function renderCharacterGrid() {
    charGrid.textContent = '';
    const slotKey = getActiveCharSlotKey();
    const selectedId = cfg[slotKey];
    const list = activeGroup === 'all'
      ? CHARACTERS
      : CHARACTERS.filter((c) => c.group === activeGroup);

    list.forEach((c) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'char-card' + (c.id === selectedId ? ' selected' : '');
      card.dataset.charId = c.id;

      const dot = document.createElement('div');
      dot.className = 'char-dot';
      dot.style.background = c.palette.hex;
      dot.textContent = c.badge;

      const nm = document.createElement('div');
      nm.className = 'char-name';
      nm.textContent = c.name;

      card.append(dot, nm);
      card.addEventListener('click', () => {
        cfg[getActiveCharSlotKey()] = c.id;
        renderCharacterGrid();
        updateComboPreview();
        handlers.onLoadoutPreview(cfg);
      });
      charGrid.appendChild(card);
    });
    updateComboPreview();
  }

  function pickRandomId(items, excludeIds = []) {
    const pool = items.filter((item) => !excludeIds.includes(item.id));
    const source = pool.length > 0 ? pool : items;
    return source[Math.floor(Math.random() * source.length)].id;
  }

  function syncCharPickerVisibility() {
    if (charPickerPanel) {
      charPickerPanel.classList.toggle('hidden', !charsExpanded);
    }
    if (btnToggleChars) {
      btnToggleChars.textContent = charsExpanded ? '👤 Ẩn nhân vật ▴' : '👤 Chọn nhân vật ▾';
      btnToggleChars.setAttribute('aria-expanded', String(charsExpanded));
      btnToggleChars.classList.toggle('active', charsExpanded);
    }
  }

  function updateComboPreview() {
    const ch = getCharacterById(cfg[getActiveCharSlotKey()]);
    const is2v2 = cfg.mode === 'p2p2v2';
    const sideLabel = is2v2
      ? (editingSide === 'left' ? 'P1' : 'P2')
      : (editingSide === 'left' ? 'P1' : 'P2/AI');
    charComboPreview.textContent = `${sideLabel}: ${ch.badge} ${ch.name} • Tuyệt chiêu SPIKE: ${ch.combo.name}`;
    if (charSummary) {
      const leftChar = getCharacterById(cfg.leftCharId);
      if (is2v2) {
        const left2Char = getCharacterById(cfg.left2CharId || 'robo_blue');
        charSummary.textContent = `Đội bạn — P1: ${leftChar.badge} ${leftChar.name} • P2: ${left2Char.badge} ${left2Char.name} vs 2 Máy`;
      } else {
        const rightChar = getCharacterById(cfg.rightCharId);
        charSummary.textContent = `P1: ${leftChar.badge} ${leftChar.name}  •  P2/Máy: ${rightChar.badge} ${rightChar.name}`;
      }
    }
  }

  function randomizeCharacters() {
    const is2v2 = cfg.mode === 'p2p2v2';
    const isOnline = cfg.mode === 'p2p' || is2v2;
    if (isOnline && p2pRole === 'guest') {
      if (is2v2) cfg.left2CharId = pickRandomId(CHARACTERS, [cfg.left2CharId, cfg.leftCharId]);
      else cfg.rightCharId = pickRandomId(CHARACTERS, [cfg.rightCharId]);
    } else if (isOnline && p2pRole === 'host') {
      cfg.leftCharId = pickRandomId(CHARACTERS, [cfg.leftCharId]);
    } else if (charsExpanded) {
      const slot = getActiveCharSlotKey();
      cfg[slot] = pickRandomId(CHARACTERS, [cfg[slot]]);
    } else if (is2v2) {
      cfg.leftCharId = pickRandomId(CHARACTERS, [cfg.leftCharId]);
      cfg.left2CharId = pickRandomId(CHARACTERS, [cfg.left2CharId, cfg.leftCharId]);
      cfg.rightCharId = pickRandomId(CHARACTERS, [cfg.rightCharId]);
      cfg.right2CharId = pickRandomId(CHARACTERS, [cfg.right2CharId, cfg.rightCharId]);
    } else {
      cfg.leftCharId = pickRandomId(CHARACTERS, [cfg.leftCharId]);
      cfg.rightCharId = pickRandomId(CHARACTERS, [cfg.rightCharId, cfg.leftCharId]);
    }
    renderCharacterGrid();
  }

  function syncArenaPickerVisibility() {
    if (arenaPickerPanel) {
      arenaPickerPanel.classList.toggle('hidden', !arenasExpanded);
    }
    if (btnToggleArenas) {
      btnToggleArenas.textContent = arenasExpanded ? '🏟️ Ẩn sân ▴' : '🏟️ Chọn sân ▾';
      btnToggleArenas.setAttribute('aria-expanded', String(arenasExpanded));
      btnToggleArenas.classList.toggle('active', arenasExpanded);
    }
  }

  function syncBallPickerVisibility() {
    if (ballPickerPanel) {
      ballPickerPanel.classList.toggle('hidden', !ballsExpanded);
    }
    if (btnToggleBalls) {
      btnToggleBalls.textContent = ballsExpanded ? '🏐 Ẩn bóng ▴' : '🏐 Chọn bóng ▾';
      btnToggleBalls.setAttribute('aria-expanded', String(ballsExpanded));
      btnToggleBalls.classList.toggle('active', ballsExpanded);
    }
  }

  function renderSwatchGrid(container, items, selectedId, onPick) {
    container.textContent = '';
    items.forEach((item) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'swatch-btn' + (item.id === selectedId ? ' active' : '');
      btn.dataset.itemId = item.id;

      const dot = document.createElement('span');
      dot.className = 'swatch-dot';
      dot.style.background = item.swatch;

      const txt = document.createElement('span');
      txt.textContent = item.name;

      btn.append(dot, txt);
      btn.addEventListener('click', () => {
        onPick(item.id);
      });
      container.appendChild(btn);
    });
  }

  function renderArenaAndBallGrids() {
    const isRandomArena = cfg.arenaId === 'random';
    renderSwatchGrid(arenaGrid, ARENAS, isRandomArena ? '' : cfg.arenaId, (id) => {
      cfg.arenaId = id;
      renderArenaAndBallGrids();
      handlers.onLoadoutPreview(cfg);
    });
    if (btnRandomArena) {
      btnRandomArena.classList.toggle('active', isRandomArena);
    }
    if (arenaSummary) {
      arenaSummary.textContent = isRandomArena
        ? '🎲 Sân ngẫu nhiên (tự đổi mỗi trận)'
        : `🏟️ ${getArenaById(cfg.arenaId).name}`;
    }
    renderSwatchGrid(ballGrid, BALLS, cfg.ballId, (id) => {
      cfg.ballId = id;
      renderArenaAndBallGrids();
      handlers.onLoadoutPreview(cfg);
    });
    if (ballSummary) {
      ballSummary.textContent = `🏐 ${getBallById(cfg.ballId).name}`;
    }
  }

  function syncSettingsUI() {
    chkBgm.checked = cfg.bgmEnabled;
    rngBgm.value = String(cfg.bgmVolume);
    chkSfx.checked = cfg.sfxEnabled;
    rngSfx.value = String(cfg.sfxVolume);
    btnHandRight.classList.toggle('active', cfg.touchHandedness === 'right');
    btnHandLeft.classList.toggle('active', cfg.touchHandedness === 'left');
    rngTouchScale.value = String(cfg.touchScale);
    rngTouchOpacity.value = String(cfg.touchOpacity);
    btnGfxHigh.classList.toggle('active', cfg.graphicsQuality === 'high');
    btnGfxLow.classList.toggle('active', cfg.graphicsQuality === 'low');
    chkBgFx.checked = cfg.bgEffectsEnabled;

    const allMuted = !cfg.bgmEnabled && !cfg.sfxEnabled;
    setButtonParts(btnSound, allMuted ? '🔇' : '🔊', allMuted ? 'Tắt tiếng' : 'Âm thanh');
  }

  function emitSettingsChange(partial) {
    Object.assign(cfg, partial);
    syncSettingsUI();
    handlers.onSettingsChange(cfg);
  }

  // Event bindings
  modeTabs.forEach((b) => b.addEventListener('click', () => {
    cfg.mode = b.dataset.mode;
    syncModeDiffScoreUI();
    renderCharacterGrid();
    handlers.onSettingsChange({ mode: cfg.mode });
  }));

  diffTabs.forEach((b) => b.addEventListener('click', () => {
    cfg.difficulty = b.dataset.diff;
    syncModeDiffScoreUI();
    handlers.onLoadoutPreview(cfg);
  }));

  scorePills.forEach((b) => b.addEventListener('click', () => {
    cfg.winScore = Number(b.dataset.winScore);
    syncModeDiffScoreUI();
    handlers.onSettingsChange({ winScore: cfg.winScore });
  }));

  rallyRuleTabs.forEach((b) => b.addEventListener('click', () => {
    cfg.rallyRule = b.dataset.rallyRule === 'continuous' ? 'continuous' : 'classic';
    if (cfg.mode === 'practice') {
      cfg.mode = 'ai';
    }
    syncModeDiffScoreUI();
    handlers.onSettingsChange({ mode: cfg.mode, rallyRule: cfg.rallyRule });
    handlers.onLoadoutPreview(cfg);
  }));

  charSideTabs.forEach((b) => b.addEventListener('click', () => {
    editingSide = b.dataset.charSide;
    charSideTabs.forEach((x) => x.classList.toggle('active', x.dataset.charSide === editingSide));
    renderCharacterGrid();
  }));

  btnStart.addEventListener('click', () => {
    if (!cfg.skipHowToPlay && howtoOverlay) {
      howtoOpen = true;
      if (chkSkipHowto) chkSkipHowto.checked = false;
      howtoOverlay.classList.remove('hidden');
      return;
    }
    handlers.onStart(cfg);
  });

  if (btnHowtoGo) {
    btnHowtoGo.addEventListener('click', () => {
      howtoOpen = false;
      if (howtoOverlay) howtoOverlay.classList.add('hidden');
      if (chkSkipHowto && chkSkipHowto.checked) {
        emitSettingsChange({ skipHowToPlay: true });
      }
      handlers.onStart(cfg);
    });
  }

  if (btnHomeTop) btnHomeTop.addEventListener('click', () => handlers.onOpenMenu());
  btnPause.addEventListener('click', () => handlers.onTogglePause());
  btnResume.addEventListener('click', () => handlers.onTogglePause(false));
  btnRestart.addEventListener('click', () => handlers.onRestart());
  btnPauseRestart.addEventListener('click', () => handlers.onRestart());
  btnOverRestart.addEventListener('click', () => handlers.onRestart());
  btnPauseMode.addEventListener('click', () => handlers.onOpenMenu());
  btnOverMode.addEventListener('click', () => handlers.onOpenMenu());
  btnResetBall.addEventListener('click', () => handlers.onResetPracticeBall());
  btnPracticeCombo.addEventListener('click', () => handlers.onFillPracticeCombo());

  btnTouchToggle.addEventListener('click', () => {
    touchEnabled = !touchEnabled;
    const inPlay = menuOverlay.classList.contains('hidden') &&
      pauseOverlay.classList.contains('hidden') &&
      gameoverOverlay.classList.contains('hidden') &&
      !koTriggered && !settingsOpen && !howtoOpen;
    touchControls.classList.toggle('active', touchEnabled && inPlay);
    setButtonParts(btnTouchToggle, '🎮', touchEnabled ? 'Ẩn nút' : 'Nút cảm ứng');
    if (handlers.onTouchToggle) handlers.onTouchToggle(touchEnabled);
  });

  btnSound.addEventListener('click', () => {
    const anyOn = cfg.bgmEnabled || cfg.sfxEnabled;
    emitSettingsChange({ bgmEnabled: !anyOn, sfxEnabled: !anyOn });
  });

  function openSettings() {
    settingsOpen = true;
    settingsOverlay.classList.remove('hidden');
  }

  function closeSettings() {
    settingsOpen = false;
    settingsOverlay.classList.add('hidden');
  }

  btnOpenSettingsMenu.addEventListener('click', openSettings);
  btnOpenSettingsPause.addEventListener('click', openSettings);
  btnSettingsClose.addEventListener('click', closeSettings);

  chkBgm.addEventListener('change', () => emitSettingsChange({ bgmEnabled: chkBgm.checked }));
  rngBgm.addEventListener('input', () => emitSettingsChange({ bgmVolume: Number(rngBgm.value) }));
  chkSfx.addEventListener('change', () => emitSettingsChange({ sfxEnabled: chkSfx.checked }));
  rngSfx.addEventListener('input', () => emitSettingsChange({ sfxVolume: Number(rngSfx.value) }));
  btnHandRight.addEventListener('click', () => emitSettingsChange({ touchHandedness: 'right' }));
  btnHandLeft.addEventListener('click', () => emitSettingsChange({ touchHandedness: 'left' }));
  rngTouchScale.addEventListener('input', () => emitSettingsChange({ touchScale: Number(rngTouchScale.value) }));
  rngTouchOpacity.addEventListener('input', () => emitSettingsChange({ touchOpacity: Number(rngTouchOpacity.value) }));
  btnGfxHigh.addEventListener('click', () => emitSettingsChange({ graphicsQuality: 'high' }));
  btnGfxLow.addEventListener('click', () => emitSettingsChange({ graphicsQuality: 'low' }));
  chkBgFx.addEventListener('change', () => emitSettingsChange({ bgEffectsEnabled: chkBgFx.checked }));

  btnDismissRotate.addEventListener('click', () => {
    rotateDismissed = true;
    if (rotateTimer) {
      clearTimeout(rotateTimer);
      rotateTimer = null;
    }
    rotateHint.classList.remove('show');
  });

  btnP2pCreate.addEventListener('click', () => {
    if (handlers.onP2pCreate) handlers.onP2pCreate(cfg);
  });

  btnP2pCopy.addEventListener('click', () => {
    if (handlers.onP2pCopy) handlers.onP2pCopy();
  });

  if (btnP2pCopyCode) {
    btnP2pCopyCode.addEventListener('click', () => {
      if (handlers.onP2pCopyCode) handlers.onP2pCopyCode(p2pCodeInput.value);
    });
  }

  btnP2pJoin.addEventListener('click', () => {
    const guestChar = cfg.mode === 'p2p2v2' ? cfg.left2CharId : cfg.rightCharId;
    if (handlers.onP2pJoin) handlers.onP2pJoin(p2pCodeInput.value, guestChar, cfg.mode);
  });

  if (btnToggleChars) {
    btnToggleChars.addEventListener('click', () => {
      charsExpanded = !charsExpanded;
      syncCharPickerVisibility();
    });
  }

  if (btnRandomChar) {
    btnRandomChar.addEventListener('click', () => {
      randomizeCharacters();
      handlers.onLoadoutPreview(cfg);
    });
  }

  if (btnRandomArena) {
    btnRandomArena.addEventListener('click', () => {
      cfg.arenaId = 'random';
      renderArenaAndBallGrids();
      handlers.onLoadoutPreview(cfg);
    });
  }

  if (btnToggleArenas) {
    btnToggleArenas.addEventListener('click', () => {
      arenasExpanded = !arenasExpanded;
      syncArenaPickerVisibility();
    });
  }

  if (btnRandomBall) {
    btnRandomBall.addEventListener('click', () => {
      cfg.ballId = pickRandomId(BALLS, [cfg.ballId]);
      renderArenaAndBallGrids();
      handlers.onLoadoutPreview(cfg);
    });
  }

  if (btnToggleBalls) {
    btnToggleBalls.addEventListener('click', () => {
      ballsExpanded = !ballsExpanded;
      syncBallPickerVisibility();
    });
  }

  syncModeDiffScoreUI();
  renderCharacterFilters();
  renderCharacterGrid();
  syncCharPickerVisibility();
  renderArenaAndBallGrids();
  syncArenaPickerVisibility();
  syncBallPickerVisibility();
  syncSettingsUI();

  return {
    getCurrentSettings() {
      return { ...cfg };
    },
    isSettingsOpen() {
      return settingsOpen;
    },
    closeSettings,
    isHowtoOpen() {
      return howtoOpen;
    },
    closeHowto() {
      howtoOpen = false;
      if (howtoOverlay) howtoOverlay.classList.add('hidden');
    },
    selectMode(mode) {
      cfg.mode = mode;
      syncModeDiffScoreUI();
    },
    setP2pRoomCode(code) {
      p2pCodeInput.value = code || '';
      btnP2pCopy.disabled = !code;
      if (btnP2pCopyCode) btnP2pCopyCode.disabled = !code;
    },
    setP2pStatus(text, { role = null, isReady = false, roomCode = '' } = {}) {
      p2pStatusEl.textContent = text;
      p2pRole = role;
      p2pReady = isReady;
      if (roomCode) {
        p2pCodeInput.value = roomCode;
        btnP2pCopy.disabled = role !== 'host';
        if (btnP2pCopyCode) btnP2pCopyCode.disabled = false;
      }
      syncModeDiffScoreUI();
    },
    syncGuestLoadout(loadout) {
      if (!loadout) return;
      Object.assign(cfg, loadout);
      syncModeDiffScoreUI();
      renderCharacterGrid();
      renderArenaAndBallGrids();
    },
    updateFromMatch(matchState) {
      const inMenu = matchState.phase === 'menu';
      const inPause = !inMenu && matchState.paused && matchState.phase !== 'match_over';
      const inOver = matchState.phase === 'match_over';
      const inGameplay = !inMenu && !inPause && !inOver && !settingsOpen && !howtoOpen;

      const cLeft = getCharacterById(matchState.leftCharId);
      const cRight = getCharacterById(matchState.rightCharId);

      if (!inOver) {
        cancelKoSequence();
      } else if (!koTriggered) {
        koTriggered = true;
        overModalReady = false;
        const koWinText = matchState.winner === 'draw'
          ? '🤝 HÒA NHAU!'
          : matchState.winner === 'left'
            ? `🏆 ${cLeft.badge} ${cLeft.name} CHIẾN THẮNG!`
            : (matchState.mode === 'ai' ? `🤖 ${cRight.name} (AI) CHIẾN THẮNG!` : `🏆 ${cRight.badge} ${cRight.name} CHIẾN THẮNG!`);
        setText(koTitle, matchState.winner === 'draw' ? 'HẾT GIỜ!' : 'K.O.!');
        setText(koSub, koWinText);
        if (koOverlay) {
          koOverlay.classList.remove('show');
          void koOverlay.offsetWidth;
          koOverlay.classList.add('show');
          koOverlay.setAttribute('aria-hidden', 'false');
        }
        koTimer = setTimeout(() => {
          koTimer = null;
          overModalReady = true;
          if (koOverlay) {
            koOverlay.classList.remove('show');
            koOverlay.setAttribute('aria-hidden', 'true');
          }
          gameoverOverlay.classList.remove('hidden');
        }, KO_DURATION_MS);
      }

      menuOverlay.classList.toggle('hidden', !inMenu);
      pauseOverlay.classList.toggle('hidden', !inPause);
      gameoverOverlay.classList.toggle('hidden', !(inOver && overModalReady));

      const isPractice = matchState.mode === 'practice';
      setDisplay(btnHomeTop, inMenu ? 'none' : 'inline-flex');
      setDisplay(btnResetBall, (!inMenu && isPractice) ? 'inline-flex' : 'none');
      setDisplay(btnPracticeCombo, (!inMenu && isPractice) ? 'inline-flex' : 'none');
      setDisplay(btnPause, inMenu ? 'none' : 'inline-flex');
      setDisplay(btnRestart, inMenu ? 'none' : 'inline-flex');
      setDisplay(scoreGroup, inMenu ? 'none' : 'flex');

      comboBarLeft.classList.toggle('show', !inMenu);
      comboBarRight.classList.toggle('show', !inMenu);

      const is2v2 = matchState.mode === 'p2p2v2';
      const isContinuous = !isPractice && matchState.rallyRule === 'continuous';
      if (isPractice) {
        setText(hudScoreLeft, `R${matchState.rallyCount}`);
        setText(hudScoreRight, `Max ${matchState.bestRally}`);
        setText(hudModeBadge, 'CHẾ ĐỘ LUYỆN TẬP');
      } else {
        setText(hudScoreLeft, String(matchState.scores.left));
        setText(hudScoreRight, String(matchState.scores.right));
        const diffLabel = matchState.difficulty === 'easy' ? 'Dễ' : matchState.difficulty === 'hard' ? 'Khó' : 'Vừa';
        const modeLabel = matchState.mode === 'ai'
          ? `1P vs AI (${diffLabel})`
          : (is2v2 ? `Online 2vs2 (${diffLabel})` : 'Online 1v1');
        setText(hudModeBadge, isContinuous ? `${modeLabel} • Liên tục` : `${modeLabel} • ${matchState.winScore} điểm`);
      }

      const displaySec = isContinuous
        ? Math.max(0, Math.ceil((matchState.continuousDuration || 90) - (matchState.matchTime || 0)))
        : Math.max(0, Math.floor(matchState.matchTime || 0));
      const mm = String(Math.floor(displaySec / 60)).padStart(2, '0');
      const ss = String(displaySec % 60).padStart(2, '0');
      setText(hudTimer, `⏱ ${mm}:${ss}`);

      // Individual SPIKE Energy Bars
      const cLeft2 = getCharacterById(matchState.left2CharId || 'robo_blue');
      const rightBarChar = is2v2 ? cLeft2 : cRight;
      const rightBarKey = is2v2 ? 'left2' : 'right';

      const eLeft = matchState.comboEnergy.left || 0;
      const eRightBar = matchState.comboEnergy[rightBarKey] || 0;
      const chLeft = (matchState.comboCharged.left || 0) > 0;
      const chRightBar = (matchState.comboCharged[rightBarKey] || 0) > 0;

      setText(hudP1Name, is2v2 ? `P1 ${cLeft.badge} ${cLeft.name}` : `${cLeft.badge} ${cLeft.name}`);
      setText(hudP2Name, is2v2 ? `P2 ${rightBarChar.badge} ${rightBarChar.name}` : `${rightBarChar.badge} ${rightBarChar.name}`);
      setText(hudP1Energy, chLeft ? 'ĐANG BẬT!' : `${eLeft}/${COMBO_MAX_ENERGY}`);
      setText(hudP2Energy, chRightBar ? 'ĐANG BẬT!' : `${eRightBar}/${COMBO_MAX_ENERGY}`);
      const wLeft = `${(eLeft / COMBO_MAX_ENERGY) * 100}%`;
      const wRight = `${(eRightBar / COMBO_MAX_ENERGY) * 100}%`;
      if (hudP1Fill.style.width !== wLeft) hudP1Fill.style.width = wLeft;
      if (hudP2Fill.style.width !== wRight) hudP2Fill.style.width = wRight;
      comboBarLeft.classList.toggle('ready', eLeft >= COMBO_MAX_ENERGY || chLeft);
      comboBarRight.classList.toggle('ready', eRightBar >= COMBO_MAX_ENERGY || chRightBar);

      // Merged ĐÁNH / SPIKE touch button: show SPIKE + glow at 10/10, regular ĐÁNH + charge meter otherwise
      const localEnergyKey = (p2pRole === 'guest') ? (is2v2 ? 'left2' : 'right') : 'left';
      const localEnergy = matchState.comboEnergy[localEnergyKey] || 0;
      const localCharged = (matchState.comboCharged[localEnergyKey] || 0) > 0;
      if (btnTouchAction) {
        syncActionButtonSpikeUi(btnTouchAction, {
          energy: localEnergy,
          maxEnergy: COMBO_MAX_ENERGY,
          charged: localCharged
        });
      }

      // AFK warning banner
      const afkLeft = matchState.afk.left;
      const afkLeft2 = matchState.afk.left2 || { warned: false, timer: 0 };
      const afkRight = matchState.afk.right;
      if (!isPractice && matchState.phase === 'playing' && (afkLeft.warned || afkLeft2.warned || afkRight.warned)) {
        const activeSide = afkLeft.warned ? afkLeft : (afkLeft2.warned ? afkLeft2 : afkRight);
        const who = afkLeft.warned ? 'Người 1' : 'Người 2';
        const secs = Math.max(1, Math.ceil(AFK_FORFEIT_SECONDS - activeSide.timer));
        setText(afkBanner, `⚠️ ${who} không thao tác! Thua sau ${secs}s`);
        afkBanner.classList.add('show');
      } else {
        afkBanner.classList.remove('show');
      }

      // Phase Banner
      if (matchState.phase === 'serve_ready') {
        setText(hudPhaseBanner, matchState.serveSide === 'left'
          ? 'GIAO BÓNG — BÊN TRÁI'
          : 'GIAO BÓNG — BÊN PHẢI');
        hudPhaseBanner.classList.add('show');
      } else if (matchState.phase === 'point_scored') {
        setText(hudPhaseBanner, 'GHI ĐIỂM!');
        hudPhaseBanner.classList.add('show');
      } else {
        hudPhaseBanner.classList.remove('show');
      }

      // Portrait Rotate Hint: show for 5 seconds only, then auto-dismiss cleanly
      const isNarrowPortrait = window.innerWidth < 600 && window.innerHeight > window.innerWidth;
      const shouldShowRotate = (isTouchDevice || touchEnabled) && isNarrowPortrait && !rotateDismissed && inGameplay;
      rotateHint.classList.toggle('show', shouldShowRotate);
      if (shouldShowRotate && !rotateTimer) {
        rotateTimer = setTimeout(() => {
          rotateDismissed = true;
          rotateHint.classList.remove('show');
          rotateTimer = null;
        }, 5000);
      } else if (!shouldShowRotate && rotateTimer && !inGameplay) {
        clearTimeout(rotateTimer);
        rotateTimer = null;
      }

      // Touch move hint: show for 10 seconds only, then hide cleanly
      if (touchMoveHint) {
        const shouldShowMoveHint = touchEnabled && inGameplay && !moveHintDismissed;
        touchMoveHint.classList.toggle('fade-out', !shouldShowMoveHint);
        if (shouldShowMoveHint && !moveHintTimer) {
          moveHintTimer = setTimeout(() => {
            moveHintDismissed = true;
            touchMoveHint.classList.add('fade-out');
            moveHintTimer = null;
          }, 10000);
        } else if (!inGameplay && moveHintTimer) {
          clearTimeout(moveHintTimer);
          moveHintTimer = null;
        }
      }

      if (inOver) {
        setText(overBadge, matchState.winner === 'draw' ? '🤝 HÒA NHAU!' : '🏆 K.O. CHIẾN THẮNG!');
        const winText = matchState.winner === 'draw'
          ? 'TRẬN ĐẤU HÒA!'
          : matchState.winner === 'left'
            ? (is2v2 ? `🏆 ĐỘI BẠN (2vs2) CHIẾN THẮNG!` : `🏆 ${cLeft.badge} ${cLeft.name} CHIẾN THẮNG!`)
            : (is2v2 ? `🤖 ĐỘI MÁY AI (2vs2) CHIẾN THẮNG!` : (matchState.mode === 'ai' ? `🤖 ${cRight.name} (AI) CHIẾN THẮNG!` : `🏆 ${cRight.badge} ${cRight.name} CHIẾN THẮNG!`));
        setText(overTitle, winText);
        setText(overReason, matchState.winReason === 'afk'
          ? 'Thắng do đối thủ không thao tác trong 10 giây (AFK)'
          : (matchState.winReason === 'time'
            ? `Hết thời gian ${matchState.continuousDuration || 90} giây`
            : (matchState.winReason === 'time_draw'
              ? `Hết thời gian ${matchState.continuousDuration || 90} giây • Tỷ số hòa`
              : `Đạt mục tiêu ${matchState.winScore} điểm`)));
        setText(overScore, `Tỷ số: ${matchState.scores.left} - ${matchState.scores.right} • Chuỗi dài nhất: ${matchState.bestRally}`);
      }

      touchControls.classList.toggle('active', touchEnabled && inGameplay);
      setButtonParts(btnTouchToggle, '🎮', touchEnabled ? 'Ẩn nút' : 'Nút cảm ứng');
    }
  };
}
