export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface TreeParticleData {
  count: number;
  treePositions: Float32Array;
  scatterPositions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  phases: Float32Array;
}

export interface OrnamentSpec {
  position: Vec3;
  radius: number;
  colorHex: number;
  emissiveHex: number;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
  phase: number;
}

export interface GiftLetterContent {
  id: number;
  label: string;
  heading: string;
  lines: string[];
  signature: string;
  accentHex: string;
}

export interface GiftBoxSpec {
  id: string;
  position: Vec3;
  width: number;
  height: number;
  depth: number;
  rotationY: number;
  boxColor: string;
  ribbonColor: string;
  pattern: 'solid' | 'stripes' | 'dots' | 'stars';
  wish: string;
  letter: GiftLetterContent;
}

export interface PhotoFrameSpec {
  id: number;
  position: Vec3;
  rotationY: number;
  tiltX: number;
  tiltZ: number;
  size: number;
}

export interface SnowData {
  count: number;
  positions: Float32Array;
  speeds: Float32Array;
  sizes: Float32Array;
  drifts: Float32Array;
}

export const TREE_CONFIG = {
  baseY: 0.65,
  height: 11.4,
  baseRadius: 3.95,
  starY: 12.65,
} as const;

export const SNOW_BOUNDS = {
  minX: -26,
  maxX: 26,
  minY: -2,
  maxY: 24,
  minZ: -24,
  maxZ: 24,
} as const;

/**
 * Deterministic Mulberry32 PRNG so tree layout is repeatable and testable.
 */
export function createSeededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Computes cone outer radius at normalized height t in [0, 1].
 */
export function treeRadiusAt(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  const linear = (1 - clamped) * TREE_CONFIG.baseRadius;
  // Subtle organic pine tier undulation near lower/mid branches
  const branchRipple = 1 + 0.065 * Math.sin(clamped * Math.PI * 11) * (1 - clamped * 0.65);
  return Math.max(0.05, linear * branchRipple);
}

/**
 * Generates tree needle & sparkling fairy-light particle buffers.
 */
export function generateTreeParticles(count = 10500, seed = 20261225): TreeParticleData {
  const rand = createSeededRandom(seed);
  const treePositions = new Float32Array(count * 3);
  const scatterPositions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const phases = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    // Power bias puts slightly more needles on the wider lower cone for even visual density
    const u = rand();
    const t = 1 - Math.pow(1 - u, 0.72);
    const y = TREE_CONFIG.baseY + t * TREE_CONFIG.height;
    const maxR = treeRadiusAt(t);

    // Concentrate 72% near outer foliage shell, 28% inside volume
    const shellBias = rand() < 0.72 ? 0.78 + rand() * 0.24 : Math.sqrt(rand()) * 0.85;
    const r = maxR * shellBias;

    // Golden-angle spiral + natural branch jitter
    const theta = i * 2.39996323 + (rand() - 0.5) * 0.65;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    const i3 = i * 3;
    treePositions[i3] = x;
    treePositions[i3 + 1] = y;
    treePositions[i3 + 2] = z;

    // Scattered galaxy burst position when "Bung hạt" mode is active
    const scatterTheta = rand() * Math.PI * 2;
    const scatterPhi = Math.acos(2 * rand() - 1);
    const scatterRadius = 6.5 + rand() * 11.5;
    scatterPositions[i3] = Math.sin(scatterPhi) * Math.cos(scatterTheta) * scatterRadius;
    scatterPositions[i3 + 1] = 6.2 + Math.cos(scatterPhi) * scatterRadius * 0.72;
    scatterPositions[i3 + 2] = Math.sin(scatterPhi) * Math.sin(scatterTheta) * scatterRadius;

    // Color palette: rich emerald, vibrant pine, luminous lime, plus 7% warm sparkle accents
    const sparkleRoll = rand();
    if (sparkleRoll < 0.045) {
      // Warm gold fairy dust
      colors[i3] = 1.0;
      colors[i3 + 1] = 0.88;
      colors[i3 + 2] = 0.36;
      sizes[i] = 1.15 + rand() * 0.7;
    } else if (sparkleRoll < 0.068) {
      // Soft snow-mint glint
      colors[i3] = 0.76;
      colors[i3 + 1] = 1.0;
      colors[i3 + 2] = 0.84;
      sizes[i] = 1.0 + rand() * 0.55;
    } else if (sparkleRoll < 0.082) {
      // Subtle festive crimson glint
      colors[i3] = 1.0;
      colors[i3 + 1] = 0.34;
      colors[i3 + 2] = 0.28;
      sizes[i] = 1.05 + rand() * 0.55;
    } else {
      // Lush pine-to-emerald green spectrum matching the reference tree
      const heightBright = 0.14 * t;
      const gShade = rand();
      colors[i3] = 0.02 + gShade * 0.14 + heightBright * 0.35;
      colors[i3 + 1] = 0.44 + gShade * 0.52 + heightBright * 0.25;
      colors[i3 + 2] = 0.06 + gShade * 0.18 + heightBright * 0.15;
      sizes[i] = 0.72 + rand() * 0.85;
    }

    phases[i] = rand() * Math.PI * 2;
  }

  return { count, treePositions, scatterPositions, colors, sizes, phases };
}

