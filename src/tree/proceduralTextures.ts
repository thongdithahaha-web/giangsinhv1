import * as THREE from 'three';

export interface MemoryItem {
  id: number;
  title: string;
  dateLabel: string;
  wish: string;
  dataUrl: string;
}

interface MemoryArtSpec {
  title: string;
  dateLabel: string;
  wish: string;
  palette: [string, string, string];
  sceneType:
    | 'snowVillage'
    | 'fireplace'
    | 'santaSleigh'
    | 'winterLantern'
    | 'snowmanFriends'
    | 'giftEvening'
    | 'auroraPines'
    | 'goldenWreath';
}

const DEFAULT_MEMORY_SPECS: MemoryArtSpec[] = [
  {
    title: 'Đêm Tuyết Rơi An Lành',
    dateLabel: '24 Tháng 12',
    wish: 'Chúc bạn một đêm Giáng Sinh thật bình yên, ấm áp bên gia đình và những người yêu thương nhất!',
    palette: ['#0f1c3f', '#1d3557', '#f4a261'],
    sceneType: 'snowVillage',
  },
  {
    title: 'Bên Lò Sưởi Ấm Áp',
    dateLabel: 'Giáng Sinh Yêu Thương',
    wish: 'Mong ngọn lửa ấm áp của mùa đông xua tan mọi mệt mỏi và mang đến cho bạn niềm vui trọn vẹn.',
    palette: ['#2b130c', '#7c2d12', '#fbbf24'],
    sceneType: 'fireplace',
  },
  {
    title: 'Cỗ Xe Tuần Lộc Đêm Noel',
    dateLabel: 'Điều Ước Mùa Đông',
    wish: 'Ước mong ông già Noel mang đến cho bạn thật nhiều sức khỏe, may mắn và những bất ngờ ngọt ngào!',
    palette: ['#081028', '#1e3a8a', '#fde047'],
    sceneType: 'santaSleigh',
  },
  {
    title: 'Ánh Đèn Lồng Mùa Đông',
    dateLabel: 'Khoảnh Khắc Lung Linh',
    wish: 'Chúc từng ngày phía trước của bạn luôn tỏa sáng dịu dàng và đầy ắp kỷ niệm đáng nhớ.',
    palette: ['#0b2027', '#134e4a', '#fb923c'],
    sceneType: 'winterLantern',
  },
  {
    title: 'Người Tuyết Vui Vẻ',
    dateLabel: 'Tiếng Cười Giáng Sinh',
    wish: 'Dù trời đông có lạnh đến đâu, mong nụ cười rạng rỡ vẫn luôn ở trên môi bạn mỗi ngày!',
    palette: ['#1e293b', '#334155', '#ef4444'],
    sceneType: 'snowmanFriends',
  },
  {
    title: 'Hộp Quà Bất Ngờ',
    dateLabel: 'Món Quà Từ Trái Tim',
    wish: 'Món quà quý giá nhất mùa Giáng Sinh chính là sự hiện diện của bạn trong cuộc sống này.',
    palette: ['#2d0a1a', '#7f1d1d', '#facc15'],
    sceneType: 'giftEvening',
  },
  {
    title: 'Rừng Thông Cực Quang',
    dateLabel: 'Đêm Sao Huyền Diệu',
    wish: 'Chúc mọi ước mơ của bạn bay cao rực rỡ như dải cực quang giữa bầu trời mùa đông!',
    palette: ['#041322', '#065f46', '#34d399'],
    sceneType: 'auroraPines',
  },
  {
    title: 'Vòng Nguyệt Quế Vàng',
    dateLabel: 'Merry Christmas',
    wish: 'Giáng Sinh an lành — Năm mới vạn sự như ý, hạnh phúc đong đầy và thành công rực rỡ!',
    palette: ['#18100a', '#451a03', '#f59e0b'],
    sceneType: 'goldenWreath',
  },
];

