import * as THREE from 'three';
import type { FloorType, WallTexture } from '../types/room';

const floorCache = new Map<string, THREE.CanvasTexture>();
const wallCache = new Map<string, THREE.CanvasTexture>();
let shadowTextureCache: THREE.CanvasTexture | null = null;

function adjustHex(hex: string, delta: number): string {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.l = THREE.MathUtils.clamp(hsl.l + delta, 0, 1);
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return `#${c.getHexString()}`;
}

export function getFloorTexture(
  type: FloorType,
  baseHex: string,
  maxAnisotropy: number,
  repeatX: number,
  repeatZ: number
): THREE.CanvasTexture {
  const key = `${type}_${baseHex}`;
  const cached = floorCache.get(key);
  if (cached) {
    cached.repeat.set(repeatX, repeatZ);
    return cached;
  }

  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (type === 'oak' || type === 'walnut') {
    const planks = 6;
    const ph = size / planks;
    for (let i = 0; i < planks; i++) {
      const shade = ((i * 19) % 7 - 3) * 0.015;
      ctx.fillStyle = adjustHex(baseHex, shade);
      ctx.fillRect(0, i * ph, size, ph - 1);

      // Subtle wood grain lines
      ctx.strokeStyle = adjustHex(baseHex, -0.06);
      ctx.globalAlpha = 0.25;
      for (let g = 0; g < 16; g++) {
        const y = i * ph + (g / 16) * ph;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(size * 0.3, y + Math.sin(i + g) * 3, size * 0.7, y - Math.cos(g) * 3, size, y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      // Plank seams
      ctx.fillStyle = adjustHex(baseHex, -0.14);
      ctx.fillRect(0, i * ph, size, 2);
      const jointX = ((i * 173 + 90) % (size - 80)) + 40;
      ctx.fillRect(jointX, i * ph, 2, ph);
    }
  } else if (type === 'herringbone') {
    const step = 64;
    ctx.strokeStyle = adjustHex(baseHex, -0.13);
    ctx.lineWidth = 2;
    for (let y = -step; y < size + step; y += step) {
      for (let x = -step; x < size + step; x += step) {
        const alt = ((x + y) / step) % 2 === 0;
        ctx.save();
        ctx.translate(x + step / 2, y + step / 2);
        ctx.rotate(alt ? Math.PI / 4 : -Math.PI / 4);
        const shade = (((x * 13 + y * 7) % 5) - 2) * 0.016;
        ctx.fillStyle = adjustHex(baseHex, shade);
        ctx.fillRect(-step * 0.72, -step * 0.26, step * 1.44, step * 0.52);
        ctx.strokeRect(-step * 0.72, -step * 0.26, step * 1.44, step * 0.52);
        ctx.restore();
      }
    }
  } else if (type === 'concrete') {
    for (let i = 0; i < 4200; i++) {
      const rx = (i * 197) % size;
      const ry = (i * 313) % size;
      const rw = 2 + (i % 7);
      ctx.fillStyle = adjustHex(baseHex, i % 2 === 0 ? 0.035 : -0.045);
      ctx.globalAlpha = 0.22;
      ctx.fillRect(rx, ry, rw, rw);
    }
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = adjustHex(baseHex, -0.2);
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, size - 2, size - 2);
    ctx.globalAlpha = 1;
  } else if (type === 'marble') {
    // Soft stone base tiles
    const cells = 2;
    const cs = size / cells;
    ctx.strokeStyle = adjustHex(baseHex, -0.1);
    ctx.lineWidth = 2;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        ctx.fillStyle = adjustHex(baseHex, (x + y) % 2 === 0 ? 0.015 : -0.012);
        ctx.fillRect(x * cs, y * cs, cs, cs);
        ctx.strokeRect(x * cs, y * cs, cs, cs);
      }
    }
    // Delicate veins
    ctx.strokeStyle = adjustHex(baseHex, -0.14);
    ctx.globalAlpha = 0.28;
    for (let v = 0; v < 8; v++) {
      ctx.lineWidth = 1 + (v % 3);
      ctx.beginPath();
      ctx.moveTo(0, (v * 73) % size);
      ctx.bezierCurveTo(
        size * 0.32,
        ((v * 111) % size) + 25,
        size * 0.68,
        ((v * 67) % size) - 25,
        size,
        (v * 97) % size
      );
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  } else if (type === 'tile') {
    const tiles = 3;
    const ts = size / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const shade = (((x * 3 + y * 5) % 5) - 2) * 0.012;
        ctx.fillStyle = adjustHex(baseHex, shade);
        ctx.fillRect(x * ts + 2, y * ts + 2, ts - 4, ts - 4);
      }
    }
    ctx.strokeStyle = adjustHex(baseHex, -0.12);
    ctx.lineWidth = 4;
    for (let i = 0; i <= tiles; i++) {
      ctx.beginPath();
      ctx.moveTo(i * ts, 0);
      ctx.lineTo(i * ts, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i * ts);
      ctx.lineTo(size, i * ts);
      ctx.stroke();
    }
  } else if (type === 'tatami') {
    // Fine woven straw lines
    for (let y = 0; y < size; y += 4) {
      ctx.fillStyle = adjustHex(baseHex, y % 8 === 0 ? 0.02 : -0.025);
      ctx.fillRect(0, y, size, 2);
    }
    // Tatami dark cloth border
    ctx.strokeStyle = '#4B4539';
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, size, size);
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatZ);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  floorCache.set(key, tex);
  return tex;
}

