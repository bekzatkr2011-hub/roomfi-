import { useRef, useState } from 'react';
import { CATALOG_MAP } from '../data/catalog';
import type { FurnitureItem, RoomConfig } from '../types/room';
import {
  clampToRoom,
  distanceBetweenPoints,
  getRoomArea,
  getRoomPolygon,
  snapValue,
} from '../utils/roomGeometry';

interface RoomPlan2DProps {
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

export function RoomPlan2D({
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
}: RoomPlan2DProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragOffset = useRef<{ x: number; z: number }>({ x: 0, z: 0 });

  const pad = 1.25;
  const viewW = room.width + pad * 2;
  const viewH = room.length + pad * 2;
  const minX = -room.width / 2 - pad;
  const minY = -room.length / 2 - pad;

  const polygon = getRoomPolygon(room);
  const polyPoints = polygon.map((p) => `${p.x},${p.z}`).join(' ');

  const clientToRoom = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0, z: 0 };
    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / viewW, rect.height / viewH);
    const offsetX = (rect.width - viewW * scale) / 2;
    const offsetY = (rect.height - viewH * scale) / 2;
    return {
      x: (clientX - rect.left - offsetX) / scale + minX,
      z: (clientY - rect.top - offsetY) / scale + minY,
    };
  };

  const handlePointerDownItem = (e: React.PointerEvent, item: FurnitureItem) => {
    e.stopPropagation();
    onSelect(item.id);
    if (measureMode) return;
    const pt = clientToRoom(e.clientX, e.clientY);
    dragOffset.current = { x: item.position.x - pt.x, z: item.position.z - pt.z };
    setDraggingId(item.id);
    onDragStart?.();
    (e.target as Element).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId) return;
    const pt = clientToRoom(e.clientX, e.clientY);
    let nx = pt.x + dragOffset.current.x;
    let nz = pt.z + dragOffset.current.z;
    if (gridSnap) {
      nx = snapValue(nx, 0.1);
      nz = snapValue(nz, 0.1);
    }
    const clamped = clampToRoom(nx, nz, room, 0.25);
    onMoveItem(draggingId, clamped.x, clamped.z, false);
  };

  const handlePointerUp = () => {
    if (!draggingId) return;
    const item = items.find((i) => i.id === draggingId);
    if (item) {
      onMoveItem(draggingId, item.position.x, item.position.z, true);
    }
    setDraggingId(null);
  };

  const sortedItems = [...items].sort((a, b) => {
    const aRug = a.type === 'rug' ? -1 : 1;
    const bRug = b.type === 'rug' ? -1 : 1;
    return aRug - bRug;
  });

  const itemA = items.find((i) => i.id === selectedId);
  const itemB = items.find((i) => i.id === secondarySelectedId);
  const measuredDist =
    measureMode && itemA && itemB ? distanceBetweenPoints(itemA.position, itemB.position) : null;

  const gridLines: number[] = [];
  for (let gx = Math.ceil(-room.width / 2); gx <= Math.floor(room.width / 2); gx += 0.5) {
    gridLines.push(gx);
  }
  const gridZ: number[] = [];
  for (let gz = Math.ceil(-room.length / 2); gz <= Math.floor(room.length / 2); gz += 0.5) {
    gridZ.push(gz);
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-[#F6F5F2] p-4 select-none">
      <svg
        ref={svgRef}
        viewBox={`${minX} ${minY} ${viewW} ${viewH}`}
        className="h-full w-full max-h-full max-w-full"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={handlePointerUp}
        onClick={() => onSelect(null)}
      >
        <defs>
          <clipPath id="roomFloorClip">
            <polygon points={polyPoints} />
          </clipPath>
        </defs>

        {/* Subtle room floor fill */}
        <polygon points={polyPoints} fill={room.floorColor || '#E5D8C5'} fillOpacity={0.32} />

        {/* Architectural grid inside floor */}
        <g clipPath="url(#roomFloorClip)" stroke="#1C1917" strokeOpacity={0.08} strokeWidth={0.015}>
          {gridLines.map((x) => (
            <line key={`vx_${x}`} x1={x} y1={-room.length / 2} x2={x} y2={room.length / 2} />
          ))}
          {gridZ.map((z) => (
            <line key={`hz_${z}`} x1={-room.width / 2} y1={z} x2={room.width / 2} y2={z} />
          ))}
        </g>

        {/* Crisp thick architectural walls */}
        <polygon
          points={polyPoints}
          fill="none"
          stroke="#1C1917"
          strokeWidth={0.14}
          strokeLinejoin="miter"
        />

        {/* Windows and Doors indicators */}
        {room.openings.map((op) => {
          const isBack = op.wall === 'back';
          const isLeft = op.wall === 'left';
          if (!isBack && !isLeft) return null;
          if (isBack) {
            const cx = op.offset * room.width;
            return (
              <g key={op.id}>
                <line
                  x1={cx - op.width / 2}
                  y1={-room.length / 2}
                  x2={cx + op.width / 2}
                  y2={-room.length / 2}
                  stroke={op.kind === 'window' ? '#6B9AB8' : '#B88952'}
                  strokeWidth={0.17}
                />
                {op.kind === 'door' && (
                  <path
                    d={`M ${cx - op.width / 2} ${-room.length / 2} A ${op.width} ${op.width} 0 0 0 ${cx + op.width / 2} ${-room.length / 2 + op.width}`}
                    fill="none"
                    stroke="#8C7A63"
                    strokeWidth={0.025}
                    strokeDasharray="0.08 0.06"
                  />
                )}
              </g>
            );
          }
          const cz = op.offset * room.length;
          return (
            <line
              key={op.id}
              x1={-room.width / 2}
              y1={cz - op.width / 2}
              x2={-room.width / 2}
              y2={cz + op.width / 2}
              stroke={op.kind === 'window' ? '#6B9AB8' : '#B88952'}
              strokeWidth={0.17}
            />
          );
        })}

        {/* Furniture footprints */}
        {sortedItems.map((item) => {
          const cat = CATALOG_MAP[item.type];
          const w = cat.width * item.scale.x;
          const d = cat.depth * item.scale.z;
          const deg = (item.rotation.y * 180) / Math.PI;
          const isSel = item.id === selectedId;
          const isSec = measureMode && item.id === secondarySelectedId;
          const isRug = item.type === 'rug';

          return (
            <g
              key={item.id}
              transform={`translate(${item.position.x}, ${item.position.z}) rotate(${-deg})`}
              onPointerDown={(e) => handlePointerDownItem(e, item)}
              onClick={(e) => e.stopPropagation()}
              style={{ cursor: measureMode ? 'crosshair' : 'move' }}
            >
              <rect
                x={-w / 2}
                y={-d / 2}
                width={w}
                height={d}
                rx={item.type === 'lamp' || item.type === 'plant' ? Math.min(w, d) / 2 : 0.05}
                fill={item.color}
                fillOpacity={isRug ? 0.5 : 0.88}
                stroke={isSel ? '#B88952' : isSec ? '#3B7A8C' : '#292524'}
                strokeWidth={isSel || isSec ? 0.06 : 0.025}
              />
              {/* Orientation front indicator line */}
              {!isRug && item.type !== 'lamp' && item.type !== 'plant' && (
                <line
                  x1={-w * 0.28}
                  y1={d / 2 - 0.07}
                  x2={w * 0.28}
                  y2={d / 2 - 0.07}
                  stroke="#FFFFFF"
                  strokeOpacity={0.75}
                  strokeWidth={0.035}
                />
              )}
              <text
                x={0}
                y={0.04}
                textAnchor="middle"
                fontSize={Math.max(0.14, Math.min(0.24, w * 0.16))}
                fill={isRug ? '#292524' : '#FFFFFF'}
                fontFamily="Manrope, sans-serif"
                fontWeight={600}
                pointerEvents="none"
                style={{ textShadow: isRug ? 'none' : '0 1px 2px rgba(0,0,0,0.45)' }}
              >
                {cat.name.split(' ')[0]}
              </text>
            </g>
          );
        })}

        {/* Outer dimension lines */}
        {showDimensions && (
          <g fill="#44403C" stroke="#8C7A63" strokeWidth={0.02} fontFamily="JetBrains Mono, monospace">
            {/* Width */}
            <line x1={-room.width / 2} y1={room.length / 2 + 0.55} x2={room.width / 2} y2={room.length / 2 + 0.55} />
            <line x1={-room.width / 2} y1={room.length / 2 + 0.42} x2={-room.width / 2} y2={room.length / 2 + 0.68} />
            <line x1={room.width / 2} y1={room.length / 2 + 0.42} x2={room.width / 2} y2={room.length / 2 + 0.68} />
            <text
              x={0}
              y={room.length / 2 + 0.85}
              textAnchor="middle"
              stroke="none"
              fontSize={0.22}
            >
              {room.width.toFixed(1)} м
            </text>

            {/* Length */}
            <line x1={room.width / 2 + 0.55} y1={-room.length / 2} x2={room.width / 2 + 0.55} y2={room.length / 2} />
            <line x1={room.width / 2 + 0.42} y1={-room.length / 2} x2={room.width / 2 + 0.68} y2={-room.length / 2} />
            <line x1={room.width / 2 + 0.42} y1={room.length / 2} x2={room.width / 2 + 0.68} y2={room.length / 2} />
            <text
              x={room.width / 2 + 0.88}
              y={0.08}
              textAnchor="middle"
              stroke="none"
              fontSize={0.22}
              transform={`rotate(90, ${room.width / 2 + 0.88}, 0.08)`}
            >
              {room.length.toFixed(1)} м
            </text>
          </g>
        )}

        {/* Distance measurement line between two selected items */}
        {measureMode && itemA && itemB && (
          <g>
            <line
              x1={itemA.position.x}
              y1={itemA.position.z}
              x2={itemB.position.x}
              y2={itemB.position.z}
              stroke="#1C1917"
              strokeWidth={0.04}
              strokeDasharray="0.14 0.08"
            />
            <circle cx={itemA.position.x} cy={itemA.position.z} r={0.09} fill="#B88952" />
            <circle cx={itemB.position.x} cy={itemB.position.z} r={0.09} fill="#3B7A8C" />
            <rect
              x={(itemA.position.x + itemB.position.x) / 2 - 0.55}
              y={(itemA.position.z + itemB.position.z) / 2 - 0.22}
              width={1.1}
              height={0.38}
              rx={0.08}
              fill="#1C1917"
            />
            <text
              x={(itemA.position.x + itemB.position.x) / 2}
              y={(itemA.position.z + itemB.position.z) / 2 + 0.04}
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize={0.2}
              fontFamily="JetBrains Mono, monospace"
            >
              {measuredDist?.toFixed(2)} м
            </text>
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute top-4 left-4 flex items-center gap-2 rounded-md border border-stone-200 bg-white px-3 py-1.5 font-mono text-xs text-stone-700 tabular-nums shadow-sm">
        <span>2D-план</span>
        <span className="text-stone-300" aria-hidden="true">·</span>
        <span>{getRoomArea(room)} м²</span>
      </div>
    </div>
  );
}