function drawMemoryIllustration(ctx: CanvasRenderingContext2D, spec: MemoryArtSpec, size: number) {
  const [bgTop, bgMid, accent] = spec.palette;
  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, bgTop);
  grad.addColorStop(0.65, bgMid);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Twinkling background stars
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 38; i++) {
    const sx = ((i * 97 + 31) % 480) + 16;
    const sy = ((i * 53 + 19) % 240) + 16;
    const sr = (i % 3) + 1;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }

  switch (spec.sceneType) {
    case 'snowVillage': {
      // Moon
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(385, 110, 42, 0, Math.PI * 2);
      ctx.fill();
      // Snow hills
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(0, 395);
      ctx.quadraticCurveTo(160, 330, 320, 380);
      ctx.quadraticCurveTo(430, 410, size, 360);
      ctx.lineTo(size, size);
      ctx.lineTo(0, size);
      ctx.fill();
      // Cozy cottage
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(150, 275, 165, 120);
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(130, 280);
      ctx.lineTo(232, 198);
      ctx.lineTo(335, 280);
      ctx.closePath();
      ctx.fill();
      // Warm glowing windows
      ctx.fillStyle = accent;
      ctx.fillRect(182, 310, 38, 42);
      ctx.fillRect(245, 310, 38, 42);
      break;
    }
    case 'fireplace': {
      // Hearth frame
      ctx.fillStyle = '#451a03';
      ctx.fillRect(95, 165, 322, 260);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(145, 225, 222, 200);
      // Warm fire glow
      const fireGrad = ctx.createRadialGradient(256, 365, 15, 256, 355, 130);
      fireGrad.addColorStop(0, '#fef08a');
      fireGrad.addColorStop(0.45, '#f97316');
      fireGrad.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = fireGrad;
      ctx.beginPath();
      ctx.arc(256, 355, 130, 0, Math.PI * 2);
      ctx.fill();
      // Stockings hanging on mantle
      const sockColors = ['#dc2626', '#16a34a', '#dc2626'];
      sockColors.forEach((c, idx) => {
        const sx = 155 + idx * 84;
        ctx.fillStyle = c;
        ctx.fillRect(sx, 175, 32, 58);
        ctx.fillRect(sx, 215, 48, 22);
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(sx - 3, 170, 38, 14);
      });
      break;
    }
    case 'santaSleigh': {
      // Full moon silhouette
      const moonGrad = ctx.createRadialGradient(256, 200, 10, 256, 200, 120);
      moonGrad.addColorStop(0, '#fef9c3');
      moonGrad.addColorStop(0.75, '#fde047');
      moonGrad.addColorStop(1, 'rgba(253,224,71,0)');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(256, 200, 120, 0, Math.PI * 2);
      ctx.fill();
      // Sleigh & reindeer silhouette
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(140, 195, 92, 42, 12);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(178, 180, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(130, 245);
      ctx.quadraticCurveTo(195, 255, 255, 235);
      ctx.stroke();
      // Reindeer silhouettes
      [295, 355].forEach((rx) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(rx, 198, 34, 18);
        ctx.fillRect(rx + 26, 180, 14, 22);
        ctx.fillRect(rx + 4, 216, 6, 18);
        ctx.fillRect(rx + 22, 216, 6, 18);
      });
      // Pine horizon
      ctx.fillStyle = '#020617';
      for (let x = 0; x < size; x += 58) {
        ctx.beginPath();
        ctx.moveTo(x, size);
        ctx.lineTo(x + 32, 340 + (x % 3) * 18);
        ctx.lineTo(x + 64, size);
        ctx.fill();
      }
      break;
    }
    case 'winterLantern': {
      // Warm lantern glow
      const glow = ctx.createRadialGradient(256, 275, 16, 256, 275, 190);
      glow.addColorStop(0, '#fef08a');
      glow.addColorStop(0.4, 'rgba(251,146,60,0.65)');
      glow.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, size, size);
      // Lantern metal frame
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(228, 122, 56, 24);
      ctx.beginPath();
      ctx.moveTo(185, 162);
      ctx.lineTo(327, 162);
      ctx.lineTo(295, 138);
      ctx.lineTo(217, 138);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(202, 166, 108, 178);
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = 10;
      ctx.strokeRect(202, 166, 108, 178);
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(184, 344, 144, 28);
      break;
    }
    case 'snowmanFriends': {
      // Ground snow
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(0, 365, size, 150);
      // Snowman body
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(256, 345, 76, 0, Math.PI * 2);
      ctx.arc(256, 242, 54, 0, Math.PI * 2);
      ctx.arc(256, 165, 38, 0, Math.PI * 2);
      ctx.fill();
      // Scarf
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(216, 194, 80, 20);
      ctx.fillRect(272, 202, 22, 62);
      // Hat
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(210, 126, 92, 14);
      ctx.fillRect(226, 78, 60, 50);
      // Carrot nose & eyes
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(256, 162);
      ctx.lineTo(292, 170);
      ctx.lineTo(256, 176);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(242, 154, 5, 0, Math.PI * 2);
      ctx.arc(268, 154, 5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'giftEvening': {
      // Big festive gift box center
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(138, 205, 236, 210);
      ctx.fillStyle = '#b91c1c';
      ctx.fillRect(124, 175, 264, 44);
      // Golden ribbons
      ctx.fillStyle = '#facc15';
      ctx.fillRect(234, 175, 44, 240);
      ctx.fillRect(138, 290, 236, 38);
      // Bow loops
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.ellipse(216, 150, 36, 24, -0.35, 0, Math.PI * 2);
      ctx.ellipse(296, 150, 36, 24, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'auroraPines': {
      // Glowing aurora ribbon
      const aur = ctx.createLinearGradient(0, 80, size, 240);
      aur.addColorStop(0, 'rgba(16,185,129,0.0)');
      aur.addColorStop(0.35, 'rgba(52,211,153,0.75)');
      aur.addColorStop(0.7, 'rgba(56,189,248,0.65)');
      aur.addColorStop(1, 'rgba(16,185,129,0.0)');
      ctx.fillStyle = aur;
      ctx.beginPath();
      ctx.moveTo(0, 190);
      ctx.bezierCurveTo(160, 75, 340, 250, size, 120);
      ctx.lineTo(size, 220);
      ctx.bezierCurveTo(320, 320, 150, 165, 0, 260);
      ctx.closePath();
      ctx.fill();
      // Layered evergreen pines
      ctx.fillStyle = '#064e3b';
      [110, 256, 400].forEach((px, idx) => {
        const top = idx === 1 ? 210 : 265;
        ctx.beginPath();
        ctx.moveTo(px, top);
        ctx.lineTo(px - 75, size);
        ctx.lineTo(px + 75, size);
        ctx.closePath();
        ctx.fill();
      });
      break;
    }
    case 'goldenWreath': {
      // Lush pine wreath ring
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 48;
      ctx.beginPath();
      ctx.arc(256, 252, 120, 0, Math.PI * 2);
      ctx.stroke();
      // Gold berries & sparkles around wreath
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        ctx.fillStyle = i % 2 === 0 ? '#facc15' : '#ef4444';
        ctx.beginPath();
        ctx.arc(256 + Math.cos(a) * 120, 252 + Math.sin(a) * 120, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      // Red ribbon bow at bottom
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.ellipse(226, 372, 32, 18, -0.3, 0, Math.PI * 2);
      ctx.ellipse(286, 372, 32, 18, 0.3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }

  // Polaroid warm golden frame border inside the texture
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, size - 14, size - 14);
}

/**
 * Generates the initial 8 memory items (data URLs + Three.js CanvasTextures).
 */
export function createDefaultMemories(maxAnisotropy: number): {
  items: MemoryItem[];
  textures: THREE.CanvasTexture[];
} {
  const items: MemoryItem[] = [];
  const textures: THREE.CanvasTexture[] = [];

  DEFAULT_MEMORY_SPECS.forEach((spec, idx) => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      drawMemoryIllustration(ctx, spec, 512);
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(maxAnisotropy, 8);
    texture.needsUpdate = true;

    items.push({
      id: idx,
      title: spec.title,
      dateLabel: spec.dateLabel,
      wish: spec.wish,
      dataUrl: canvas.toDataURL('image/png'),
    });
    textures.push(texture);
  });

  return { items, textures };
}

/**
 * Creates a metallic brushed gold back texture for hanging photo frames (matching the golden rectangles in the reference).
 */
export function createGoldCardBackTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#fde047');
    grad.addColorStop(0.45, '#eab308');
    grad.addColorStop(0.8, '#ca8a04');
    grad.addColorStop(1, '#fef08a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle brushed sheen streaks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1;
    for (let y = 0; y < 256; y += 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }

    // Fine embossed golden border
    ctx.strokeStyle = 'rgba(255, 251, 235, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 236, 236);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  return tex;
}

/**
 * Generates decorative wrapping paper textures for gift boxes.
 */
export function createGiftWrapTexture(
  baseColor: string,
  ribbonColor: string,
  pattern: 'solid' | 'stripes' | 'dots' | 'stars',
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseColor;
    ctx.fillRect(0, 0, 256, 256);

    if (pattern === 'stripes') {
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      for (let x = -256; x < 512; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + 14, 0);
        ctx.lineTo(x + 14 + 256, 256);
        ctx.lineTo(x + 256, 256);
        ctx.closePath();
        ctx.fill();
      }
    } else if (pattern === 'dots') {
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let y = 20; y < 256; y += 42) {
        for (let x = 20; x < 256; x += 42) {
          ctx.beginPath();
          ctx.arc(x + ((y / 42) % 2) * 18, y, 7, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (pattern === 'stars') {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.32)';
      for (let y = 28; y < 256; y += 52) {
        for (let x = 28; x < 256; x += 52) {
          ctx.beginPath();
          ctx.arc(x, y, 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Subtle paper grain border highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, 252, 252);

    // Subtle ribbon sheen accent tint
    ctx.fillStyle = ribbonColor;
    ctx.globalAlpha = 0.06;
    ctx.fillRect(0, 0, 256, 256);
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(maxAnisotropy, 4);
  return tex;
}

/**
 * Creates a soft radial dark-blue midnight aura backdrop texture for behind the tree.
 */
export function createMidnightAuraTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 12, 256, 256, 256);
    grad.addColorStop(0, 'rgba(18, 44, 92, 0.42)');
    grad.addColorStop(0.55, 'rgba(10, 26, 58, 0.22)');
    grad.addColorStop(1, 'rgba(2, 4, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a soft radial contact shadow & warm emerald floor reflection disc under the tree base.
 */
export function createGroundDiscTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(256, 256, 10, 256, 256, 256);
    grad.addColorStop(0, 'rgba(14, 52, 34, 0.48)');
    grad.addColorStop(0.45, 'rgba(8, 22, 46, 0.28)');
    grad.addColorStop(1, 'rgba(2, 4, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Loads a user-selected image File or cached IndexedDB Blob into a square framed Three.js CanvasTexture, data URL, and compressed JPEG blob.
 */
export function createTextureFromImageFile(
  file: Blob,
  maxAnisotropy: number,
): Promise<{ texture: THREE.CanvasTexture; dataUrl: string; framedBlob: Blob }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng ảnh không hợp lệ.'));
      img.onload = () => {
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Không thể khởi tạo canvas.'));
          return;
        }
        // Center-crop square
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 10, 10, size - 20, size - 20);
        // Gold frame trim matching the hanging tree cards
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 14;
        ctx.strokeRect(7, 7, size - 14, size - 14);

        const texture = new THREE.CanvasTexture(canvas);
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = Math.min(maxAnisotropy, 8);
        texture.needsUpdate = true;

        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        canvas.toBlob(
          (blob) => {
            resolve({ texture, dataUrl, framedBlob: blob || file });
          },
          'image/jpeg',
          0.85,
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
