import type { OpeningConfig, RoomConfig, WallSide } from '../types/room';

export interface Point2D {
  x: number;
  z: number;
}

export interface WallSegment2D {
  side: WallSide;
  /** Unique identifier for rendering */
  id: string;
  start: Point2D;
  end: Point2D;
  length: number;
  /** Unit normal pointing inward toward the room interior */
  inwardX: number;
  inwardZ: number;
  /** Rotation around Y axis so local +X runs from start->end and local +Z points inward */
  rotationY: number;
  centerX: number;
  centerZ: number;
}

/**
 * Returns the clockwise floor polygon vertices in XZ space centered around (0, 0).
 * Both rectangular and L-shaped rooms share this single geometry definition.
 */
export function getRoomPolygon(room: RoomConfig): Point2D[] {
  const hw = room.width / 2;
  const hl = room.length / 2;

  if (room.shape === 'l-shape') {
    const cw = Math.min(Math.max(1.0, room.cutWidth), room.width - 1.5);
    const cl = Math.min(Math.max(1.0, room.cutLength), room.length - 1.5);
    return [
      { x: -hw, z: -hl },
      { x: hw, z: -hl },
      { x: hw, z: hl - cl },
      { x: hw - cw, z: hl - cl },
      { x: hw - cw, z: hl },
      { x: -hw, z: hl },
    ];
  }

  return [
    { x: -hw, z: -hl },
    { x: hw, z: -hl },
    { x: hw, z: hl },
    { x: -hw, z: hl },
  ];
}

export function getRoomArea(room: RoomConfig): number {
  const base = room.width * room.length;
  if (room.shape === 'l-shape') {
    const cw = Math.min(Math.max(1.0, room.cutWidth), room.width - 1.5);
    const cl = Math.min(Math.max(1.0, room.cutLength), room.length - 1.5);
    return Number((base - cw * cl).toFixed(1));
  }
  return Number(base.toFixed(1));
}

/**
 * Returns the architectural exterior wall segments matching the room polygon.
 * For clean isometric viewing, 'back' and 'left' walls are always primary; 'right' and
 * 'front' segments can be rendered cutaway/lower in 3D when needed.
 */
export function getWallSegments(room: RoomConfig): WallSegment2D[] {
  const hw = room.width / 2;
  const hl = room.length / 2;
  const cw = Math.min(Math.max(1.0, room.cutWidth), room.width - 1.5);
  const cl = Math.min(Math.max(1.0, room.cutLength), room.length - 1.5);

  const makeSegment = (
    id: string,
    side: WallSide,
    ax: number,
    az: number,
    bx: number,
    bz: number,
    inwardX: number,
    inwardZ: number
  ): WallSegment2D => {
    const dx = bx - ax;
    const dz = bz - az;
    const length = Math.hypot(dx, dz);
    const rotationY = Math.atan2(-dz, dx);
    return {
      id,
      side,
      start: { x: ax, z: az },
      end: { x: bx, z: bz },
      length,
      inwardX,
      inwardZ,
      rotationY,
      centerX: (ax + bx) / 2,
      centerZ: (az + bz) / 2,
    };
  };

  if (room.shape === 'l-shape') {
    return [
      makeSegment('wall_back', 'back', -hw, -hl, hw, -hl, 0, 1),
      makeSegment('wall_left', 'left', -hw, hl, -hw, -hl, 1, 0),
      makeSegment('wall_right_main', 'right', hw, -hl, hw, hl - cl, -1, 0),
      makeSegment('wall_notch_h', 'front', hw - cw, hl - cl, hw, hl - cl, 0, -1),
      makeSegment('wall_notch_v', 'right', hw - cw, hl, hw - cw, hl - cl, -1, 0),
      makeSegment('wall_front_main', 'front', -hw, hl, hw - cw, hl, 0, -1),
    ];
  }

  return [
    makeSegment('wall_back', 'back', -hw, -hl, hw, -hl, 0, 1),
    makeSegment('wall_left', 'left', -hw, hl, -hw, -hl, 1, 0),
    makeSegment('wall_right', 'right', hw, -hl, hw, hl, -1, 0),
    makeSegment('wall_front', 'front', -hw, hl, hw, hl, 0, -1),
  ];
}

/** Checks whether a point lies inside the room floor polygon (with optional inner padding). */
export function isInsideRoom(x: number, z: number, room: RoomConfig, padding = 0.2): boolean {
  const hw = room.width / 2 - padding;
  const hl = room.length / 2 - padding;
  if (x < -hw || x > hw || z < -hl || z > hl) return false;

  if (room.shape === 'l-shape') {
    const cw = Math.min(Math.max(1.0, room.cutWidth), room.width - 1.5);
    const cl = Math.min(Math.max(1.0, room.cutLength), room.length - 1.5);
    if (x > room.width / 2 - cw - padding && z > room.length / 2 - cl - padding) {
      return false;
    }
  }
  return true;
}

/** Clamps a point (x, z) inside the room boundary, handling L-shape cutout smoothly. */
export function clampToRoom(x: number, z: number, room: RoomConfig, padding = 0.35): Point2D {
  const hw = Math.max(0.5, room.width / 2 - padding);
  const hl = Math.max(0.5, room.length / 2 - padding);

  let cx = Math.max(-hw, Math.min(hw, x));
  let cz = Math.max(-hl, Math.min(hl, z));

  if (room.shape === 'l-shape') {
    const cw = Math.min(Math.max(1.0, room.cutWidth), room.width - 1.5);
    const cl = Math.min(Math.max(1.0, room.cutLength), room.length - 1.5);
    const notchX = room.width / 2 - cw - padding;
    const notchZ = room.length / 2 - cl - padding;

    if (cx > notchX && cz > notchZ) {
      const dx = cx - notchX;
      const dz = cz - notchZ;
      if (dx < dz) {
        cx = notchX;
      } else {
        cz = notchZ;
      }
    }
  }

  return { x: Number(cx.toFixed(2)), z: Number(cz.toFixed(2)) };
}

export function snapValue(value: number, step = 0.1): number {
  return Number((Math.round(value / step) * step).toFixed(2));
}

export function distanceBetweenPoints(a: Point2D, b: Point2D): number {
  return Number(Math.hypot(b.x - a.x, b.z - a.z).toFixed(2));
}

export function getDefaultOpenings(): OpeningConfig[] {
  return [
    {
      id: 'win_1',
      kind: 'window',
      wall: 'left',
      offset: -0.05,
      width: 1.55,
      height: 1.35,
      sillHeight: 0.85,
    },
    {
      id: 'door_1',
      kind: 'door',
      wall: 'back',
      offset: 0.34,
      width: 0.9,
      height: 2.08,
      sillHeight: 0,
    },
  ];
}

export function createDefaultRoomConfig(): RoomConfig {
  return {
    shape: 'rectangular',
    width: 5.6,
    length: 4.6,
    height: 2.8,
    cutWidth: 2.1,
    cutLength: 1.9,
    wallColor: '#F3EFE9',
    wallTexture: 'plaster',
    floorType: 'herringbone',
    floorColor: '#DCC9AF',
    ceilingLightColor: '#FFF6E8',
    ceilingLightIntensity: 1.05,
    lightingMode: 'day',
    ledEnabled: false,
    ledColor: '#F3C78F',
    openings: getDefaultOpenings(),
  };
}