/**
 * Generates glossy Christmas bauble ornaments distributed spirally around the cone.
 */
export function generateOrnaments(count = 56, seed = 88421): OrnamentSpec[] {
  const rand = createSeededRandom(seed);
  const palette = [
    { colorHex: 0xffe033, emissiveHex: 0xffb703, emissiveIntensity: 0.45, roughness: 0.18, metalness: 0.55 },
    { colorHex: 0xef233c, emissiveHex: 0x9b111e, emissiveIntensity: 0.28, roughness: 0.15, metalness: 0.6 },
    { colorHex: 0xff7b29, emissiveHex: 0xe85d04, emissiveIntensity: 0.32, roughness: 0.2, metalness: 0.48 },
    { colorHex: 0xf8fafc, emissiveHex: 0xe2e8f0, emissiveIntensity: 0.38, roughness: 0.14, metalness: 0.35 },
    { colorHex: 0x162922, emissiveHex: 0x091410, emissiveIntensity: 0.08, roughness: 0.12, metalness: 0.82 },
    { colorHex: 0xffb703, emissiveHex: 0xfb8500, emissiveIntensity: 0.35, roughness: 0.2, metalness: 0.7 },
  ];

  const ornaments: OrnamentSpec[] = [];
  for (let i = 0; i < count; i++) {
    const t = 0.08 + (i / count) * 0.84;
    const y = TREE_CONFIG.baseY + t * TREE_CONFIG.height;
    const r = treeRadiusAt(t) * (0.94 + rand() * 0.1);
    const angle = i * 2.39996323 + rand() * 0.35;

    const style = palette[i % palette.length];
    const apexScale = 1 - t * 0.32;
    ornaments.push({
      position: {
        x: Math.cos(angle) * r,
        y,
        z: Math.sin(angle) * r,
      },
      radius: (0.115 + rand() * 0.075) * apexScale,
      ...style,
      phase: rand() * Math.PI * 2,
    });
  }

  return ornaments;
}

/**
 * Generates 8 interactive square photo frames positioned prominently around the tree.
 */
