export type AppPage = 'home' | 'editor' | 'projects' | 'styles' | 'ai';

export type RoomShape = 'rectangular' | 'l-shape';

export type FloorType =
  | 'oak'
  | 'herringbone'
  | 'walnut'
  | 'concrete'
  | 'marble'
  | 'tile'
  | 'tatami';

export type WallTexture = 'plaster' | 'wallpaper' | 'brick' | 'limewash';

export type LightingMode = 'day' | 'warm' | 'evening' | 'studio';

export type WallSide = 'back' | 'left' | 'right' | 'front';

export type FurnitureType =
  | 'bed'
  | 'sofa'
  | 'wardrobe'
  | 'table'
  | 'chair'
  | 'tv'
  | 'pc_desk'
  | 'gaming_chair'
  | 'rug'
  | 'lamp'
  | 'shelf'
  | 'plant';

export interface OpeningConfig {
  id: string;
  kind: 'window' | 'door';
  wall: WallSide;
  /** Offset along the wall from -0.4 to +0.4 (normalized fraction of wall length) */
  offset: number;
  width: number;
  height: number;
  sillHeight: number;
}

export interface RoomConfig {
  shape: RoomShape;
  width: number; // X dimension (meters)
  length: number; // Z dimension (meters)
  height: number; // Y dimension (meters)
  /** Front-right cutout dimensions when shape === 'l-shape' */
  cutWidth: number;
  cutLength: number;
  wallColor: string;
  wallTexture: WallTexture;
  floorType: FloorType;
  floorColor: string;
  ceilingLightColor: string;
  ceilingLightIntensity: number;
  lightingMode: LightingMode;
  ledEnabled: boolean;
  ledColor: string;
  openings: OpeningConfig[];
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface FurnitureItem {
  id: string;
  type: FurnitureType;
  position: Vec3;
  /** Euler rotation in radians */
  rotation: Vec3;
  scale: Vec3;
  color: string;
  label?: string;
}

export interface RoomProject {
  id: string;
  name: string;
  styleId?: string;
  updatedAt: string;
  createdAt: string;
  room: RoomConfig;
  items: FurnitureItem[];
}

export interface FurnitureCatalogEntry {
  type: FurnitureType;
  name: string;
  category: string;
  description: string;
  /** Approximate footprint width (X) and depth (Z) in meters */
  width: number;
  depth: number;
  height: number;
  defaultColor: string;
  swatches: string[];
  isFloorCovering?: boolean;
}

export interface StylePreset {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  image?: string;
  palette: string[];
  wallColor: string;
  wallTexture: WallTexture;
  floorType: FloorType;
  floorColor: string;
  lightingMode: LightingMode;
  ceilingLightColor: string;
  ceilingLightIntensity: number;
  ledEnabled: boolean;
  ledColor: string;
  materialsSummary: string;
  recommendedSize: { width: number; length: number };
  items: Omit<FurnitureItem, 'id'>[];
}

export interface AIPlanItem {
  type: FurnitureType;
  x: number;
  z: number;
  rotationY: number;
  color: string;
  scale?: number;
  note?: string;
}

export interface AIPlanResponse {
  title: string;
  summary: string;
  styleName: string;
  wallColor: string;
  wallTexture: WallTexture;
  floorColor: string;
  floorType: FloorType;
  lightingMode: LightingMode;
  ceilingLightColor: string;
  ledEnabled: boolean;
  ledColor: string;
  items: AIPlanItem[];
}

export type CameraPreset = 'overview' | 'top' | 'cornerA' | 'cornerB' | 'front';
