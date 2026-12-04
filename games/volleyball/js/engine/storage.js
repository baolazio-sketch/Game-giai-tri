import {
  STORAGE_KEY,
  WIN_SCORE_OPTIONS,
  DEFAULT_WIN_SCORE,
  AI_DIFFICULTIES,
  DEFAULT_AI_DIFFICULTY
} from '../config.js';
import { CHARACTERS } from '../content/characters.js';
import { ARENAS } from '../content/arenas.js';
import { BALLS } from '../content/balls.js';

export const DEFAULT_SETTINGS = Object.freeze({
  mode: 'ai',
  difficulty: DEFAULT_AI_DIFFICULTY,
  winScore: DEFAULT_WIN_SCORE,
  leftCharId: 'sparky',
  left2CharId: 'robo_blue',
  rightCharId: 'blaze',
  right2CharId: 'snow_bear',
  arenaId: 'random',
  ballId: 'cartoon',
  bgmEnabled: true,
  bgmVolume: 0.45,
  sfxEnabled: true,
  sfxVolume: 0.80,
  graphicsQuality: 'high',
  bgEffectsEnabled: true,
  touchHandedness: 'right',
  touchScale: 1.0,
  touchOpacity: 0.85,
  skipHowToPlay: false,
  rallyRule: 'classic'
});

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function validId(list, id, fallback) {
  return list.some((item) => item.id === id) ? id : fallback;
}

export function sanitizeSettings(raw) {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const mode = ['practice', 'ai', 'p2p', 'p2p2v2'].includes(src.mode) ? src.mode : DEFAULT_SETTINGS.mode;
  const difficulty = AI_DIFFICULTIES.includes(src.difficulty) ? src.difficulty : DEFAULT_SETTINGS.difficulty;
  const winScore = WIN_SCORE_OPTIONS.includes(Number(src.winScore)) ? Number(src.winScore) : DEFAULT_SETTINGS.winScore;
  const rallyRule = src.rallyRule === 'continuous' ? 'continuous' : 'classic';

  return {
    mode,
    difficulty,
    winScore,
    rallyRule,
    leftCharId: validId(CHARACTERS, src.leftCharId, DEFAULT_SETTINGS.leftCharId),
    left2CharId: validId(CHARACTERS, src.left2CharId, DEFAULT_SETTINGS.left2CharId),
    rightCharId: validId(CHARACTERS, src.rightCharId, DEFAULT_SETTINGS.rightCharId),
    right2CharId: validId(CHARACTERS, src.right2CharId, DEFAULT_SETTINGS.right2CharId),
    arenaId: src.arenaId === 'random' ? 'random' : validId(ARENAS, src.arenaId, DEFAULT_SETTINGS.arenaId),
    ballId: validId(BALLS, src.ballId, DEFAULT_SETTINGS.ballId),
    bgmEnabled: typeof src.bgmEnabled === 'boolean' ? src.bgmEnabled : DEFAULT_SETTINGS.bgmEnabled,
    bgmVolume: Number.isFinite(Number(src.bgmVolume)) ? clamp(Number(src.bgmVolume), 0, 1) : DEFAULT_SETTINGS.bgmVolume,
    sfxEnabled: typeof src.sfxEnabled === 'boolean' ? src.sfxEnabled : DEFAULT_SETTINGS.sfxEnabled,
    sfxVolume: Number.isFinite(Number(src.sfxVolume)) ? clamp(Number(src.sfxVolume), 0, 1) : DEFAULT_SETTINGS.sfxVolume,
    graphicsQuality: src.graphicsQuality === 'low' ? 'low' : 'high',
    bgEffectsEnabled: typeof src.bgEffectsEnabled === 'boolean' ? src.bgEffectsEnabled : DEFAULT_SETTINGS.bgEffectsEnabled,
    touchHandedness: src.touchHandedness === 'left' ? 'left' : 'right',
    touchScale: Number.isFinite(Number(src.touchScale)) ? clamp(Number(src.touchScale), 0.8, 1.25) : DEFAULT_SETTINGS.touchScale,
    touchOpacity: Number.isFinite(Number(src.touchOpacity)) ? clamp(Number(src.touchOpacity), 0.4, 1.0) : DEFAULT_SETTINGS.touchOpacity,
    skipHowToPlay: typeof src.skipHowToPlay === 'boolean' ? src.skipHowToPlay : DEFAULT_SETTINGS.skipHowToPlay
  };
}

export function loadSettings(storageObj = (typeof window !== 'undefined' ? window.localStorage : null)) {
  if (!storageObj) return { ...DEFAULT_SETTINGS };
  try {
    const rawText = storageObj.getItem(STORAGE_KEY);
    if (!rawText) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(rawText);
    return sanitizeSettings(parsed);
  } catch (_) {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(partial, storageObj = (typeof window !== 'undefined' ? window.localStorage : null)) {
  const current = loadSettings(storageObj);
  const next = sanitizeSettings({ ...current, ...partial });
  if (storageObj) {
    try {
      storageObj.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (_) {}
  }
  return next;
}
