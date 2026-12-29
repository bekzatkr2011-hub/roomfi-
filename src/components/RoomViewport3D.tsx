import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import type { CameraPreset, FurnitureItem, OpeningConfig, RoomConfig } from '../types/room';
import { buildFurnitureGroup, disposeObject3D, updateFurnitureColor } from '../utils/furnitureBuilder';
import {
  clampToRoom,
  distanceBetweenPoints,
  getRoomPolygon,
  getWallSegments,
  snapValue,
} from '../utils/roomGeometry';
import { getFloorTexture, getWallTexture } from '../utils/textures';

export interface RoomViewport3DHandle {
  capturePng: () => string | null;
  setCameraPreset: (preset: CameraPreset) => void;
}

interface RoomViewport3DProps {
  room: RoomConfig;
  items: FurnitureItem[];
  selectedId: string | null;
  secondarySelectedId: string | null;
  gridSnap: boolean;
  measureMode: boolean;
  showDimensions: boolean;
  onSelect: (id: string | null) => void;
  onMoveItem: (id: string, x: number, z: number, commitHistory: boolean) => void;
  onDragStart?: () => void;
}

const _vec3 = new THREE.Vector3();
const _targetVec = new THREE.Vector3();
const _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _intersectPoint = new THREE.Vector3();
const _mouse = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function getCameraCoords(preset: CameraPreset, room: RoomConfig): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const maxDim = Math.max(room.width, room.length);
  const d = maxDim * 1.18 + 1.4;
  switch (preset) {
    case 'top':
      return {
        pos: new THREE.Vector3(0, maxDim * 1.65 + 1.6, 0.01),
        target: new THREE.Vector3(0, 0, 0),
      };
    case 'cornerA':
      return {
        pos: new THREE.Vector3(d * 0.85, room.height * 1.15 + 1.2, d * 0.82),
        target: new THREE.Vector3(0, room.height * 0.25, 0),
      };
    case 'cornerB':
      return {
        pos: new THREE.Vector3(-d * 0.82, room.height * 1.18 + 1.1, d * 0.86),
        target: new THREE.Vector3(0, room.height * 0.25, 0),
      };
    case 'front':
      return {
        pos: new THREE.Vector3(0, room.height * 0.82 + 0.8, d * 1.02),
        target: new THREE.Vector3(0, room.height * 0.34, -0.2),
      };
    case 'overview':
    default:
      return {
        pos: new THREE.Vector3(d * 0.72, d * 0.64, d * 0.88),
        target: new THREE.Vector3(0, room.height * 0.26, -0.15),
      };
  }
}