export function getWallTexture(
  type: WallTexture,
  baseHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const key = `${type}_${baseHex}`;
  const cached = wallCache.get(key);
  if (cached) return cached;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  if (type === 'plaster') {
    for (let i = 0; i < 1600; i++) {
      const rx = (i * 101) % size;
      const ry = (i * 193) % size;
      ctx.fillStyle = adjustHex(baseHex, i % 2 === 0 ? 0.014 : -0.014);
      ctx.globalAlpha = 0.25;
      ctx.fillRect(rx, ry, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else if (type === 'limewash') {
    for (let i = 0; i < 80; i++) {
      const rx = (i * 79) % size;
      const ry = (i * 131) % size;
      const rad = 18 + (i % 34);
      const grad = ctx.createRadialGradient(rx, ry, 2, rx, ry, rad);
      grad.addColorStop(0, adjustHex(baseHex, i % 2 === 0 ? 0.04 : -0.04));
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else if (type === 'wallpaper') {
    // Elegant vertical textured linen stripes
    for (let x = 0; x < size; x += 16) {
      ctx.fillStyle = adjustHex(baseHex, -0.032);
      ctx.fillRect(x, 0, 6, size);
      ctx.fillStyle = adjustHex(baseHex, 0.018);
      ctx.fillRect(x + 6, 0, 2, size);
    }
  } else if (type === 'brick') {
    const mortar = adjustHex(baseHex, 0.12);
    ctx.fillStyle = mortar;
    ctx.fillRect(0, 0, size, size);
    const rows = 8;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offsetX = r % 2 === 0 ? 0 : cw / 2;
      for (let c = -1; c <= cols; c++) {
        const shade = (((r * 7 + c * 11) % 7) - 3) * 0.025;
        ctx.fillStyle = adjustHex(baseHex, shade - 0.03);
        ctx.fillRect(c * cw + offsetX + 2, r * rh + 2, cw - 4, rh - 4);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2.5, 1.5);
  tex.anisotropy = Math.min(8, maxAnisotropy);
  wallCache.set(key, tex);
  return tex;
}

export function getContactShadowTexture(): THREE.CanvasTexture {
  if (shadowTextureCache) return shadowTextureCache;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.48);
  grad.addColorStop(0, 'rgba(28, 25, 23, 0.34)');
  grad.addColorStop(0.55, 'rgba(28, 25, 23, 0.12)');
  grad.addColorStop(1, 'rgba(28, 25, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  shadowTextureCache = tex;
  return tex;
}

export function disposeProceduralTextures(): void {
  floorCache.forEach((t) => t.dispose());
  floorCache.clear();
  wallCache.forEach((t) => t.dispose());
  wallCache.clear();
  shadowTextureCache?.dispose();
  shadowTextureCache = null;
}