export function generatePhotoFrames(count = 8): PhotoFrameSpec[] {
  // Carefully spaced around the 360° cone across lower/mid/upper tiers so some face forward
  // and some show their golden backs at any viewing angle, closely mirroring the reference.
  const specs: Array<{ t: number; angleDeg: number; tiltX: number; tiltZ: number; size: number }> = [
    { t: 0.25, angleDeg: 22, tiltX: -0.07, tiltZ: 0.04, size: 1.12 },
    { t: 0.28, angleDeg: 38, tiltX: -0.05, tiltZ: -0.05, size: 1.04 },
    { t: 0.48, angleDeg: -36, tiltX: -0.09, tiltZ: 0.05, size: 1.18 },
    { t: 0.56, angleDeg: -20, tiltX: -0.08, tiltZ: -0.04, size: 1.08 },
    { t: 0.42, angleDeg: 112, tiltX: -0.08, tiltZ: 0.04, size: 1.12 },
    { t: 0.36, angleDeg: 175, tiltX: -0.07, tiltZ: -0.05, size: 1.14 },
    { t: 0.52, angleDeg: 228, tiltX: -0.09, tiltZ: 0.05, size: 1.1 },
    { t: 0.64, angleDeg: 288, tiltX: -0.1, tiltZ: -0.04, size: 1.02 },
  ];

  return specs.slice(0, count).map((item, idx) => {
    const angle = (item.angleDeg * Math.PI) / 180;
    const y = TREE_CONFIG.baseY + item.t * TREE_CONFIG.height;
    const r = treeRadiusAt(item.t) + 0.3;
    return {
      id: idx,
      position: {
        x: Math.sin(angle) * r,
        y,
        z: Math.cos(angle) * r,
      },
      rotationY: angle,
      tiltX: item.tiltX,
      tiltZ: item.tiltZ,
      size: item.size,
    };
  });
}

export const DEFAULT_GIFT_LETTERS: GiftLetterContent[] = [
  {
    id: 0,
    label: 'Hộp quà Tình Bạn',
    heading: 'MERRY CHRISTMAS',
    lines: [
      'Giáng Sinh này tớ chỉ mong mọi điều tốt đẹp nhất sẽ đến với cậu,',
      'và tình bạn của chúng ta sẽ luôn bền chặt theo năm tháng.',
      'Chúc cậu một mùa lễ thật an lành, ấm áp bên người thân',
      'và một năm mới ngập tràn niềm vui!',
      'Chúc mừng Giáng Sinh!',
    ],
    signature: '♥ Your friend ♥',
    accentHex: '#be123c',
  },
  {
    id: 1,
    label: 'Hộp quà Bình An',
    heading: 'MERRY CHRISTMAS',
    lines: [
      'Gửi đến bạn chút hơi ấm giữa đêm đông lạnh giá,',
      'mong mọi lo âu của năm cũ sẽ nhẹ nhàng tan biến như bông tuyết.',
      'Chúc trái tim bạn luôn dịu dàng, bình an và rực rỡ ánh sáng',
      'như ngôi sao vàng trên đỉnh cây thông Noel!',
    ],
    signature: '♥ Gửi trọn yêu thương ♥',
    accentHex: '#b45309',
  },
  {
    id: 2,
    label: 'Hộp quà Ước Mơ',
    heading: 'MERRY CHRISTMAS',
    lines: [
      'Đêm Noel là đêm của những điều kỳ diệu.',
      'Mong rằng mọi dự định và ước mơ bạn ấp ủ bấy lâu',
      'đều sẽ nở hoa rực rỡ trong chặng đường sắp tới.',
      'Cứ mạnh mẽ bước đi nhé, điều tuyệt vời đang chờ phía trước!',
    ],
    signature: '♥ Luôn ủng hộ bạn ♥',
    accentHex: '#15803d',
  },
  {
    id: 3,
    label: 'Hộp quà Sum Vầy',
    heading: 'MERRY CHRISTMAS',
    lines: [
      'Chúc bạn và gia đình một mùa Giáng Sinh thật trọn vẹn,',
      'đầy ắp tiếng cười giòn tan, những cái ôm thật chặt',
      'và những bữa tối ấm cúng bên ánh đèn lung linh.',
      'Hạnh phúc đôi khi chỉ giản dị thế thôi!',
    ],
    signature: '♥ Ấm áp đêm Noel ♥',
    accentHex: '#1d4ed8',
  },
  {
    id: 4,
    label: 'Hộp quà Nụ Cười',
    heading: 'MERRY CHRISTMAS',
    lines: [
      'Cảm ơn cậu vì đã xuất hiện và khiến năm nay trở nên thật đặc biệt.',
      'Mong rằng mỗi sáng thức dậy cậu đều có lý do để mỉm cười thật tươi,',
      'luôn khỏe mạnh, vui vẻ và được yêu thương thật nhiều!',
    ],
    signature: '♥ From Santa’s helper ♥',
    accentHex: '#9333ea',
  },
  {
    id: 5,
    label: 'Hộp quà Năm Mới',
    heading: 'MERRY CHRISTMAS',
    lines: [
      'Tiếng chuông Giáng Sinh vang lên báo hiệu một khởi đầu mới đầy hy vọng.',
      'Chúc bạn sức khỏe dồi dào, công việc hanh thông,',
      'tình duyên ngọt ngào và vạn sự đều như ý nguyện!',
    ],
    signature: '♥ Merry Christmas & Happy New Year ♥',
    accentHex: '#dc2626',
  },
];