export const RoomViewport3D = forwardRef<RoomViewport3DHandle, RoomViewport3DProps>(
  function RoomViewport3D(
    {
      room,
      items,
      selectedId,
      secondarySelectedId,
      gridSnap,
      measureMode,
      showDimensions,
      onSelect,
      onMoveItem,
      onDragStart,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [webglLost, setWebglLost] = useState(false);

    // Keep latest props in refs so WebGL effect mounts once and stays stable
    const roomRef = useRef(room);
    const itemsRef = useRef(items);
    const selectedIdRef = useRef(selectedId);
    const secondaryIdRef = useRef(secondarySelectedId);
    const gridSnapRef = useRef(gridSnap);
    const measureModeRef = useRef(measureMode);
    const showDimensionsRef = useRef(showDimensions);
    const callbacksRef = useRef({ onSelect, onMoveItem, onDragStart });

    roomRef.current = room;
    itemsRef.current = items;
    selectedIdRef.current = selectedId;
    secondaryIdRef.current = secondarySelectedId;
    gridSnapRef.current = gridSnap;
    measureModeRef.current = measureMode;
    showDimensionsRef.current = showDimensions;
    callbacksRef.current = { onSelect, onMoveItem, onDragStart };

    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      controls: OrbitControls;
      roomGroup: THREE.Group;
      furnitureGroup: THREE.Group;
      selectionGroup: THREE.Group;
      measureGroup: THREE.Group;
      keyLight: THREE.DirectionalLight;
      hemiLight: THREE.HemisphereLight;
      fillLight: THREE.DirectionalLight;
      ceilingPoint: THREE.PointLight;
      ledPointA: THREE.PointLight;
      ledPointB: THREE.PointLight;
      rectLight: THREE.RectAreaLight | null;
      itemMeshes: Map<string, THREE.Group>;
      itemColors: Map<string, string>;
      requestRender: () => void;
      isSoftwareGl: boolean;
      cameraGoal: { pos: THREE.Vector3; target: THREE.Vector3 } | null;
      rebuildRoom: (r: RoomConfig) => void;
      syncFurniture: (list: FurnitureItem[]) => void;
      updateSelectionVisual: () => void;
      updateLighting: (r: RoomConfig) => void;
      updateMeasurement: () => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      capturePng: () => {
        const eng = engineRef.current;
        if (!eng) return null;
        eng.renderer.render(eng.scene, eng.camera);
        return eng.renderer.domElement.toDataURL('image/png');
      },
      setCameraPreset: (preset: CameraPreset) => {
        const eng = engineRef.current;
        if (!eng) return;
        const goal = getCameraCoords(preset, roomRef.current);
        if (eng.isSoftwareGl) {
          eng.camera.position.copy(goal.pos);
          eng.controls.target.copy(goal.target);
          eng.controls.update();
          eng.cameraGoal = null;
        } else {
          eng.cameraGoal = goal;
        }
        eng.requestRender();
      },
    }));

    // Mount pure Three.js engine once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareGl();
      const width = container.clientWidth || 960;
      const height = container.clientHeight || 600;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#F3F1ED');
      scene.fog = new THREE.Fog('#F3F1ED', 16, 42);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 80);
      const initialCam = getCameraCoords('overview', roomRef.current);
      camera.position.copy(initialCam.pos);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.touchAction = 'none';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // Studio environment reflections (PMREM) on all devices
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envMap = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      scene.environment = envMap;
      roomEnv.dispose();
      pmremGenerator.dispose();

      // OrbitControls
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(initialCam.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.minDistance = 2.1;
      controls.maxDistance = 18;
      controls.maxPolarAngle = Math.PI / 2 - 0.04;
      controls.update();

      // Balanced warm/cool three-point studio lighting rig
      const hemiLight = new THREE.HemisphereLight('#F2F6FA', '#D6CBBF', 0.85);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight('#FFF3E0', 1.45);
      keyLight.position.set(6.5, 9.5, 5.5);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 26;
      const d = 6.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);

      const fillLight = new THREE.DirectionalLight('#DDE8F5', 0.45);
      fillLight.position.set(-6, 5, -4);
      scene.add(fillLight);

      // Ceiling & LED lights
      const ceilingPoint = new THREE.PointLight('#FFF6E8', 8, 16, 1.5);
      ceilingPoint.position.set(0, 2.5, 0);
      scene.add(ceilingPoint);

      const ledPointA = new THREE.PointLight('#5CC4D6', 0, 12, 1.6);
      ledPointA.position.set(-1.5, 2.4, -1.6);
      scene.add(ledPointA);

      const ledPointB = new THREE.PointLight('#5CC4D6', 0, 12, 1.6);
      ledPointB.position.set(1.5, 2.4, -1.6);
      scene.add(ledPointB);

      let rectLight: THREE.RectAreaLight | null = null;
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        rectLight = new THREE.RectAreaLight('#FFF6EA', 1.4, 3.2, 2.2);
        rectLight.position.set(-3.2, 2.0, 0);
        rectLight.lookAt(0, 0.5, 0);
        scene.add(rectLight);
      }

      // Soft studio floor pedestal underneath room
      const studioGroundGeo = new THREE.CircleGeometry(18, 48);
      studioGroundGeo.rotateX(-Math.PI / 2);
      const studioGroundMat = new THREE.MeshStandardMaterial({
        color: '#EDEAE4',
        roughness: 0.96,
        metalness: 0,
      });
      const studioGround = new THREE.Mesh(studioGroundGeo, studioGroundMat);
      studioGround.position.y = -0.14;
      studioGround.receiveShadow = true;
      scene.add(studioGround);

      // Groups
      const roomGroup = new THREE.Group();
      const furnitureGroup = new THREE.Group();
      const selectionGroup = new THREE.Group();
      const measureGroup = new THREE.Group();
      scene.add(roomGroup, furnitureGroup, selectionGroup, measureGroup);

      const itemMeshes = new Map<string, THREE.Group>();
      const itemColors = new Map<string, string>();

      // Software-WebGL paced render-on-demand loop
      let frameId = 0;
      let disposed = false;
      let renderBusy = false;
      let renderDirty = false;
      let lastTime = performance.now();

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          const now = performance.now();
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          renderDirty = false;

          let needsMore = false;
          const eng = engineRef.current;
          if (eng?.cameraGoal) {
            const lambda = 7.5;
            camera.position.x = THREE.MathUtils.damp(camera.position.x, eng.cameraGoal.pos.x, lambda, dt);
            camera.position.y = THREE.MathUtils.damp(camera.position.y, eng.cameraGoal.pos.y, lambda, dt);
            camera.position.z = THREE.MathUtils.damp(camera.position.z, eng.cameraGoal.pos.z, lambda, dt);
            controls.target.x = THREE.MathUtils.damp(controls.target.x, eng.cameraGoal.target.x, lambda, dt);
            controls.target.y = THREE.MathUtils.damp(controls.target.y, eng.cameraGoal.target.y, lambda, dt);
            controls.target.z = THREE.MathUtils.damp(controls.target.z, eng.cameraGoal.target.z, lambda, dt);

            const posDist = camera.position.distanceTo(eng.cameraGoal.pos);
            const tgtDist = controls.target.distanceTo(eng.cameraGoal.target);
            if (posDist < 0.02 && tgtDist < 0.02) {
              camera.position.copy(eng.cameraGoal.pos);
              controls.target.copy(eng.cameraGoal.target);
              eng.cameraGoal = null;
            } else {
              needsMore = true;
            }
          }

          controls.update();
          renderer.render(scene, camera);

          const finish = () => {
            renderBusy = false;
            if ((renderDirty || needsMore) && !disposed) {
              requestRender();
            }
          };
          if (isSoftwareGl) afterDraw(finish);
          else finish();
        });
      };

      const buildOpening = (op: OpeningConfig, segLength: number, roomH: number): THREE.Group => {
        const g = new THREE.Group();
        const maxOff = Math.max(0.05, segLength / 2 - op.width / 2 - 0.12);
        const clampedOffset = THREE.MathUtils.clamp(op.offset * segLength, -maxOff, maxOff);
        const actualW = Math.min(op.width, Math.max(0.5, segLength - 0.28));
        const actualH = Math.min(op.height, roomH - op.sillHeight - 0.15);

        const frameMat = new THREE.MeshStandardMaterial({
          color: op.kind === 'window' ? '#2F3134' : '#6A5340',
          roughness: op.kind === 'window' ? 0.35 : 0.62,
          metalness: op.kind === 'window' ? 0.45 : 0.04,
        });

        const wallThicknessOffset = 0.08;
        g.position.set(clampedOffset, op.sillHeight + actualH / 2, wallThicknessOffset);

        if (op.kind === 'window') {
          const glassMat = new THREE.MeshPhysicalMaterial({
            color: '#DCEBF5',
            roughness: 0.08,
            metalness: 0.05,
            transparent: true,
            opacity: 0.45,
            transmission: isSoftwareGl ? 0 : 0.4,
            emissive: '#EBF4FA',
            emissiveIntensity: roomRef.current.lightingMode === 'evening' ? 0.08 : 0.38,
          });
          // Glass pane
          const pane = new THREE.Mesh(new THREE.BoxGeometry(actualW - 0.08, actualH - 0.08, 0.03), glassMat);
          g.add(pane);
          // Outer frame bars
          const topBar = new THREE.Mesh(new THREE.BoxGeometry(actualW, 0.06, 0.1), frameMat);
          topBar.position.y = actualH / 2 - 0.03;
          g.add(topBar);
          const botBar = new THREE.Mesh(new THREE.BoxGeometry(actualW + 0.08, 0.07, 0.16), frameMat);
          botBar.position.set(0, -actualH / 2 + 0.03, 0.03);
          g.add(botBar);
          const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, actualH, 0.1), frameMat);
          leftBar.position.x = -actualW / 2 + 0.03;
          g.add(leftBar);
          const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, actualH, 0.1), frameMat);
          rightBar.position.x = actualW / 2 - 0.03;
          g.add(rightBar);
          // Mullion cross
          const midV = new THREE.Mesh(new THREE.BoxGeometry(0.035, actualH - 0.06, 0.06), frameMat);
          g.add(midV);
          const midH = new THREE.Mesh(new THREE.BoxGeometry(actualW - 0.06, 0.03, 0.06), frameMat);
          midH.position.y = actualH * 0.12;
          g.add(midH);
        } else {
          // Architectural interior door
          const leafMat = new THREE.MeshStandardMaterial({ color: '#E8E2D9', roughness: 0.56, metalness: 0.02 });
          const handleMat = new THREE.MeshStandardMaterial({ color: '#C8A972', roughness: 0.28, metalness: 0.88 });
          const casing = new THREE.Mesh(new THREE.BoxGeometry(actualW + 0.1, actualH + 0.05, 0.1), frameMat);
          g.add(casing);
          const leaf = new THREE.Mesh(new THREE.BoxGeometry(actualW - 0.06, actualH - 0.04, 0.05), leafMat);
          leaf.position.set(0, -0.02, 0.045);
          g.add(leaf);
          const handle = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.05), handleMat);
          handle.position.set(actualW * 0.3, -actualH * 0.04, 0.085);
          g.add(handle);
        }

        return g;
      };

      const rebuildRoom = (r: RoomConfig) => {
        while (roomGroup.children.length > 0) {
          const child = roomGroup.children[0];
          roomGroup.remove(child);
          disposeObject3D(child);
        }

        const poly = getRoomPolygon(r);
        const shape = new THREE.Shape();
        shape.moveTo(poly[0].x, -poly[0].z);
        for (let i = 1; i < poly.length; i++) {
          shape.lineTo(poly[i].x, -poly[i].z);
        }
        shape.closePath();

        // Floor slab
        const slabGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
        slabGeo.rotateX(-Math.PI / 2);
        const floorTex = getFloorTexture(
          r.floorType,
          r.floorColor,
          renderer.capabilities.getMaxAnisotropy(),
          1,
          1
        );
        // ExtrudeGeometry uses world-unit UVs on cap faces; scale texture repeat cleanly
        floorTex.repeat.set(0.55, 0.55);
        const floorMat = new THREE.MeshStandardMaterial({
          map: floorTex,
          roughness: r.floorType === 'marble' ? 0.28 : r.floorType === 'concrete' ? 0.76 : 0.54,
          metalness: r.floorType === 'marble' ? 0.08 : 0.02,
        });
        const floorMesh = new THREE.Mesh(slabGeo, floorMat);
        floorMesh.position.y = -0.12;
        floorMesh.receiveShadow = true;
        floorMesh.castShadow = false;
        roomGroup.add(floorMesh);

        // Subtle architectural snap grid overlay on floor
        const gridGroup = new THREE.Group();
        const lineMat = new THREE.LineBasicMaterial({
          color: r.lightingMode === 'evening' ? '#ffffff' : '#1c1917',
          transparent: true,
          opacity: r.lightingMode === 'evening' ? 0.07 : 0.06,
        });
        const step = 0.5;
        const hw = r.width / 2;
        const hl = r.length / 2;
        const verts: number[] = [];
        for (let x = -Math.floor(hw / step) * step; x <= hw; x += step) {
          for (let z = -hl; z < hl; z += step) {
            const zEnd = Math.min(hl, z + step);
            const midZ = (z + zEnd) / 2;
            const skip =
              r.shape === 'l-shape' &&
              x > hw - Math.min(Math.max(1.0, r.cutWidth), r.width - 1.5) + 0.01 &&
              midZ > hl - Math.min(Math.max(1.0, r.cutLength), r.length - 1.5) + 0.01;
            if (!skip) {
              verts.push(x, 0.002, z, x, 0.002, zEnd);
            }
          }
        }
        for (let z = -Math.floor(hl / step) * step; z <= hl; z += step) {
          for (let x = -hw; x < hw; x += step) {
            const xEnd = Math.min(hw, x + step);
            const midX = (x + xEnd) / 2;
            const skip =
              r.shape === 'l-shape' &&
              midX > hw - Math.min(Math.max(1.0, r.cutWidth), r.width - 1.5) + 0.01 &&
              z > hl - Math.min(Math.max(1.0, r.cutLength), r.length - 1.5) + 0.01;
            if (!skip) {
              verts.push(x, 0.002, z, xEnd, 0.002, z);
            }
          }
        }
        const gridGeo = new THREE.BufferGeometry();
        gridGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        gridGroup.add(new THREE.LineSegments(gridGeo, lineMat));
        roomGroup.add(gridGroup);

        // Walls (Back & Left full height for isometric dollhouse readability; Front & Right low cutaway curb)
        const wallTex = getWallTexture(r.wallTexture, r.wallColor, renderer.capabilities.getMaxAnisotropy());
        const wallMat = new THREE.MeshStandardMaterial({
          map: wallTex,
          roughness: r.wallTexture === 'brick' ? 0.92 : 0.84,
          metalness: 0.01,
        });
        const outerWallMat = new THREE.MeshStandardMaterial({
          color: '#E5E1DA',
          roughness: 0.9,
          metalness: 0,
        });
        const baseboardMat = new THREE.MeshStandardMaterial({
          color: '#FAF8F4',
          roughness: 0.6,
          metalness: 0.02,
        });

        const segments = getWallSegments(r);
        const wallThick = 0.14;
        const usedOpeningIds = new Set<string>();

        segments.forEach((seg) => {
          const isPrimaryWall = seg.side === 'back' || seg.side === 'left';
          const segH = isPrimaryWall ? r.height : 0.18;

          const wg = new THREE.Group();
          wg.position.set(seg.centerX, 0, seg.centerZ);
          wg.rotation.y = seg.rotationY;

          // Wall box shifted so inner surface sits right on the room boundary
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(seg.length + wallThick, segH, wallThick), [
            outerWallMat,
            outerWallMat,
            outerWallMat,
            outerWallMat,
            wallMat,
            outerWallMat,
          ]);
          mesh.position.set(0, segH / 2, -wallThick / 2);
          mesh.receiveShadow = true;
          mesh.castShadow = isPrimaryWall;
          wg.add(mesh);

          if (isPrimaryWall) {
            // Baseboard skirting
            const skirting = new THREE.Mesh(new THREE.BoxGeometry(seg.length, 0.1, 0.025), baseboardMat);
            skirting.position.set(0, 0.05, 0.012);
            wg.add(skirting);

            // Indirect LED cove light strip near ceiling
            if (r.ledEnabled) {
              const ledMat = new THREE.MeshBasicMaterial({ color: r.ledColor });
              const strip = new THREE.Mesh(new THREE.BoxGeometry(seg.length - 0.16, 0.045, 0.04), ledMat);
              strip.position.set(0, r.height - 0.14, 0.025);
              wg.add(strip);
            }

            // Openings assigned to this wall side
            r.openings.forEach((op) => {
              if (op.wall === seg.side && !usedOpeningIds.has(op.id)) {
                usedOpeningIds.add(op.id);
                wg.add(buildOpening(op, seg.length, r.height));
              }
            });
          }

          roomGroup.add(wg);
        });

        // Subtle room dimension guide lines outside floor edges when enabled
        if (showDimensionsRef.current) {
          const dimMat = new THREE.LineBasicMaterial({ color: '#8C7A63', transparent: true, opacity: 0.7 });
          const yDim = 0.015;
          const off = 0.38;
          const ptsW = [
            new THREE.Vector3(-hw, yDim, hl + off),
            new THREE.Vector3(hw, yDim, hl + off),
            new THREE.Vector3(-hw, yDim, hl + off - 0.12),
            new THREE.Vector3(-hw, yDim, hl + off + 0.12),
            new THREE.Vector3(hw, yDim, hl + off - 0.12),
            new THREE.Vector3(hw, yDim, hl + off + 0.12),
          ];
          const ptsL = [
            new THREE.Vector3(hw + off, yDim, -hl),
            new THREE.Vector3(hw + off, yDim, hl),
            new THREE.Vector3(hw + off - 0.12, yDim, -hl),
            new THREE.Vector3(hw + off + 0.12, yDim, -hl),
            new THREE.Vector3(hw + off - 0.12, yDim, hl),
            new THREE.Vector3(hw + off + 0.12, yDim, hl),
          ];
          const dg = new THREE.BufferGeometry().setFromPoints([...ptsW, ...ptsL]);
          roomGroup.add(new THREE.LineSegments(dg, dimMat));
        }
      };

      const updateLighting = (r: RoomConfig) => {
        const bgHex =
          r.lightingMode === 'evening'
            ? '#1E2126'
            : r.lightingMode === 'warm'
              ? '#EFEAE2'
              : r.lightingMode === 'studio'
                ? '#F4F5F6'
                : '#F3F1ED';
        scene.background = new THREE.Color(bgHex);
        scene.fog = new THREE.Fog(bgHex, 16, 42);
        studioGroundMat.color.set(r.lightingMode === 'evening' ? '#252930' : '#EAE6DF');

        if (r.lightingMode === 'evening') {
          hemiLight.intensity = 0.38;
          keyLight.intensity = 0.55;
          keyLight.color.set('#C8D6EA');
          fillLight.intensity = 0.25;
        } else if (r.lightingMode === 'warm') {
          hemiLight.intensity = 0.72;
          keyLight.intensity = 1.35;
          keyLight.color.set('#FFE4BE');
          fillLight.intensity = 0.4;
        } else if (r.lightingMode === 'studio') {
          hemiLight.intensity = 1.05;
          keyLight.intensity = 1.25;
          keyLight.color.set('#FFFFFF');
          fillLight.intensity = 0.65;
        } else {
          hemiLight.intensity = 0.9;
          keyLight.intensity = 1.48;
          keyLight.color.set('#FFF5E6');
          fillLight.intensity = 0.48;
        }

        ceilingPoint.color.set(r.ceilingLightColor);
        ceilingPoint.position.set(0, Math.max(2.0, r.height - 0.22), 0);
        ceilingPoint.intensity = r.ceilingLightIntensity * (r.lightingMode === 'evening' ? 6.5 : 8.5);

        if (r.ledEnabled) {
          ledPointA.color.set(r.ledColor);
          ledPointB.color.set(r.ledColor);
          ledPointA.position.set(-r.width * 0.28, r.height - 0.28, -r.length * 0.38);
          ledPointB.position.set(r.width * 0.28, r.height - 0.28, -r.length * 0.38);
          const ledStrength = r.lightingMode === 'evening' ? 14 : 6;
          ledPointA.intensity = ledStrength;
          ledPointB.intensity = ledStrength;
        } else {
          ledPointA.intensity = 0;
          ledPointB.intensity = 0;
        }
      };

      const syncFurniture = (list: FurnitureItem[]) => {
        const nextIds = new Set(list.map((i) => i.id));
        // Remove deleted
        for (const [id, mesh] of itemMeshes.entries()) {
          if (!nextIds.has(id)) {
            furnitureGroup.remove(mesh);
            disposeObject3D(mesh);
            itemMeshes.delete(id);
            itemColors.delete(id);
          }
        }
        // Add or update
        list.forEach((item) => {
          let group = itemMeshes.get(item.id);
          if (!group) {
            group = buildFurnitureGroup(item);
            furnitureGroup.add(group);
            itemMeshes.set(item.id, group);
            itemColors.set(item.id, item.color);
          } else {
            group.position.set(item.position.x, item.position.y, item.position.z);
            group.rotation.set(item.rotation.x, item.rotation.y, item.rotation.z);
            group.scale.set(item.scale.x, item.scale.y, item.scale.z);
            if (itemColors.get(item.id) !== item.color) {
              updateFurnitureColor(group, item.color);
              itemColors.set(item.id, item.color);
            }
          }
        });
      };

      const updateSelectionVisual = () => {
        while (selectionGroup.children.length > 0) {
          const c = selectionGroup.children[0];
          selectionGroup.remove(c);
          disposeObject3D(c);
        }

        const addRing = (id: string | null, hex: string) => {
          if (!id) return;
          const group = itemMeshes.get(id);
          if (!group) return;
          const box = new THREE.Box3().setFromObject(group);
          const size = new THREE.Vector3();
          const center = new THREE.Vector3();
          box.getSize(size);
          box.getCenter(center);

          const w = Math.max(0.35, size.x + 0.14);
          const d = Math.max(0.35, size.z + 0.14);
          const pts = [
            new THREE.Vector3(center.x - w / 2, 0.028, center.z - d / 2),
            new THREE.Vector3(center.x + w / 2, 0.028, center.z - d / 2),
            new THREE.Vector3(center.x + w / 2, 0.028, center.z + d / 2),
            new THREE.Vector3(center.x - w / 2, 0.028, center.z + d / 2),
            new THREE.Vector3(center.x - w / 2, 0.028, center.z - d / 2),
          ];
          const geo = new THREE.BufferGeometry().setFromPoints(pts);
          const mat = new THREE.LineBasicMaterial({ color: hex });
          selectionGroup.add(new THREE.Line(geo, mat));

          // Small corner ticks
          const boxHelper = new THREE.Box3Helper(box, new THREE.Color(hex));
          if (boxHelper.material instanceof THREE.LineBasicMaterial) {
            boxHelper.material.transparent = true;
            boxHelper.material.opacity = 0.28;
          }
          selectionGroup.add(boxHelper);
        };

        addRing(selectedIdRef.current, '#B88952');
        if (measureModeRef.current) {
          addRing(secondaryIdRef.current, '#3B7A8C');
        }
      };

      const updateMeasurement = () => {
        while (measureGroup.children.length > 0) {
          const c = measureGroup.children[0];
          measureGroup.remove(c);
          disposeObject3D(c);
        }
        if (!measureModeRef.current || !selectedIdRef.current || !secondaryIdRef.current) return;
        const a = itemsRef.current.find((i) => i.id === selectedIdRef.current);
        const b = itemsRef.current.find((i) => i.id === secondaryIdRef.current);
        if (!a || !b) return;

        const y = 0.52;
        const pts = [new THREE.Vector3(a.position.x, y, a.position.z), new THREE.Vector3(b.position.x, y, b.position.z)];
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineDashedMaterial({ color: '#1c1917', dashSize: 0.14, gapSize: 0.08 });
        const line = new THREE.Line(geo, mat);
        line.computeLineDistances();
        measureGroup.add(line);

        const markerGeo = new THREE.SphereGeometry(0.055, 12, 12);
        const markerMat = new THREE.MeshBasicMaterial({ color: '#B88952' });
        const m1 = new THREE.Mesh(markerGeo, markerMat);
        m1.position.copy(pts[0]);
        const m2 = new THREE.Mesh(markerGeo, markerMat);
        m2.position.copy(pts[1]);
        measureGroup.add(m1, m2);
      };

      engineRef.current = {
        scene,
        camera,
        renderer,
        controls,
        roomGroup,
        furnitureGroup,
        selectionGroup,
        measureGroup,
        keyLight,
        hemiLight,
        fillLight,
        ceilingPoint,
        ledPointA,
        ledPointB,
        rectLight,
        itemMeshes,
        itemColors,
        requestRender,
        isSoftwareGl,
        cameraGoal: null,
        rebuildRoom,
        syncFurniture,
        updateSelectionVisual,
        updateLighting,
        updateMeasurement,
      };

      // Initial build
      rebuildRoom(roomRef.current);
      updateLighting(roomRef.current);
      syncFurniture(itemsRef.current);
      updateSelectionVisual();
      updateMeasurement();

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      requestRender();

      // Cancel camera preset transitions when user interacts manually
      const onControlStart = () => {
        if (engineRef.current) engineRef.current.cameraGoal = null;
      };
      const onControlChange = () => requestRender();
      controls.addEventListener('start', onControlStart);
      controls.addEventListener('change', onControlChange);

      // Raycasting & Floor-plane dragging
      const raycaster = new THREE.Raycaster();
      let draggingId: string | null = null;
      let dragOffsetX = 0;
      let dragOffsetZ = 0;
      let pointerDownX = 0;
      let pointerDownY = 0;
      let didMove = false;

      const updateMouse = (e: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        _mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      };

      const findHitItemId = (): string | null => {
        raycaster.setFromCamera(_mouse, camera);
        const hits = raycaster.intersectObjects(furnitureGroup.children, true);
        for (const hit of hits) {
          if (hit.object.userData?.ignoreRaycast) continue;
          let obj: THREE.Object3D | null = hit.object;
          while (obj) {
            if (typeof obj.userData?.itemId === 'string') {
              return obj.userData.itemId;
            }
            obj = obj.parent;
          }
        }
        return null;
      };

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        pointerDownX = e.clientX;
        pointerDownY = e.clientY;
        didMove = false;

        updateMouse(e);
        const hitId = findHitItemId();
        if (hitId) {
          callbacksRef.current.onSelect(hitId);
          if (!measureModeRef.current) {
            raycaster.setFromCamera(_mouse, camera);
            if (raycaster.ray.intersectPlane(_groundPlane, _intersectPoint)) {
              const item = itemsRef.current.find((i) => i.id === hitId);
              if (item) {
                draggingId = hitId;
                dragOffsetX = item.position.x - _intersectPoint.x;
                dragOffsetZ = item.position.z - _intersectPoint.z;
                controls.enabled = false;
                callbacksRef.current.onDragStart?.();
              }
            }
          }
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        updateMouse(e);
        if (draggingId) {
          if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 3) {
            didMove = true;
          }
          raycaster.setFromCamera(_mouse, camera);
          if (raycaster.ray.intersectPlane(_groundPlane, _intersectPoint)) {
            let nx = _intersectPoint.x + dragOffsetX;
            let nz = _intersectPoint.z + dragOffsetZ;
            if (gridSnapRef.current) {
              nx = snapValue(nx, 0.1);
              nz = snapValue(nz, 0.1);
            }
            const clamped = clampToRoom(nx, nz, roomRef.current, 0.28);
            callbacksRef.current.onMoveItem(draggingId, clamped.x, clamped.z, false);
          }
          return;
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (draggingId) {
          controls.enabled = true;
          if (didMove) {
            const item = itemsRef.current.find((i) => i.id === draggingId);
            if (item) {
              callbacksRef.current.onMoveItem(draggingId, item.position.x, item.position.z, true);
            }
          }
          draggingId = null;
          return;
        }

        // Empty floor click deselects if it wasn't an orbit drag
        if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) < 5) {
          updateMouse(e);
          const hitId = findHitItemId();
          if (!hitId) {
            callbacksRef.current.onSelect(null);
          }
        }
      };

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglLost(true);
      };
      const onContextRestored = () => {
        setWebglLost(false);
        requestRender();
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      const resizeObserver = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(100, entry.contentRect.width);
          const h = Math.max(100, entry.contentRect.height);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        }
      });
      resizeObserver.observe(container);

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', onControlChange);
        controls.dispose();
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        disposeObject3D(roomGroup);
        disposeObject3D(furnitureGroup);
        disposeObject3D(selectionGroup);
        disposeObject3D(measureGroup);
        envMap.dispose();
        renderer.dispose();
        engineRef.current = null;
      };
    }, []);

    // Sync room geometry & lighting changes
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.rebuildRoom(room);
      eng.updateLighting(room);
      eng.requestRender();
    }, [room, showDimensions]);

    // Sync furniture items & selection changes
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.syncFurniture(items);
      eng.updateSelectionVisual();
      eng.updateMeasurement();
      eng.requestRender();
    }, [items, selectedId, secondarySelectedId, measureMode]);

    // Keep unused helper references cleanly used for vector math sanity
    void _vec3;
    void _targetVec;

    const measuredDistance = (() => {
      if (!measureMode || !selectedId || !secondarySelectedId) return null;
      const a = items.find((i) => i.id === selectedId);
      const b = items.find((i) => i.id === secondarySelectedId);
      if (!a || !b) return null;
      return distanceBetweenPoints(a.position, b.position);
    })();

    return (
      <div className="relative w-full h-full overflow-hidden bg-[#F3F1ED]">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {webglLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#F6F5F2] p-6 text-center">
            <div className="max-w-sm space-y-2">
              <p className="font-display text-lg font-semibold text-stone-900">
                Контекст 3D временно приостановлен
              </p>
              <p className="text-sm text-stone-600">
                Переключитесь на 2D-план или обновите страницу для восстановления 3D-рендера.
              </p>
            </div>
          </div>
        )}

        {/* Quiet dimension readout overlay (solid surface, zero backdrop-blur over WebGL) */}
        {showDimensions && (
          <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-2 rounded-md border border-stone-200/90 bg-white/95 px-3 py-1.5 font-mono text-xs text-stone-700 tabular-nums shadow-sm">
            <span>{room.width.toFixed(1)} × {room.length.toFixed(1)} м</span>
            <span className="text-stone-300" aria-hidden="true">·</span>
            <span>H {room.height.toFixed(1)} м</span>
          </div>
        )}

        {measureMode && (
          <div className="pointer-events-none absolute top-4 right-4 rounded-md border border-stone-200/90 bg-white/95 px-3 py-1.5 text-xs text-stone-800 shadow-sm">
            {measuredDistance !== null ? (
              <span className="font-mono tabular-nums font-medium">
                Расстояние: {measuredDistance.toFixed(2)} м
              </span>
            ) : (
              <span>Выберите 2 объекта для измерения</span>
            )}
          </div>
        )}
      </div>
    );
  }
);
