export const CHARACTER_GROUPS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'elements', label: 'Thú Nguyên Tố' },
  { id: 'robocat', label: 'Mèo Máy & Bạn' },
  { id: 'dino', label: 'Khủng Long' }
];

export const CHARACTERS = [
  // --- Group 1: Thú Nguyên Tố (7) ---
  {
    id: 'sparky',
    name: 'Sấm Chớp',
    group: 'elements',
    groupLabel: 'Thú Nguyên Tố',
    badge: '⚡',
    palette: { body: 0xfacc15, hex: '#facc15', belly: 0xfef9c3, accent: 0xca8a04, cheek: 0xef4444, eye: 0x0f172a, accessory: 0xfde047, accessory2: 0x713f12 },
    traits: { ears: 'pointy_tip', tail: 'lightning', headProp: 'none', bodyProp: 'none', wings: false },
    combo: { name: 'Sét Xuyên Mây', archetype: 'power_drive', colorPrimary: 0xfde047, colorSecondary: 0x38bdf8, speedMul: 1.24, arcBias: 1.6, curveAmp: 0, extraGrav: 0, sfxPitch: 680 }
  },
  {
    id: 'blaze',
    name: 'Rồng Lửa',
    group: 'elements',
    groupLabel: 'Thú Nguyên Tố',
    badge: '🔥',
    palette: { body: 0xfb923c, hex: '#fb923c', belly: 0xfef3c7, accent: 0xc2410c, cheek: 0xfde047, eye: 0x0f172a, accessory: 0xef4444, accessory2: 0xfacc15 },
    traits: { ears: 'dragon_horn', tail: 'flame', headProp: 'none', bodyProp: 'none', wings: false },
    combo: { name: 'Thiên Thạch Rực', archetype: 'meteor_drop', colorPrimary: 0xf97316, colorSecondary: 0xfef08a, speedMul: 1.16, arcBias: 8.8, curveAmp: 0, extraGrav: 18, sfxPitch: 520 }
  },
  {
    id: 'bubble',
    name: 'Rùa Sóng',
    group: 'elements',
    groupLabel: 'Thú Nguyên Tố',
    badge: '💧',
    palette: { body: 0x38bdf8, hex: '#38bdf8', belly: 0xe0f2fe, accent: 0x0369a1, cheek: 0xfda4af, eye: 0x0f172a, accessory: 0x92400e, accessory2: 0xfef08a },
    traits: { ears: 'round', tail: 'curl', headProp: 'none', bodyProp: 'shell', wings: false },
    combo: { name: 'Sóng Lượn Vồng', archetype: 'wave_curve', colorPrimary: 0x38bdf8, colorSecondary: 0xa5f3fc, speedMul: 1.10, arcBias: 5.4, curveAmp: 22, extraGrav: 0, sfxPitch: 600 }
  },
  {
    id: 'sprout',
    name: 'Cáo Mầm',
    group: 'elements',
    groupLabel: 'Thú Nguyên Tố',
    badge: '🌿',
    palette: { body: 0x4ade80, hex: '#4ade80', belly: 0xdcfce7, accent: 0x15803d, cheek: 0xfb7185, eye: 0x0f172a, accessory: 0x22c55e, accessory2: 0xfef08a },
    traits: { ears: 'fox_ears', tail: 'leaf', headProp: 'leaf_bulb', bodyProp: 'none', wings: false },
    combo: { name: 'Lá Bay Đánh Lừa', archetype: 'high_feint', colorPrimary: 0x4ade80, colorSecondary: 0xfef08a, speedMul: 1.04, arcBias: 13.8, curveAmp: 0, extraGrav: 11, sfxPitch: 640 }
  },
  {
    id: 'puff',
    name: 'Mây Hồng',
    group: 'elements',
    groupLabel: 'Thú Nguyên Tố',
    badge: '🎵',
    palette: { body: 0xf472b6, hex: '#f472b6', belly: 0xfce7f3, accent: 0xbe185d, cheek: 0xfb7185, eye: 0x0f172a, accessory: 0xfbcfe8, accessory2: 0xfef08a },
    traits: { ears: 'round', tail: 'puff', headProp: 'curl', bodyProp: 'none', wings: false },
    combo: { name: 'Giai Điệu Gió', archetype: 'wave_curve', colorPrimary: 0xf472b6, colorSecondary: 0xfde047, speedMul: 1.08, arcBias: 5.8, curveAmp: 25, extraGrav: 0, sfxPitch: 760 }
  },
  {
    id: 'ghosty',
    name: 'Bóng Đêm',
    group: 'elements',
    groupLabel: 'Thú Nguyên Tố',
    badge: '👻',
    palette: { body: 0xa855f7, hex: '#a855f7', belly: 0xf3e8ff, accent: 0x6b21a8, cheek: 0xf472b6, eye: 0xfef08a, accessory: 0xc084fc, accessory2: 0xf43f5e },
    traits: { ears: 'spikes', tail: 'wispy', headProp: 'spikes', bodyProp: 'none', wings: false },
    combo: { name: 'Ảo Ảnh Chớp', archetype: 'quick_cut', colorPrimary: 0xc084fc, colorSecondary: 0xf43f5e, speedMul: 1.20, arcBias: 3.2, curveAmp: 0, extraGrav: 0, sfxPitch: 720 }
  },
  {
    id: 'frostfox',
    name: 'Cáo Tuyết',
    group: 'elements',
    groupLabel: 'Thú Nguyên Tố',
    badge: '❄️',
    palette: { body: 0xbae6fd, hex: '#bae6fd', belly: 0xffffff, accent: 0x0284c7, cheek: 0xfda4af, eye: 0x0f172a, accessory: 0xe0f2fe, accessory2: 0x38bdf8 },
    traits: { ears: 'fox_ears', tail: 'fluffy', headProp: 'crystal', bodyProp: 'none', wings: false },
    combo: { name: 'Băng Giá Cắt Gió', archetype: 'quick_cut', colorPrimary: 0x7dd3fc, colorSecondary: 0xffffff, speedMul: 1.18, arcBias: 2.8, curveAmp: 0, extraGrav: 0, sfxPitch: 820 }
  },

  // --- Group 2: Mèo Máy & Bạn (6) ---
  {
    id: 'mona',
    name: 'Mèo Máy Xanh',
    group: 'robocat',
    groupLabel: 'Mèo Máy & Bạn',
    badge: '🔔',
    palette: { body: 0x0ea5e9, hex: '#0ea5e9', belly: 0xffffff, accent: 0x0369a1, cheek: 0xf43f5e, eye: 0x0f172a, accessory: 0xfacc15, accessory2: 0xef4444 },
    traits: { ears: 'none', tail: 'ball_tip', headProp: 'none', bodyProp: 'cat_bell', wings: false },
    combo: { name: 'Túi Thần Kỳ', archetype: 'high_feint', colorPrimary: 0x38bdf8, colorSecondary: 0xfacc15, speedMul: 1.06, arcBias: 13.4, curveAmp: 0, extraGrav: 12, sfxPitch: 660 }
  },
  {
    id: 'mimi',
    name: 'Mèo Nơ Vàng',
    group: 'robocat',
    groupLabel: 'Mèo Máy & Bạn',
    badge: '🎀',
    palette: { body: 0xfde047, hex: '#fde047', belly: 0xffffff, accent: 0xca8a04, cheek: 0xfb7185, eye: 0x0f172a, accessory: 0xef4444, accessory2: 0xfca5a5 },
    traits: { ears: 'cat', tail: 'ball_tip', headProp: 'ribbon', bodyProp: 'cat_bell', wings: false },
    combo: { name: 'Nơ Bay Lượn Sóng', archetype: 'wave_curve', colorPrimary: 0xfde047, colorSecondary: 0xfb7185, speedMul: 1.10, arcBias: 5.5, curveAmp: 23, extraGrav: 0, sfxPitch: 740 }
  },
  {
    id: 'nobi',
    name: 'Cậu Bé Kính',
    group: 'robocat',
    groupLabel: 'Mèo Máy & Bạn',
    badge: '👓',
    palette: { body: 0xfef08a, hex: '#fef08a', belly: 0x38bdf8, accent: 0x0284c7, cheek: 0xfda4af, eye: 0x0f172a, accessory: 0x1e293b, accessory2: 0xffffff },
    traits: { ears: 'round', tail: 'none', headProp: 'glasses', bodyProp: 'none', wings: false },
    combo: { name: 'Cú Giao Thần Tốc', archetype: 'quick_cut', colorPrimary: 0x60a5fa, colorSecondary: 0xfef08a, speedMul: 1.17, arcBias: 3.4, curveAmp: 0, extraGrav: 0, sfxPitch: 620 }
  },
  {
    id: 'shizu',
    name: 'Cô Bé Bím Tóc',
    group: 'robocat',
    groupLabel: 'Mèo Máy & Bạn',
    badge: '🌸',
    palette: { body: 0xfb7185, hex: '#fb7185', belly: 0xfff1f2, accent: 0xbe123c, cheek: 0xfda4af, eye: 0x0f172a, accessory: 0xfce7f3, accessory2: 0xfacc15 },
    traits: { ears: 'none', tail: 'none', headProp: 'pigtails', bodyProp: 'none', wings: false },
    combo: { name: 'Cầu Vồng Bay Bổng', archetype: 'high_feint', colorPrimary: 0xfb7185, colorSecondary: 0xfde047, speedMul: 1.05, arcBias: 13.6, curveAmp: 0, extraGrav: 11, sfxPitch: 780 }
  },
  {
    id: 'giant',
    name: 'Khổng Lồ Cam',
    group: 'robocat',
    groupLabel: 'Mèo Máy & Bạn',
    badge: '💪',
    palette: { body: 0xf59e0b, hex: '#f59e0b', belly: 0xfef3c7, accent: 0xb45309, cheek: 0xf97316, eye: 0x0f172a, accessory: 0xef4444, accessory2: 0xffffff },
    traits: { ears: 'round', tail: 'none', headProp: 'headband', bodyProp: 'none', wings: false },
    combo: { name: 'Cú Đập Sấm Rền', archetype: 'power_drive', colorPrimary: 0xf59e0b, colorSecondary: 0xef4444, speedMul: 1.25, arcBias: 1.2, curveAmp: 0, extraGrav: 0, sfxPitch: 420 }
  },
  {
    id: 'sune',
    name: 'Mỏ Nhọn Xanh',
    group: 'robocat',
    groupLabel: 'Mèo Máy & Bạn',
    badge: '✨',
    palette: { body: 0x2dd4bf, hex: '#2dd4bf', belly: 0xccfbf1, accent: 0x0f766e, cheek: 0xfda4af, eye: 0x0f172a, accessory: 0x0f172a, accessory2: 0xfacc15 },
    traits: { ears: 'none', tail: 'none', headProp: 'quiff', bodyProp: 'none', wings: false },
    combo: { name: 'Xoáy Chớp Nhoáng', archetype: 'meteor_drop', colorPrimary: 0x2dd4bf, colorSecondary: 0xfde047, speedMul: 1.15, arcBias: 8.5, curveAmp: 0, extraGrav: 17, sfxPitch: 640 }
  },

  // --- Group 3: Thế Giới Khủng Long (7) ---
  {
    id: 'rex',
    name: 'T-Rex Đỏ',
    group: 'dino',
    groupLabel: 'Khủng Long',
    badge: '🦖',
    palette: { body: 0xef4444, hex: '#ef4444', belly: 0xfee2e2, accent: 0x991b1b, cheek: 0xfca5a5, eye: 0x0f172a, accessory: 0xffffff, accessory2: 0xfacc15 },
    traits: { ears: 'none', tail: 'dino', headProp: 'trex_fangs', bodyProp: 'none', wings: false },
    combo: { name: 'Nanh Lửa Giáng Hạ', archetype: 'power_drive', colorPrimary: 0xef4444, colorSecondary: 0xfacc15, speedMul: 1.24, arcBias: 1.4, curveAmp: 0, extraGrav: 0, sfxPitch: 440 }
  },
  {
    id: 'trike',
    name: 'Ba Sừng Xanh',
    group: 'dino',
    groupLabel: 'Khủng Long',
    badge: '🛡️',
    palette: { body: 0x84cc16, hex: '#84cc16', belly: 0xecfccb, accent: 0x3f6212, cheek: 0xfb923c, eye: 0x0f172a, accessory: 0xfef3c7, accessory2: 0x65a30d },
    traits: { ears: 'none', tail: 'dino', headProp: 'tri_horns', bodyProp: 'none', wings: false },
    combo: { name: 'Húc Phá Lưới', archetype: 'power_drive', colorPrimary: 0xa3e635, colorSecondary: 0xfde047, speedMul: 1.22, arcBias: 1.8, curveAmp: 0, extraGrav: 0, sfxPitch: 480 }
  },
  {
    id: 'stego',
    name: 'Khủng Long Gai',
    group: 'dino',
    groupLabel: 'Khủng Long',
    badge: '🔶',
    palette: { body: 0x6366f1, hex: '#6366f1', belly: 0xe0e7ff, accent: 0x3730a3, cheek: 0xf472b6, eye: 0x0f172a, accessory: 0xf97316, accessory2: 0xfacc15 },
    traits: { ears: 'none', tail: 'dino_spikes', headProp: 'none', bodyProp: 'stego_plates', wings: false },
    combo: { name: 'Mưa Thiên Thạch', archetype: 'meteor_drop', colorPrimary: 0x818cf8, colorSecondary: 0xf97316, speedMul: 1.15, arcBias: 8.6, curveAmp: 0, extraGrav: 18, sfxPitch: 510 }
  },
  {
    id: 'ptera',
    name: 'Dực Long Tím',
    group: 'dino',
    groupLabel: 'Khủng Long',
    badge: '🪽',
    palette: { body: 0xe879f9, hex: '#e879f9', belly: 0xfae8ff, accent: 0x86198f, cheek: 0xfda4af, eye: 0x0f172a, accessory: 0xc026d3, accessory2: 0xfde047 },
    traits: { ears: 'none', tail: 'none', headProp: 'crest', bodyProp: 'none', wings: true },
    combo: { name: 'Lượn Gió Cao Tốc', archetype: 'wave_curve', colorPrimary: 0xe879f9, colorSecondary: 0x7dd3fc, speedMul: 1.12, arcBias: 5.2, curveAmp: 24, extraGrav: 0, sfxPitch: 700 }
  },
  {
    id: 'bronto',
    name: 'Cổ Dài Vàng',
    group: 'dino',
    groupLabel: 'Khủng Long',
    badge: '🦕',
    palette: { body: 0xeab308, hex: '#eab308', belly: 0xfef9c3, accent: 0x854d0e, cheek: 0xfb923c, eye: 0x0f172a, accessory: 0xa16207, accessory2: 0x4ade80 },
    traits: { ears: 'none', tail: 'dino', headProp: 'bronto_crest', bodyProp: 'spots', wings: false },
    combo: { name: 'Thả Bóng Cầu Vồng', archetype: 'high_feint', colorPrimary: 0xfacc15, colorSecondary: 0x4ade80, speedMul: 1.04, arcBias: 13.5, curveAmp: 0, extraGrav: 12, sfxPitch: 590 }
  },
  {
    id: 'ankylo',
    name: 'Thiết Giáp Xám',
    group: 'dino',
    groupLabel: 'Khủng Long',
    badge: '🔨',
    palette: { body: 0x94a3b8, hex: '#94a3b8', belly: 0xf1f5f9, accent: 0x334155, cheek: 0xfb923c, eye: 0x0f172a, accessory: 0x475569, accessory2: 0xf59e0b },
    traits: { ears: 'none', tail: 'club', headProp: 'horn_side', bodyProp: 'shell', wings: false },
    combo: { name: 'Búa Tạ Rơi Nhanh', archetype: 'meteor_drop', colorPrimary: 0xcbd5e1, colorSecondary: 0xf59e0b, speedMul: 1.16, arcBias: 8.9, curveAmp: 0, extraGrav: 19, sfxPitch: 400 }
  },
  {
    id: 'raptor',
    name: 'Vận Tốc Lục',
    group: 'dino',
    groupLabel: 'Khủng Long',
    badge: '💨',
    palette: { body: 0x10b981, hex: '#10b981', belly: 0xd1fae5, accent: 0x065f46, cheek: 0xfacc15, eye: 0x0f172a, accessory: 0xf43f5e, accessory2: 0xfef08a },
    traits: { ears: 'none', tail: 'dino', headProp: 'plume', bodyProp: 'none', wings: false },
    combo: { name: 'Cắt Góc Siêu Tốc', archetype: 'quick_cut', colorPrimary: 0x34d399, colorSecondary: 0xfde047, speedMul: 1.20, arcBias: 3.0, curveAmp: 0, extraGrav: 0, sfxPitch: 750 }
  }
];

export function getCharacterById(id) {
  return CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
}