const GIFT_WISHES = DEFAULT_GIFT_LETTERS.map((l) => l.lines[0]);

/**
 * Generates vibrant wrapped gift boxes grounded at y = 0 clustered organically around the tree base.
 */
export function generateGiftBoxes(count = 44, seed = 202612): GiftBoxSpec[] {
  const rand = createSeededRandom(seed);
  const styles: Array<{ boxColor: string; ribbonColor: string; pattern: GiftBoxSpec['pattern'] }> = [
    { boxColor: '#15803d', ribbonColor: '#dc2626', pattern: 'solid' },
    { boxColor: '#1e3a8a', ribbonColor: '#facc15', pattern: 'solid' },
    { boxColor: '#b91c1c', ribbonColor: '#fde047', pattern: 'dots' },
    { boxColor: '#0e7490', ribbonColor: '#0f172a', pattern: 'solid' },
    { boxColor: '#ca8a04', ribbonColor: '#dc2626', pattern: 'stars' },
    { boxColor: '#86198f', ribbonColor: '#facc15', pattern: 'dots' },
    { boxColor: '#166534', ribbonColor: '#ef4444', pattern: 'stripes' },
    { boxColor: '#1d4ed8', ribbonColor: '#93c5fd', pattern: 'solid' },
    { boxColor: '#7c2d12', ribbonColor: '#22c55e', pattern: 'stars' },
    { boxColor: '#0f766e', ribbonColor: '#f97316', pattern: 'solid' },
    { boxColor: '#991b1b', ribbonColor: '#22c55e', pattern: 'stripes' },
    { boxColor: '#16a34a', ribbonColor: '#dc2626', pattern: 'solid' },
  ];

  const boxes: GiftBoxSpec[] = [];
  let attempts = 0;

  while (boxes.length < count && attempts < count * 40) {
    attempts++;
    const idx = boxes.length;
    const isOuter = idx >= Math.floor(count * 0.55);
    const minR = isOuter ? 2.85 : 1.35;
    const maxR = isOuter ? 5.25 : 3.15;
    const radius = minR + rand() * (maxR - minR);
    const angle = rand() * Math.PI * 2;

    const width = 0.46 + rand() * 0.54;
    const height = 0.42 + rand() * 0.48;
    const depth = 0.46 + rand() * 0.54;

    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;

    // Prevent harsh overlapping with previously placed boxes
    const approxR = Math.max(width, depth) * 0.62;
    let collides = false;
    for (const existing of boxes) {
      const dx = existing.position.x - x;
      const dz = existing.position.z - z;
      const minDist = approxR + Math.max(existing.width, existing.depth) * 0.62;
      if (dx * dx + dz * dz < minDist * minDist * 0.85) {
        collides = true;
        break;
      }
    }
    if (collides) continue;

    const style = styles[idx % styles.length];
    const letter = DEFAULT_GIFT_LETTERS[idx % DEFAULT_GIFT_LETTERS.length];
    boxes.push({
      id: `gift-${idx}`,
      position: { x, y: 0, z },
      width,
      height,
      depth,
      rotationY: rand() * Math.PI * 2,
      boxColor: style.boxColor,
      ribbonColor: style.ribbonColor,
      pattern: style.pattern,
      wish: GIFT_WISHES[idx % GIFT_WISHES.length],
      letter,
    });
  }

  return boxes;
}

