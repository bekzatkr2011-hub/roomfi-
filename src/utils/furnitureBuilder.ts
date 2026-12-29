import * as THREE from 'three';
import type { FurnitureItem, FurnitureType } from '../types/room';
import { CATALOG_MAP } from '../data/catalog';
import { getContactShadowTexture } from './textures';

function shiftColor(hex: string, lightnessDelta: number): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  hsl.l = THREE.MathUtils.clamp(hsl.l + lightnessDelta, 0.04, 0.96);
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return c;
}

function makeMat(
  color: string | number | THREE.Color,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {},
  isPrimary = false
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.04,
    ...opts,
  });
  mat.userData.isPrimaryColor = isPrimary;
  return mat;
}

function addShadowMesh(
  group: THREE.Group,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x: number,
  y: number,
  z: number,
  cast = true,
  receive = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  group.add(mesh);
  return mesh;
}

function addContactShadow(group: THREE.Group, w: number, d: number, opacity = 0.42): void {
  const geo = new THREE.PlaneGeometry(w * 1.18, d * 1.18);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshBasicMaterial({
    map: getContactShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.004;
  mesh.userData.ignoreRaycast = true;
  mesh.renderOrder = 1;
  group.add(mesh);
}

/** Builds a rich composite 3–12+ part THREE.Group pivoted at bottom-center (y=0). */
export function buildFurnitureGroup(item: FurnitureItem): THREE.Group {
  const group = new THREE.Group();
  group.userData.itemId = item.id;
  group.userData.itemType = item.type;

  const primaryHex = item.color || CATALOG_MAP[item.type].defaultColor;
  const darkWoodMat = makeMat(0x5b4636, { roughness: 0.62, metalness: 0.05 });
  const warmWoodMat = makeMat(0xb3916e, { roughness: 0.65, metalness: 0.03 });
  const blackMetalMat = makeMat(0x26272a, { roughness: 0.32, metalness: 0.85 });
  const brassMat = makeMat(0xc8a972, { roughness: 0.25, metalness: 0.9 });
  const whiteLinenMat = makeMat(0xf4f0e8, { roughness: 0.94, metalness: 0 });

  switch (item.type) {
    case 'bed': {
      addContactShadow(group, 1.95, 2.25, 0.46);
      const frameMat = makeMat(0x8e7256, { roughness: 0.66, metalness: 0.03 });
      const headboardMat = makeMat(shiftColor(primaryHex, -0.05), { roughness: 0.88, metalness: 0 }, true);
      const blanketMat = makeMat(primaryHex, { roughness: 0.92, metalness: 0 }, true);
      const accentPillowMat = makeMat(shiftColor(primaryHex, -0.14), { roughness: 0.9, metalness: 0 });

      // 4 legs
      [
        [-0.82, -0.94],
        [0.82, -0.94],
        [-0.82, 0.94],
        [0.82, 0.94],
      ].forEach(([lx, lz]) => {
        addShadowMesh(group, new THREE.CylinderGeometry(0.04, 0.03, 0.16, 12), darkWoodMat, lx, 0.08, lz);
      });
      // Bed base frame
      addShadowMesh(group, new THREE.BoxGeometry(1.82, 0.2, 2.08), frameMat, 0, 0.25, 0);
      // Upholstered headboard
      addShadowMesh(group, new THREE.BoxGeometry(1.9, 1.02, 0.14), headboardMat, 0, 0.56, -0.98);
      // Mattress
      addShadowMesh(group, new THREE.BoxGeometry(1.68, 0.22, 1.92), whiteLinenMat, 0, 0.45, 0.03);
      // Duvet / blanket folded
      addShadowMesh(group, new THREE.BoxGeometry(1.74, 0.12, 1.32), blanketMat, 0, 0.57, 0.34);
      // Throw strip
      addShadowMesh(group, new THREE.BoxGeometry(1.76, 0.08, 0.38), accentPillowMat, 0, 0.62, 0.72);
      // Main pillows
      addShadowMesh(group, new THREE.BoxGeometry(0.68, 0.16, 0.42), whiteLinenMat, -0.4, 0.62, -0.62);
      addShadowMesh(group, new THREE.BoxGeometry(0.68, 0.16, 0.42), whiteLinenMat, 0.4, 0.62, -0.62);
      // Accent pillows
      addShadowMesh(group, new THREE.BoxGeometry(0.46, 0.2, 0.22), accentPillowMat, -0.35, 0.66, -0.38);
      addShadowMesh(group, new THREE.BoxGeometry(0.46, 0.2, 0.22), accentPillowMat, 0.35, 0.66, -0.38);
      break;
    }

    case 'sofa': {
      addContactShadow(group, 2.35, 1.05, 0.44);
      const fabricMat = makeMat(primaryHex, { roughness: 0.9, metalness: 0.0 }, true);
      const cushionMat = makeMat(shiftColor(primaryHex, 0.04), { roughness: 0.92, metalness: 0.0 }, true);
      const pillowMat = makeMat(shiftColor(primaryHex, 0.16), { roughness: 0.94, metalness: 0.0 });

      // Legs
      [
        [-0.98, -0.36],
        [0.98, -0.36],
        [-0.98, 0.36],
        [0.98, 0.36],
      ].forEach(([lx, lz]) => {
        addShadowMesh(group, new THREE.CylinderGeometry(0.028, 0.022, 0.14, 10), blackMetalMat, lx, 0.07, lz);
      });
      // Lower deck
      addShadowMesh(group, new THREE.BoxGeometry(2.2, 0.18, 0.92), fabricMat, 0, 0.22, 0);
      // Backrest
      addShadowMesh(group, new THREE.BoxGeometry(2.2, 0.56, 0.2), fabricMat, 0, 0.56, -0.36);
      // Armrests
      addShadowMesh(group, new THREE.BoxGeometry(0.22, 0.4, 0.92), fabricMat, -0.99, 0.45, 0);
      addShadowMesh(group, new THREE.BoxGeometry(0.22, 0.4, 0.92), fabricMat, 0.99, 0.45, 0);
      // 3 Seat cushions
      for (let i = -1; i <= 1; i++) {
        addShadowMesh(group, new THREE.BoxGeometry(0.57, 0.16, 0.68), cushionMat, i * 0.59, 0.38, 0.1);
        addShadowMesh(group, new THREE.BoxGeometry(0.56, 0.36, 0.16), cushionMat, i * 0.59, 0.6, -0.2);
      }
      // Throw pillows
      const p1 = addShadowMesh(group, new THREE.BoxGeometry(0.32, 0.3, 0.1), pillowMat, -0.76, 0.61, -0.05);
      p1.rotation.set(-0.2, 0.25, 0.12);
      const p2 = addShadowMesh(group, new THREE.BoxGeometry(0.32, 0.3, 0.1), pillowMat, 0.76, 0.61, -0.05);
      p2.rotation.set(-0.2, -0.25, -0.12);
      break;
    }

    case 'wardrobe': {
      addContactShadow(group, 1.5, 0.72, 0.44);
      const bodyMat = makeMat(primaryHex, { roughness: 0.56, metalness: 0.04 }, true);
      const trimMat = makeMat(shiftColor(primaryHex, -0.08), { roughness: 0.52, metalness: 0.08 });

      // Plinth base
      addShadowMesh(group, new THREE.BoxGeometry(1.36, 0.1, 0.58), trimMat, 0, 0.05, 0);
      // Main cabinet carcass
      addShadowMesh(group, new THREE.BoxGeometry(1.38, 1.98, 0.6), bodyMat, 0, 1.09, -0.01);
      // Top cornice
      addShadowMesh(group, new THREE.BoxGeometry(1.44, 0.07, 0.64), trimMat, 0, 2.11, 0);
      // Two front doors
      addShadowMesh(group, new THREE.BoxGeometry(0.66, 1.92, 0.03), bodyMat, -0.34, 1.09, 0.3);
      addShadowMesh(group, new THREE.BoxGeometry(0.66, 1.92, 0.03), bodyMat, 0.34, 1.09, 0.3);
      // Recessed door seam
      addShadowMesh(group, new THREE.BoxGeometry(0.018, 1.92, 0.035), blackMetalMat, 0, 1.09, 0.3);
      // Brass vertical handles
      addShadowMesh(group, new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), brassMat, -0.07, 1.12, 0.34);
      addShadowMesh(group, new THREE.CylinderGeometry(0.012, 0.012, 0.42, 8), brassMat, 0.07, 1.12, 0.34);
      break;
    }

    case 'table': {
      addContactShadow(group, 1.42, 0.86, 0.38);
      const topMat = makeMat(primaryHex, { roughness: 0.48, metalness: 0.05 }, true);
      const legMat = makeMat(shiftColor(primaryHex, -0.14), { roughness: 0.55, metalness: 0.08 });

      // Tabletop
      addShadowMesh(group, new THREE.BoxGeometry(1.34, 0.055, 0.78), topMat, 0, 0.72, 0);
      // Under apron
      addShadowMesh(group, new THREE.BoxGeometry(1.16, 0.06, 0.6), legMat, 0, 0.67, 0);
      // Tapered architectural legs
      [
        [-0.54, -0.26],
        [0.54, -0.26],
        [-0.54, 0.26],
        [0.54, 0.26],
      ].forEach(([lx, lz]) => {
        addShadowMesh(group, new THREE.CylinderGeometry(0.032, 0.022, 0.68, 12), legMat, lx, 0.34, lz);
      });
      // Center ceramic vase accent
      addShadowMesh(group, new THREE.CylinderGeometry(0.045, 0.062, 0.2, 16), whiteLinenMat, 0, 0.84, 0);
      addShadowMesh(group, new THREE.CylinderGeometry(0.022, 0.045, 0.06, 16), whiteLinenMat, 0, 0.96, 0);
      break;
    }

    case 'chair': {
      addContactShadow(group, 0.58, 0.58, 0.32);
      const seatMat = makeMat(primaryHex, { roughness: 0.78, metalness: 0.02 }, true);
      const legMat = makeMat(0x5b4636, { roughness: 0.58, metalness: 0.06 });

      // Seat cushion
      addShadowMesh(group, new THREE.BoxGeometry(0.46, 0.06, 0.44), seatMat, 0, 0.45, 0);
      // Backrest uprights
      addShadowMesh(group, new THREE.CylinderGeometry(0.018, 0.018, 0.4, 8), legMat, -0.19, 0.63, -0.19);
      addShadowMesh(group, new THREE.CylinderGeometry(0.018, 0.018, 0.4, 8), legMat, 0.19, 0.63, -0.19);
      // Curved-style top slat
      addShadowMesh(group, new THREE.BoxGeometry(0.46, 0.16, 0.045), seatMat, 0, 0.74, -0.19);
      // 4 legs
      [
        [-0.19, -0.17],
        [0.19, -0.17],
        [-0.19, 0.17],
        [0.19, 0.17],
      ].forEach(([lx, lz]) => {
        addShadowMesh(group, new THREE.CylinderGeometry(0.02, 0.015, 0.43, 10), legMat, lx, 0.215, lz);
      });
      break;
    }

    case 'tv': {
      addContactShadow(group, 1.78, 0.54, 0.42);
      const consoleMat = makeMat(primaryHex, { roughness: 0.55, metalness: 0.04 }, true);
      const screenMat = makeMat(0x14171c, { roughness: 0.14, metalness: 0.2, emissive: 0x161d28, emissiveIntensity: 0.35 });

      // Legs
      [-0.72, 0.72].forEach((lx) => {
        [-0.14, 0.14].forEach((lz) => {
          addShadowMesh(group, new THREE.CylinderGeometry(0.02, 0.016, 0.14, 10), blackMetalMat, lx, 0.07, lz);
        });
      });
      // Media console body
      addShadowMesh(group, new THREE.BoxGeometry(1.68, 0.34, 0.42), consoleMat, 0, 0.31, 0);
      // Front door grooves
      [-0.42, 0, 0.42].forEach((gx) => {
        addShadowMesh(group, new THREE.BoxGeometry(0.012, 0.3, 0.02), blackMetalMat, gx, 0.31, 0.215);
      });
      // Brass handles
      [-0.12, 0.12].forEach((hx) => {
        addShadowMesh(group, new THREE.BoxGeometry(0.08, 0.015, 0.025), brassMat, hx, 0.36, 0.22);
      });
      // TV stand neck & foot
      addShadowMesh(group, new THREE.BoxGeometry(0.46, 0.02, 0.22), blackMetalMat, 0, 0.49, 0);
      addShadowMesh(group, new THREE.BoxGeometry(0.14, 0.14, 0.04), blackMetalMat, 0, 0.56, -0.02);
      // TV bezel & panel
      addShadowMesh(group, new THREE.BoxGeometry(1.38, 0.78, 0.045), blackMetalMat, 0, 0.94, -0.02);
      addShadowMesh(group, new THREE.BoxGeometry(1.32, 0.72, 0.01), screenMat, 0, 0.94, 0.008, false, false);
      break;
    }

    case 'pc_desk': {
      addContactShadow(group, 1.72, 0.8, 0.42);
      const topMat = makeMat(primaryHex, { roughness: 0.48, metalness: 0.05 }, true);
      const screenGlowMat = makeMat(0x16222c, {
        roughness: 0.16,
        metalness: 0.25,
        emissive: 0x3b7c8a,
        emissiveIntensity: 0.45,
      });

      // Steel desk legs (frame sides)
      [-0.74, 0.74].forEach((lx) => {
        addShadowMesh(group, new THREE.BoxGeometry(0.05, 0.71, 0.62), blackMetalMat, lx, 0.355, 0);
      });
      // Crossbar
      addShadowMesh(group, new THREE.BoxGeometry(1.44, 0.045, 0.045), blackMetalMat, 0, 0.62, -0.26);
      // Desktop surface
      addShadowMesh(group, new THREE.BoxGeometry(1.62, 0.045, 0.72), topMat, 0, 0.73, 0);
      // Desk mat
      addShadowMesh(group, new THREE.BoxGeometry(0.84, 0.008, 0.34), makeMat(0x232528, { roughness: 0.92 }), -0.1, 0.757, 0.14, false, true);
      // Keyboard & mouse
      addShadowMesh(group, new THREE.BoxGeometry(0.36, 0.018, 0.13), makeMat(0x2d3035, { roughness: 0.42 }), -0.14, 0.768, 0.13);
      addShadowMesh(group, new THREE.BoxGeometry(0.06, 0.022, 0.1), blackMetalMat, 0.17, 0.768, 0.13);
      // Dual monitors
      [-0.3, 0.26].forEach((mx, idx) => {
        const monGroup = new THREE.Group();
        monGroup.position.set(mx, 0.75, -0.18);
        monGroup.rotation.y = idx === 0 ? 0.14 : -0.16;
        addShadowMesh(monGroup, new THREE.BoxGeometry(0.14, 0.018, 0.12), blackMetalMat, 0, 0.009, 0);
        addShadowMesh(monGroup, new THREE.BoxGeometry(0.032, 0.2, 0.03), blackMetalMat, 0, 0.11, -0.02);
        addShadowMesh(monGroup, new THREE.BoxGeometry(0.54, 0.32, 0.025), blackMetalMat, 0, 0.3, 0.01);
        addShadowMesh(monGroup, new THREE.BoxGeometry(0.5, 0.28, 0.008), screenGlowMat, 0, 0.3, 0.025, false, false);
        group.add(monGroup);
      });
      // PC Tower
      addShadowMesh(group, new THREE.BoxGeometry(0.22, 0.44, 0.42), blackMetalMat, 0.64, 0.97, -0.08);
      addShadowMesh(
        group,
        new THREE.BoxGeometry(0.015, 0.36, 0.34),
        makeMat(0x4cb8c4, { roughness: 0.18, metalness: 0.1, emissive: 0x3b9aa6, emissiveIntensity: 0.6 }),
        0.53,
        0.97,
        -0.08,
        false,
        false
      );
      break;
    }

    case 'gaming_chair': {
      addContactShadow(group, 0.74, 0.74, 0.38);
      const seatMat = makeMat(primaryHex, { roughness: 0.55, metalness: 0.08 }, true);
      const accentMat = makeMat(shiftColor(primaryHex, 0.12), { roughness: 0.58, metalness: 0.06 });

      // 5-star wheel base
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2;
        const spoke = addShadowMesh(group, new THREE.BoxGeometry(0.32, 0.03, 0.04), blackMetalMat, Math.cos(angle) * 0.16, 0.09, Math.sin(angle) * 0.16);
        spoke.rotation.y = -angle;
        addShadowMesh(group, new THREE.CylinderGeometry(0.03, 0.03, 0.025, 10), blackMetalMat, Math.cos(angle) * 0.3, 0.04, Math.sin(angle) * 0.3);
      }
      // Piston
      addShadowMesh(group, new THREE.CylinderGeometry(0.032, 0.032, 0.32, 12), blackMetalMat, 0, 0.26, 0);
      // Seat pan
      addShadowMesh(group, new THREE.BoxGeometry(0.54, 0.09, 0.5), seatMat, 0, 0.46, 0.02);
      // Side bolsters
      addShadowMesh(group, new THREE.BoxGeometry(0.09, 0.1, 0.48), accentMat, -0.25, 0.5, 0.02);
      addShadowMesh(group, new THREE.BoxGeometry(0.09, 0.1, 0.48), accentMat, 0.25, 0.5, 0.02);
      // Armrests
      [-0.31, 0.31].forEach((ax) => {
        addShadowMesh(group, new THREE.BoxGeometry(0.035, 0.24, 0.035), blackMetalMat, ax, 0.58, 0.02);
        addShadowMesh(group, new THREE.BoxGeometry(0.08, 0.03, 0.28), blackMetalMat, ax, 0.7, 0.04);
      });
      // High ergonomic backrest
      const back = addShadowMesh(group, new THREE.BoxGeometry(0.5, 0.78, 0.09), seatMat, 0, 0.88, -0.22);
      back.rotation.x = -0.1;
      // Lumbar & headrest cushions
      addShadowMesh(group, new THREE.BoxGeometry(0.32, 0.14, 0.07), accentMat, 0, 0.64, -0.14);
      addShadowMesh(group, new THREE.BoxGeometry(0.28, 0.14, 0.07), accentMat, 0, 1.2, -0.2);
      break;
    }

    case 'rug': {
      const rugMat = makeMat(primaryHex, { roughness: 0.96, metalness: 0 }, true);
      const borderMat = makeMat(shiftColor(primaryHex, -0.08), { roughness: 0.96, metalness: 0 });
      addShadowMesh(group, new THREE.BoxGeometry(2.6, 0.018, 1.8), rugMat, 0, 0.012, 0, false, true);
      // Subtle inset border frame
      addShadowMesh(group, new THREE.BoxGeometry(2.38, 0.02, 0.06), borderMat, 0, 0.013, -0.78, false, true);
      addShadowMesh(group, new THREE.BoxGeometry(2.38, 0.02, 0.06), borderMat, 0, 0.013, 0.78, false, true);
      addShadowMesh(group, new THREE.BoxGeometry(0.06, 0.02, 1.62), borderMat, -1.16, 0.013, 0, false, true);
      addShadowMesh(group, new THREE.BoxGeometry(0.06, 0.02, 1.62), borderMat, 1.16, 0.013, 0, false, true);
      break;
    }

    case 'lamp': {
      addContactShadow(group, 0.5, 0.5, 0.34);
      const shadeMat = makeMat(
        primaryHex,
        {
          roughness: 0.85,
          metalness: 0,
          emissive: new THREE.Color('#ffd8a3'),
          emissiveIntensity: 0.42,
          side: THREE.DoubleSide,
        },
        true
      );
      // Heavy marble/metal base
      addShadowMesh(group, new THREE.CylinderGeometry(0.18, 0.2, 0.045, 24), blackMetalMat, 0, 0.022, 0);
      // Brass stem
      addShadowMesh(group, new THREE.CylinderGeometry(0.018, 0.022, 1.38, 12), brassMat, 0, 0.72, 0);
      // Top finial
      addShadowMesh(group, new THREE.SphereGeometry(0.028, 12, 12), brassMat, 0, 1.62, 0);
      // Glowing drum shade
      addShadowMesh(group, new THREE.CylinderGeometry(0.19, 0.23, 0.34, 24, 1, true), shadeMat, 0, 1.44, 0, false, false);
      // Warm bulb core
      addShadowMesh(
        group,
        new THREE.SphereGeometry(0.055, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0xffe8c2 }),
        0,
        1.42,
        0,
        false,
        false
      );
      break;
    }

    case 'shelf': {
      addContactShadow(group, 1.24, 0.46, 0.4);
      const frameMat = makeMat(primaryHex, { roughness: 0.58, metalness: 0.05 }, true);
      // Vertical side panels
      addShadowMesh(group, new THREE.BoxGeometry(0.045, 1.84, 0.34), frameMat, -0.55, 0.92, 0);
      addShadowMesh(group, new THREE.BoxGeometry(0.045, 1.84, 0.34), frameMat, 0.55, 0.92, 0);
      // Horizontal shelves
      const levels = [0.06, 0.46, 0.88, 1.32, 1.78];
      levels.forEach((ly) => {
        addShadowMesh(group, new THREE.BoxGeometry(1.14, 0.04, 0.34), frameMat, 0, ly, 0);
      });
      // Decorative books & vessels
      const bookColors = [0xc9bba8, 0x7b6a58, 0x45494e, 0xd8d0c4, 0x99795c];
      for (let i = 0; i < 5; i++) {
        addShadowMesh(
          group,
          new THREE.BoxGeometry(0.05, 0.22 + (i % 2) * 0.05, 0.2),
          makeMat(bookColors[i], { roughness: 0.85 }),
          -0.36 + i * 0.065,
          0.6,
          0
        );
      }
      addShadowMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 0.22, 16), whiteLinenMat, 0.28, 1.01, 0);
      addShadowMesh(group, new THREE.BoxGeometry(0.28, 0.16, 0.22), warmWoodMat, -0.22, 1.42, 0);
      break;
    }

    case 'plant': {
      addContactShadow(group, 0.58, 0.58, 0.36);
      const potMat = makeMat(primaryHex, { roughness: 0.72, metalness: 0.02 }, true);
      const soilMat = makeMat(0x3a2d24, { roughness: 0.96 });
      const leafMatA = makeMat(0x4f6d4a, { roughness: 0.62, metalness: 0.02 });
      const leafMatB = makeMat(0x3e593a, { roughness: 0.68, metalness: 0.02 });

      // Ceramic pot
      addShadowMesh(group, new THREE.CylinderGeometry(0.21, 0.15, 0.36, 20), potMat, 0, 0.18, 0);
      // Pot rim
      addShadowMesh(group, new THREE.CylinderGeometry(0.225, 0.215, 0.04, 20), potMat, 0, 0.35, 0);
      // Soil
      addShadowMesh(group, new THREE.CylinderGeometry(0.19, 0.19, 0.03, 18), soilMat, 0, 0.34, 0, false, true);

      // Sculpted stems & leaves
      const stems = [
        { ang: 0.2, lean: 0.22, h: 0.74, s: 1.0 },
        { ang: 1.4, lean: 0.34, h: 0.66, s: 0.9 },
        { ang: 2.5, lean: 0.28, h: 0.84, s: 1.1 },
        { ang: 3.7, lean: 0.36, h: 0.6, s: 0.88 },
        { ang: 4.8, lean: 0.25, h: 0.78, s: 1.0 },
        { ang: 5.7, lean: 0.14, h: 0.92, s: 0.95 },
      ];
      stems.forEach((st, idx) => {
        const sg = new THREE.Group();
        sg.position.set(0, 0.34, 0);
        sg.rotation.y = st.ang;
        const stalk = addShadowMesh(
          sg,
          new THREE.CylinderGeometry(0.012, 0.018, st.h, 8),
          leafMatB,
          Math.sin(st.lean) * st.h * 0.45,
          Math.cos(st.lean) * st.h * 0.45,
          0
        );
        stalk.rotation.z = -st.lean;

        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.16 * st.s, 14, 10), idx % 2 === 0 ? leafMatA : leafMatB);
        leaf.scale.set(1.35, 0.18, 0.95);
        leaf.position.set(Math.sin(st.lean) * st.h * 0.92, Math.cos(st.lean) * st.h * 0.92, 0);
        leaf.rotation.z = -st.lean * 1.1;
        leaf.castShadow = true;
        leaf.receiveShadow = true;
        sg.add(leaf);
        group.add(sg);
      });
      break;
    }
  }

  group.position.set(item.position.x, item.position.y, item.position.z);
  group.rotation.set(item.rotation.x, item.rotation.y, item.rotation.z);
  group.scale.set(item.scale.x, item.scale.y, item.scale.z);

  return group;
}

/** Updates primary-colored materials on an existing furniture group without rebuilding geometry. */
export function updateFurnitureColor(group: THREE.Group, hex: string): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
      if (child.material.userData.isPrimaryColor) {
        child.material.color.set(hex);
      }
    }
  });
}

export function disposeObject3D(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        child.material.forEach((m) => m.dispose());
      } else {
        child.material.dispose();
      }
    }
  });
}

export function getFurnitureLabel(type: FurnitureType): string {
  return CATALOG_MAP[type]?.name ?? type;
}
