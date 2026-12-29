import { createFurnitureId } from '../data/catalog';
import { STYLE_PRESETS } from '../data/styles';
import type { FurnitureItem, RoomConfig, RoomProject } from '../types/room';
import { createDefaultRoomConfig } from './roomGeometry';

const STORAGE_KEY = 'roomify_projects_v1';

export function buildProjectFromStyle(styleId: string, customName?: string): RoomProject {
  const style = STYLE_PRESETS.find((s) => s.id === styleId) ?? STYLE_PRESETS[0];
  const now = new Date().toISOString();
  const baseRoom = createDefaultRoomConfig();

  const room: RoomConfig = {
    ...baseRoom,
    width: style.recommendedSize.width,
    length: style.recommendedSize.length,
    wallColor: style.wallColor,
    wallTexture: style.wallTexture,
    floorType: style.floorType,
    floorColor: style.floorColor,
    lightingMode: style.lightingMode,
    ceilingLightColor: style.ceilingLightColor,
    ceilingLightIntensity: style.ceilingLightIntensity,
    ledEnabled: style.ledEnabled,
    ledColor: style.ledColor,
  };

  const items: FurnitureItem[] = style.items.map((item) => ({
    ...item,
    id: createFurnitureId(item.type),
    position: { ...item.position },
    rotation: { ...item.rotation },
    scale: { ...item.scale },
  }));

  return {
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: customName || `Проект · ${style.subtitle}`,
    styleId: style.id,
    createdAt: now,
    updatedAt: now,
    room,
    items,
  };
}

export function createEmptyProject(name = 'Новая комната'): RoomProject {
  const now = new Date().toISOString();
  return {
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    createdAt: now,
    updatedAt: now,
    room: createDefaultRoomConfig(),
    items: [],
  };
}

export function loadProjects(): RoomProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn('Could not load projects from LocalStorage:', err);
  }

  const seeded = [
    buildProjectFromStyle('scandinavian', 'Скандинавская спальня'),
    buildProjectFromStyle('modern', 'Гостиная Modern'),
    buildProjectFromStyle('gaming', 'Игровая комната'),
  ];
  saveProjects(seeded);
  return seeded;
}

export function saveProjects(projects: RoomProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  } catch (err) {
    console.warn('Could not save projects to LocalStorage:', err);
  }
}

export function duplicateProject(project: RoomProject): RoomProject {
  const now = new Date().toISOString();
  return {
    ...project,
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: `${project.name} (копия)`,
    createdAt: now,
    updatedAt: now,
    room: {
      ...project.room,
      openings: project.room.openings.map((o) => ({ ...o, id: `op_${Math.random().toString(36).slice(2, 7)}` })),
    },
    items: project.items.map((item) => ({
      ...item,
      id: createFurnitureId(item.type),
      position: { ...item.position },
      rotation: { ...item.rotation },
      scale: { ...item.scale },
    })),
  };
}

export function exportProjectToJson(project: RoomProject): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = project.name.toLowerCase().replace(/[^a-zа-яё0-9]+/gi, '_').slice(0, 40) || 'roomify_project';
  a.href = url;
  a.download = `${safeName}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export function validateImportedProject(raw: unknown): RoomProject | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<RoomProject>;
  if (!candidate.room || !Array.isArray(candidate.items)) return null;
  const now = new Date().toISOString();
  const baseRoom = createDefaultRoomConfig();

  return {
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: typeof candidate.name === 'string' && candidate.name.trim() ? candidate.name.trim() : 'Импортированный проект',
    styleId: typeof candidate.styleId === 'string' ? candidate.styleId : undefined,
    createdAt: now,
    updatedAt: now,
    room: {
      ...baseRoom,
      ...candidate.room,
      openings: Array.isArray(candidate.room.openings) ? candidate.room.openings : baseRoom.openings,
    },
    items: candidate.items
      .filter((it) => it && typeof it.type === 'string' && it.position && it.rotation && it.scale)
      .map((it) => ({
        id: createFurnitureId(it.type),
        type: it.type,
        position: {
          x: Number(it.position.x) || 0,
          y: Number(it.position.y) || 0,
          z: Number(it.position.z) || 0,
        },
        rotation: {
          x: Number(it.rotation.x) || 0,
          y: Number(it.rotation.y) || 0,
          z: Number(it.rotation.z) || 0,
        },
        scale: {
          x: Math.max(0.4, Math.min(2.5, Number(it.scale.x) || 1)),
          y: Math.max(0.4, Math.min(2.5, Number(it.scale.y) || 1)),
          z: Math.max(0.4, Math.min(2.5, Number(it.scale.z) || 1)),
        },
        color: typeof it.color === 'string' ? it.color : '#C5B6A2',
      })),
  };
}

/** Encodes a project into a compact URL hash string for sharing. */
export function buildShareUrl(project: RoomProject): string {
  try {
    const payload = JSON.stringify({
      n: project.name,
      r: project.room,
      i: project.items,
    });
    const bytes = new TextEncoder().encode(payload);
    let binary = '';
    bytes.forEach((b) => {
      binary += String.fromCharCode(b);
    });
    const encoded = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const url = new URL(window.location.href);
    url.hash = `share=${encoded}`;
    return url.toString();
  } catch {
    return window.location.href;
  }
}

export function parseShareUrlHash(): RoomProject | null {
  try {
    const hash = window.location.hash;
    if (!hash.startsWith('#share=')) return null;
    const raw = hash.slice(7).replace(/-/g, '+').replace(/_/g, '/');
    const pad = raw.length % 4 === 0 ? '' : '='.repeat(4 - (raw.length % 4));
    const binary = atob(raw + pad);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as { n?: string; r?: RoomConfig; i?: FurnitureItem[] };
    return validateImportedProject({
      name: parsed.n || 'Общий проект ROOMIFY',
      room: parsed.r,
      items: parsed.i,
    });
  } catch {
    return null;
  }
}