/**
 * Generates falling snowflake particle initial state.
 */
export function generateSnowData(count = 1550, seed = 9001): SnowData {
  const rand = createSeededRandom(seed);
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  const sizes = new Float32Array(count);
  const drifts = new Float32Array(count);

  const spanX = SNOW_BOUNDS.maxX - SNOW_BOUNDS.minX;
  const spanY = SNOW_BOUNDS.maxY - SNOW_BOUNDS.minY;
  const spanZ = SNOW_BOUNDS.maxZ - SNOW_BOUNDS.minZ;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    positions[i3] = SNOW_BOUNDS.minX + rand() * spanX;
    positions[i3 + 1] = SNOW_BOUNDS.minY + rand() * spanY;
    positions[i3 + 2] = SNOW_BOUNDS.minZ + rand() * spanZ;

    // Natural size hierarchy: abundant fine snow dust, soft mid flakes, and occasional delicate large crystals
    const tier = rand();
    const size =
      tier < 0.09
        ? 2.8 + rand() * 2.4
        : tier < 0.38
          ? 1.55 + rand() * 1.15
          : 0.72 + rand() * 0.85;
    sizes[i] = size;
    // Larger fluffy flakes settle with gentle weight while fine powder floats lazily
    speeds[i] = 0.42 + (size / 5.2) * 0.78 + rand() * 0.48;
    drifts[i] = rand() * Math.PI * 2;
  }

  return { count, positions, speeds, sizes, drifts };
}

/**
 * Advances snow particle positions by dt seconds with natural swirling winter breeze and wrap-around.
 */
export function stepSnowPositions(
  positions: Float32Array,
  speeds: Float32Array,
  drifts: Float32Array,
  dt: number,
  elapsed: number,
): void {
  const count = speeds.length;
  const spanY = SNOW_BOUNDS.maxY - SNOW_BOUNDS.minY;
  const globalBreeze = Math.sin(elapsed * 0.22) * 0.28 + 0.14;
  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    const phase = drifts[i];
    let y = positions[i3 + 1] - speeds[i] * dt;
    if (y < SNOW_BOUNDS.minY) {
      y += spanY;
    }
    positions[i3 + 1] = y;

    // Multi-frequency flutter + gentle winter wind gust in both X and Z
    const flutterX = Math.sin(elapsed * 0.72 + phase + y * 0.14) * 0.34;
    const flutterZ = Math.cos(elapsed * 0.54 + phase * 1.3 + y * 0.11) * 0.22;
    positions[i3] += (globalBreeze + flutterX) * dt;
    positions[i3 + 2] += flutterZ * dt;

    if (positions[i3] > SNOW_BOUNDS.maxX) positions[i3] = SNOW_BOUNDS.minX;
    else if (positions[i3] < SNOW_BOUNDS.minX) positions[i3] = SNOW_BOUNDS.maxX;

    if (positions[i3 + 2] > SNOW_BOUNDS.maxZ) positions[i3 + 2] = SNOW_BOUNDS.minZ;
    else if (positions[i3 + 2] < SNOW_BOUNDS.minZ) positions[i3 + 2] = SNOW_BOUNDS.maxZ;
  }
}
