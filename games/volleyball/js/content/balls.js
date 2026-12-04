export const BALLS = [
  {
    id: 'classic',
    name: 'Bóng Chuyền Cổ Điển',
    swatch: '#fef08a',
    pattern: 'stripes',
    colors: ['#fef08a', '#3b82f6', '#ffffff'],
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    trailColor: 0xfef08a
  },
  {
    id: 'cartoon',
    name: 'Bóng Đỏ Trắng',
    swatch: '#ef4444',
    pattern: 'split',
    colors: ['#ef4444', '#ffffff', '#0f172a'],
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    trailColor: 0xf97316
  },
  {
    id: 'neon',
    name: 'Bóng Neon Phát Sáng',
    swatch: '#22d3ee',
    pattern: 'rings',
    colors: ['#0f172a', '#22d3ee', '#a3e635'],
    emissiveHex: 0x0891b2,
    emissiveIntensity: 0.45,
    trailColor: 0x22d3ee
  },
  {
    id: 'fire',
    name: 'Bóng Lửa Rực',
    swatch: '#f97316',
    pattern: 'flame',
    colors: ['#dc2626', '#f97316', '#fde047'],
    emissiveHex: 0xc2410c,
    emissiveIntensity: 0.42,
    trailColor: 0xf97316
  },
  {
    id: 'ice',
    name: 'Bóng Pha Lê Băng',
    swatch: '#7dd3fc',
    pattern: 'crystal',
    colors: ['#0284c7', '#7dd3fc', '#ffffff'],
    emissiveHex: 0x0369a1,
    emissiveIntensity: 0.32,
    trailColor: 0xbae6fd
  },
  {
    id: 'cosmic',
    name: 'Bóng Vũ Trụ',
    swatch: '#8b5cf6',
    pattern: 'stars',
    colors: ['#1e1b4b', '#8b5cf6', '#fde047'],
    emissiveHex: 0x4c1d95,
    emissiveIntensity: 0.40,
    trailColor: 0xc084fc
  },
  {
    id: 'dino_egg',
    name: 'Trứng Khủng Long',
    swatch: '#a3e635',
    pattern: 'spots',
    colors: ['#fefce8', '#65a30d', '#f59e0b'],
    emissiveHex: 0x000000,
    emissiveIntensity: 0,
    trailColor: 0xa3e635
  },
  {
    id: 'rainbow',
    name: 'Bóng Cầu Vồng',
    swatch: '#f472b6',
    pattern: 'rainbow',
    colors: ['#ef4444', '#facc15', '#4ade80', '#38bdf8', '#a855f7'],
    emissiveHex: 0x334155,
    emissiveIntensity: 0.22,
    trailColor: 0xf472b6
  }
];

export function getBallById(id) {
  return BALLS.find((b) => b.id === id) || BALLS[0];
}
