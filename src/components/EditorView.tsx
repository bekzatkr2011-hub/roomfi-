import { useRef, useState } from 'react';
import {
  Camera,
  Copy,
  Download,
  Grid3x3,
  Layers,
  Maximize2,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Redo2,
  RotateCcw,
  RotateCw,
  Ruler,
  Share2,
  Sparkles,
  Trash2,
  Undo2,
} from 'lucide-react';
import { CATALOG_MAP, FURNITURE_CATALOG } from '../data/catalog';
import { STYLE_PRESETS } from '../data/styles';
import type {
  CameraPreset,
  FloorType,
  FurnitureItem,
  FurnitureType,
  LightingMode,
  OpeningConfig,
  RoomConfig,
  RoomProject,
  WallSide,
  WallTexture,
} from '../types/room';
import { getRoomArea } from '../utils/roomGeometry';
import { buildShareUrl, exportProjectToJson } from '../utils/storage';
import { RoomPlan2D } from './RoomPlan2D';
import { RoomViewport3D, type RoomViewport3DHandle } from './RoomViewport3D';

interface EditorViewProps {
  project: RoomProject;
  canUndo: boolean;
  canRedo: boolean;
  onRenameProject: (name: string) => void;
  onUpdateRoom: (updater: (prev: RoomConfig) => RoomConfig) => void;
  onAddFurniture: (type: FurnitureType) => void;
  onMoveItem: (id: string, x: number, z: number, commitHistory: boolean) => void;
  onBeginDragHistory: () => void;
  onUpdateItem: (id: string, patch: Partial<FurnitureItem>) => void;
  onDuplicateItem: (id: string) => void;
  onDeleteItem: (id: string) => void;
  onApplyStyle: (styleId: string) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenAI: () => void;
}

type DrawerTab = 'furniture' | 'room' | 'styles';

const WALL_SWATCHES = ['#F8F7F4', '#F1EAE0', '#EAE4DA', '#DDD2C1', '#C5C4C0', '#B57B63', '#6E7478', '#363A42'];

const FLOOR_OPTIONS: { id: FloorType; label: string; color: string }[] = [
  { id: 'oak', label: 'Дуб', color: '#DCCAB1' },
  { id: 'herringbone', label: 'Ёлочка', color: '#D3BA98' },
  { id: 'walnut', label: 'Орех', color: '#6E523A' },
  { id: 'tile', label: 'Плитка', color: '#CFC6B8' },
  { id: 'marble', label: 'Мрамор', color: '#ECE8E1' },
  { id: 'concrete', label: 'Бетон', color: '#969795' },
  { id: 'tatami', label: 'Татами', color: '#CFC099' },
];

const WALL_TEXTURE_OPTIONS: { id: WallTexture; label: string }[] = [
  { id: 'plaster', label: 'Штукатурка' },
  { id: 'limewash', label: 'Известковая' },
  { id: 'wallpaper', label: 'Обои' },
  { id: 'brick', label: 'Кирпич' },
];

const LIGHTING_OPTIONS: { id: LightingMode; label: string }[] = [
  { id: 'day', label: 'День' },
  { id: 'warm', label: 'Тёплый' },
  { id: 'evening', label: 'Вечер' },
  { id: 'studio', label: 'Студия' },
];

const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'overview', label: 'Обзор' },
  { id: 'top', label: 'Сверху' },
  { id: 'cornerA', label: 'Угол 1' },
  { id: 'cornerB', label: 'Угол 2' },
  { id: 'front', label: 'Фронт' },
];

export function EditorView({
  project,
  canUndo,
  canRedo,
  onRenameProject,
  onUpdateRoom,
  onAddFurniture,
  onMoveItem,
  onBeginDragHistory,
  onUpdateItem,
  onDuplicateItem,
  onDeleteItem,
  onApplyStyle,
  onUndo,
  onRedo,
  onOpenAI,
}: EditorViewProps) {
  const viewportRef = useRef<RoomViewport3DHandle | null>(null);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>('3d');
  const [panelOpen, setPanelOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('furniture');
  const [selectedCategory, setSelectedCategory] = useState<string>('Все');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [secondarySelectedId, setSecondarySelectedId] = useState<string | null>(null);
  const [gridSnap, setGridSnap] = useState(true);
  const [measureMode, setMeasureMode] = useState(false);
  const [showDimensions, setShowDimensions] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);

  const selectedItem = project.items.find((i) => i.id === selectedId) ?? null;
  const categories = ['Все', ...FURNITURE_CATALOG.map((c) => c.category)];
  const visibleCatalog =
    selectedCategory === 'Все'
      ? FURNITURE_CATALOG
      : FURNITURE_CATALOG.filter((c) => c.category === selectedCategory);

  const showNotice = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  };

  const handleSelect = (id: string | null) => {
    if (measureMode) {
      if (!id) {
        setSelectedId(null);
        setSecondarySelectedId(null);
        return;
      }
      if (!selectedId || (selectedId && secondarySelectedId)) {
        setSelectedId(id);
        setSecondarySelectedId(null);
      } else if (id !== selectedId) {
        setSecondarySelectedId(id);
      }
      return;
    }
    setSelectedId(id);
    setSecondarySelectedId(null);
  };

  const handleScreenshot = () => {
    if (viewMode !== '3d') {
      setViewMode('3d');
      window.setTimeout(() => {
        const dataUrl = viewportRef.current?.capturePng();
        if (dataUrl) downloadDataUrl(dataUrl);
      }, 150);
      return;
    }
    const dataUrl = viewportRef.current?.capturePng();
    if (dataUrl) downloadDataUrl(dataUrl);
    else showNotice('Не удалось сохранить скриншот');
  };

  const downloadDataUrl = (url: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.name.replace(/\s+/g, '_')}.png`;
    a.click();
    showNotice('Скриншот сохранён в PNG');
  };

  const handleShare = async () => {
    const url = buildShareUrl(project);
    try {
      await navigator.clipboard.writeText(url);
      showNotice('Ссылка на проект скопирована');
    } catch {
      showNotice('Ссылка сформирована в адресной строке');
      window.history.replaceState(null, '', url);
    }
  };

  const addOpening = (kind: 'window' | 'door') => {
    const existingCount = project.room.openings.filter((o) => o.kind === kind).length;
    if (existingCount >= 4) {
      showNotice(`Максимум 4 ${kind === 'window' ? 'окна' : 'двери'}`);
      return;
    }
    const wall: WallSide = existingCount % 2 === 0 ? 'back' : 'left';
    const nextOp: OpeningConfig = {
      id: `${kind}_${Date.now().toString(36)}`,
      kind,
      wall,
      offset: existingCount % 2 === 0 ? -0.25 : 0.25,
      width: kind === 'window' ? 1.35 : 0.9,
      height: kind === 'window' ? 1.3 : 2.08,
      sillHeight: kind === 'window' ? 0.85 : 0,
    };
    onUpdateRoom((r) => ({ ...r, openings: [...r.openings, nextOp] }));
  };

  const removeOpening = (id: string) => {
    onUpdateRoom((r) => ({ ...r, openings: r.openings.filter((o) => o.id !== id) }));
  };

  return (
    <div className="flex h-[calc(100vh-65px)] w-full flex-col overflow-hidden bg-[#F6F5F2]">
      {/* Compact Studio Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPanelOpen((v) => !v)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-700 transition-colors hover:bg-stone-50"
            title={panelOpen ? 'Скрыть панель' : 'Показать панель'}
          >
            {panelOpen ? <PanelLeftClose className="h-4 w-4" /> : <PanelLeftOpen className="h-4 w-4" />}
          </button>

          {editingTitle ? (
            <input
              type="text"
              defaultValue={project.name}
              autoFocus
              onBlur={(e) => {
                onRenameProject(e.target.value.trim() || project.name);
                setEditingTitle(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  onRenameProject((e.target as HTMLInputElement).value.trim() || project.name);
                  setEditingTitle(false);
                }
              }}
              className="rounded-md border border-stone-300 px-2 py-1 text-sm font-semibold text-stone-900 outline-none focus:border-stone-900"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingTitle(true)}
              className="truncate text-sm font-semibold text-stone-900 hover:text-stone-600"
              title="Нажмите, чтобы переименовать"
            >
              {project.name}
            </button>
          )}
          <span className="hidden text-xs text-stone-400 sm:inline">·</span>
          <span className="hidden font-mono text-xs text-stone-500 tabular-nums sm:inline">
            {getRoomArea(project.room)} м²
          </span>
        </div>

        {/* Center view switch & undo/redo */}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-lg bg-stone-100 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === '3d' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              3D-вид
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                viewMode === '2d' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              2D-план
            </button>
          </div>

          <div className="hidden items-center gap-1 sm:flex">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-35"
              title="Отменить (Undo)"
            >
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-700 transition-colors hover:bg-stone-50 disabled:opacity-35"
              title="Повторить (Redo)"
            >
              <Redo2 className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Right utility actions */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setGridSnap((v) => !v)}
            className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              gridSnap ? 'border-stone-900 bg-stone-900 text-white' : 'border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
            title="Привязка к сетке 0.1 м"
          >
            <Grid3x3 className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Сетка</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMeasureMode((v) => !v);
              setSecondarySelectedId(null);
            }}
            className={`flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap transition-colors ${
              measureMode ? 'border-[#8C6E48] bg-[#8C6E48] text-white' : 'border-stone-200 text-stone-700 hover:bg-stone-50'
            }`}
            title="Измерить расстояние между 2 объектами"
          >
            <Ruler className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Линейка</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDimensions((v) => !v)}
            className={`hidden h-8 w-8 items-center justify-center rounded-md border transition-colors sm:flex ${
              showDimensions ? 'border-stone-300 bg-stone-100 text-stone-900' : 'border-stone-200 text-stone-500 hover:bg-stone-50'
            }`}
            title="Показать / скрыть габариты"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleScreenshot}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-700 transition-colors hover:bg-stone-50"
            title="Экспорт скриншота PNG"
          >
            <Camera className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              exportProjectToJson(project);
              showNotice('Проект экспортирован в JSON');
            }}
            className="hidden h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-700 transition-colors hover:bg-stone-50 sm:flex"
            title="Скачать JSON"
          >
            <Download className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-700 transition-colors hover:bg-stone-50"
            title="Скопировать ссылку на проект"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={onOpenAI}
            className="hidden h-8 items-center gap-1.5 rounded-md bg-[#EAE2D6] px-3 text-xs font-semibold text-stone-900 whitespace-nowrap transition-colors hover:bg-[#DFD4C4] lg:flex"
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI Designer
          </button>
        </div>
      </div>

      {/* Main Studio Body */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Collapsible Left Studio Panel */}
        {panelOpen && (
          <aside className="absolute inset-y-0 left-0 z-20 flex w-[300px] max-w-[88vw] flex-col border-r border-stone-200 bg-white lg:static lg:z-0 lg:w-[310px]">
            {/* Tabs */}
            <div className="grid grid-cols-3 border-b border-stone-200 p-1.5">
              {(
                [
                  { id: 'furniture', label: 'Мебель' },
                  { id: 'room', label: 'Комната' },
                  { id: 'styles', label: 'Стили' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDrawerTab(tab.id)}
                  className={`rounded-md py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                    drawerTab === tab.id ? 'bg-stone-900 text-white' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="studio-scroll flex-1 overflow-y-auto p-4">
              {drawerTab === 'furniture' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-1">
                    {categories.slice(0, 7).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                          selectedCategory === cat
                            ? 'bg-[#EAE2D6] text-stone-900'
                            : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {categories.slice(7).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`rounded px-2 py-1 text-[11px] font-medium transition-colors ${
                          selectedCategory === cat
                            ? 'bg-[#EAE2D6] text-stone-900'
                            : 'bg-stone-100 text-stone-600 hover:bg-stone-200'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="divide-y divide-stone-100 border-t border-stone-100">
                    {visibleCatalog.map((item) => (
                      <div key={item.type} className="flex items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3 w-3 shrink-0 rounded-sm border border-stone-300"
                              style={{ backgroundColor: item.defaultColor }}
                            />
                            <p className="truncate text-sm font-semibold text-stone-900">{item.name}</p>
                          </div>
                          <p className="mt-0.5 font-mono text-[11px] text-stone-500 tabular-nums">
                            {item.width.toFixed(1)} × {item.depth.toFixed(1)} м
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onAddFurniture(item.type);
                            showNotice(`Добавлено: ${item.name}`);
                          }}
                          className="flex h-8 shrink-0 items-center gap-1 rounded-md border border-stone-200 bg-white px-2.5 text-xs font-medium text-stone-800 transition-colors hover:border-stone-900 hover:bg-stone-900 hover:text-white"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Добавить
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {drawerTab === 'room' && (
                <div className="space-y-5">
                  {/* Shape */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold text-stone-900">Форма комнаты</label>
                    <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-stone-100 p-1">
                      {(
                        [
                          { id: 'rectangular', label: 'Прямоугольная' },
                          { id: 'l-shape', label: 'L-образная' },
                        ] as const
                      ).map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          onClick={() => onUpdateRoom((r) => ({ ...r, shape: sh.id }))}
                          className={`rounded-md py-1.5 text-xs font-medium transition-colors ${
                            project.room.shape === sh.id
                              ? 'bg-white text-stone-900 shadow-sm'
                              : 'text-stone-600 hover:text-stone-900'
                          }`}
                        >
                          {sh.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Dimensions */}
                  <div className="space-y-3 border-t border-stone-100 pt-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-stone-700">Ширина</span>
                      <span className="font-mono text-xs text-stone-900 tabular-nums">
                        {project.room.width.toFixed(1)} м
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3.0}
                      max={9.0}
                      step={0.2}
                      value={project.room.width}
                      onChange={(e) => onUpdateRoom((r) => ({ ...r, width: Number(e.target.value) }))}
                      className="roomify-slider w-full"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-medium text-stone-700">Длина</span>
                      <span className="font-mono text-xs text-stone-900 tabular-nums">
                        {project.room.length.toFixed(1)} м
                      </span>
                    </div>
                    <input
                      type="range"
                      min={3.0}
                      max={8.0}
                      step={0.2}
                      value={project.room.length}
                      onChange={(e) => onUpdateRoom((r) => ({ ...r, length: Number(e.target.value) }))}
                      className="roomify-slider w-full"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-medium text-stone-700">Высота стен</span>
                      <span className="font-mono text-xs text-stone-900 tabular-nums">
                        {project.room.height.toFixed(1)} м
                      </span>
                    </div>
                    <input
                      type="range"
                      min={2.4}
                      max={4.0}
                      step={0.1}
                      value={project.room.height}
                      onChange={(e) => onUpdateRoom((r) => ({ ...r, height: Number(e.target.value) }))}
                      className="roomify-slider w-full"
                    />

                    {project.room.shape === 'l-shape' && (
                      <>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs font-medium text-stone-700">Вырез X</span>
                          <span className="font-mono text-xs text-stone-900 tabular-nums">
                            {project.room.cutWidth.toFixed(1)} м
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1.2}
                          max={Math.max(1.4, project.room.width - 1.8)}
                          step={0.1}
                          value={project.room.cutWidth}
                          onChange={(e) => onUpdateRoom((r) => ({ ...r, cutWidth: Number(e.target.value) }))}
                          className="roomify-slider w-full"
                        />
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs font-medium text-stone-700">Вырез Z</span>
                          <span className="font-mono text-xs text-stone-900 tabular-nums">
                            {project.room.cutLength.toFixed(1)} м
                          </span>
                        </div>
                        <input
                          type="range"
                          min={1.2}
                          max={Math.max(1.4, project.room.length - 1.8)}
                          step={0.1}
                          value={project.room.cutLength}
                          onChange={(e) => onUpdateRoom((r) => ({ ...r, cutLength: Number(e.target.value) }))}
                          className="roomify-slider w-full"
                        />
                      </>
                    )}
                  </div>

                  {/* Walls */}
                  <div className="space-y-3 border-t border-stone-100 pt-4">
                    <label className="text-xs font-semibold text-stone-900">Стены и фактура</label>
                    <div className="flex flex-wrap gap-2">
                      {WALL_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          onClick={() => onUpdateRoom((r) => ({ ...r, wallColor: hex }))}
                          className={`h-7 w-7 rounded-full border transition-transform hover:scale-105 ${
                            project.room.wallColor.toLowerCase() === hex.toLowerCase()
                              ? 'border-stone-900 ring-2 ring-stone-900/20'
                              : 'border-stone-300'
                          }`}
                          style={{ backgroundColor: hex }}
                          title={hex}
                        />
                      ))}
                      <input
                        type="color"
                        value={project.room.wallColor}
                        onChange={(e) => onUpdateRoom((r) => ({ ...r, wallColor: e.target.value }))}
                        className="h-7 w-7 cursor-pointer rounded-full border border-stone-300 bg-transparent p-0"
                        title="Свой цвет стен"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {WALL_TEXTURE_OPTIONS.map((wt) => (
                        <button
                          key={wt.id}
                          type="button"
                          onClick={() => onUpdateRoom((r) => ({ ...r, wallTexture: wt.id }))}
                          className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                            project.room.wallTexture === wt.id
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          {wt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Floor */}
                  <div className="space-y-2.5 border-t border-stone-100 pt-4">
                    <label className="text-xs font-semibold text-stone-900">Напольное покрытие</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {FLOOR_OPTIONS.map((fl) => (
                        <button
                          key={fl.id}
                          type="button"
                          onClick={() => onUpdateRoom((r) => ({ ...r, floorType: fl.id, floorColor: fl.color }))}
                          className={`flex items-center gap-2 rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                            project.room.floorType === fl.id
                              ? 'border-stone-900 bg-[#F4F0E9] text-stone-900'
                              : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 shrink-0 rounded-sm border border-stone-300"
                            style={{ backgroundColor: fl.color }}
                          />
                          {fl.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Lighting */}
                  <div className="space-y-3 border-t border-stone-100 pt-4">
                    <label className="text-xs font-semibold text-stone-900">Освещение</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {LIGHTING_OPTIONS.map((lm) => (
                        <button
                          key={lm.id}
                          type="button"
                          onClick={() => onUpdateRoom((r) => ({ ...r, lightingMode: lm.id }))}
                          className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors ${
                            project.room.lightingMode === lm.id
                              ? 'border-stone-900 bg-stone-900 text-white'
                              : 'border-stone-200 text-stone-700 hover:bg-stone-50'
                          }`}
                        >
                          {lm.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-medium text-stone-700">Потолочный свет</span>
                      <span className="font-mono text-xs tabular-nums text-stone-700">
                        {Math.round(project.room.ceilingLightIntensity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.2}
                      max={1.6}
                      step={0.05}
                      value={project.room.ceilingLightIntensity}
                      onChange={(e) =>
                        onUpdateRoom((r) => ({ ...r, ceilingLightIntensity: Number(e.target.value) }))
                      }
                      className="roomify-slider w-full"
                    />

                    <div className="flex items-center justify-between pt-1">
                      <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-stone-700">
                        <input
                          type="checkbox"
                          checked={project.room.ledEnabled}
                          onChange={(e) => onUpdateRoom((r) => ({ ...r, ledEnabled: e.target.checked }))}
                          className="h-4 w-4 rounded border-stone-300 accent-stone-900"
                        />
                        LED-подсветка потолка
                      </label>
                      {project.room.ledEnabled && (
                        <input
                          type="color"
                          value={project.room.ledColor}
                          onChange={(e) => onUpdateRoom((r) => ({ ...r, ledColor: e.target.value }))}
                          className="h-6 w-8 cursor-pointer rounded border border-stone-200"
                        />
                      )}
                    </div>
                  </div>

                  {/* Windows & Doors */}
                  <div className="space-y-2.5 border-t border-stone-100 pt-4">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-stone-900">Окна и двери</label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => addOpening('window')}
                          className="rounded border border-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                        >
                          + Окно
                        </button>
                        <button
                          type="button"
                          onClick={() => addOpening('door')}
                          className="rounded border border-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                        >
                          + Дверь
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {project.room.openings.map((op) => (
                        <div key={op.id} className="rounded-lg border border-stone-200 bg-stone-50 p-2.5 text-xs">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-stone-800">
                              {op.kind === 'window' ? 'Окно' : 'Дверь'}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeOpening(op.id)}
                              className="text-stone-400 hover:text-stone-800"
                              title="Удалить"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="mt-2 flex items-center gap-2">
                            <select
                              value={op.wall}
                              onChange={(e) =>
                                onUpdateRoom((r) => ({
                                  ...r,
                                  openings: r.openings.map((o) =>
                                    o.id === op.id ? { ...o, wall: e.target.value as WallSide } : o
                                  ),
                                }))
                              }
                              className="rounded border border-stone-200 bg-white px-1.5 py-1 text-[11px]"
                            >
                              <option value="back">Задняя стена</option>
                              <option value="left">Левая стена</option>
                            </select>
                            <input
                              type="range"
                              min={-0.38}
                              max={0.38}
                              step={0.02}
                              value={op.offset}
                              onChange={(e) =>
                                onUpdateRoom((r) => ({
                                  ...r,
                                  openings: r.openings.map((o) =>
                                    o.id === op.id ? { ...o, offset: Number(e.target.value) } : o
                                  ),
                                }))
                              }
                              className="roomify-slider flex-1"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {drawerTab === 'styles' && (
                <div className="space-y-3">
                  <p className="text-xs text-stone-500">
                    Выбор стиля обновляет отделку стен, пол, освещение и базовую расстановку мебели.
                  </p>
                  {STYLE_PRESETS.map((style) => (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => {
                        onApplyStyle(style.id);
                        setSelectedId(null);
                        showNotice(`Применён стиль: ${style.name}`);
                      }}
                      className={`group w-full overflow-hidden rounded-lg border text-left transition-all ${
                        project.styleId === style.id
                          ? 'border-stone-900 bg-[#FAF7F2]'
                          : 'border-stone-200 bg-white hover:border-stone-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 p-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-900">{style.name}</p>
                          <p className="text-xs text-stone-500">{style.subtitle}</p>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          {style.palette.map((c) => (
                            <span
                              key={c}
                              className="h-4 w-4 rounded-sm border border-stone-200"
                              style={{ backgroundColor: c }}
                            />
                          ))}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Unobstructed Central 3D / 2D Viewport */}
        <div className="relative flex-1 overflow-hidden">
          {viewMode === '3d' ? (
            <RoomViewport3D
              ref={viewportRef}
              room={project.room}
              items={project.items}
              selectedId={selectedId}
              secondarySelectedId={secondarySelectedId}
              gridSnap={gridSnap}
              measureMode={measureMode}
              showDimensions={showDimensions}
              onSelect={handleSelect}
              onMoveItem={onMoveItem}
              onDragStart={onBeginDragHistory}
            />
          ) : (
            <RoomPlan2D
              room={project.room}
              items={project.items}
              selectedId={selectedId}
              secondarySelectedId={secondarySelectedId}
              gridSnap={gridSnap}
              measureMode={measureMode}
              showDimensions={showDimensions}
              onSelect={handleSelect}
              onMoveItem={onMoveItem}
              onDragStart={onBeginDragHistory}
            />
          )}

          {/* Contextual Bottom Dock: Camera Presets OR Selected Object Controls */}
          <div className="pointer-events-none absolute right-0 bottom-4 left-0 flex justify-center px-3">
            <div className="pointer-events-auto flex max-w-full items-center gap-2 overflow-x-auto rounded-xl border border-stone-200/90 bg-white/95 px-3 py-2 shadow-sm">
              {selectedItem && !measureMode ? (
                <>
                  <div className="flex shrink-0 items-center gap-2 pr-2 border-r border-stone-200">
                    <span
                      className="h-3.5 w-3.5 rounded-sm border border-stone-300"
                      style={{ backgroundColor: selectedItem.color }}
                    />
                    <span className="text-xs font-semibold text-stone-900 whitespace-nowrap">
                      {CATALOG_MAP[selectedItem.type].name}
                    </span>
                  </div>

                  {/* Rotate */}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateItem(selectedItem.id, {
                        rotation: { ...selectedItem.rotation, y: selectedItem.rotation.y + Math.PI / 4 },
                      })
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                    title="Повернуть на -45°"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateItem(selectedItem.id, {
                        rotation: { ...selectedItem.rotation, y: selectedItem.rotation.y - Math.PI / 4 },
                      })
                    }
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                    title="Повернуть на +45°"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                  </button>

                  {/* Scale */}
                  <div className="flex shrink-0 items-center gap-1.5 border-l border-stone-200 pl-2">
                    <span className="text-[11px] text-stone-500">Масштаб</span>
                    <input
                      type="range"
                      min={0.65}
                      max={1.45}
                      step={0.05}
                      value={selectedItem.scale.x}
                      onChange={(e) => {
                        const s = Number(e.target.value);
                        onUpdateItem(selectedItem.id, { scale: { x: s, y: s, z: s } });
                      }}
                      className="roomify-slider w-16"
                    />
                  </div>

                  {/* Color swatches */}
                  <div className="flex shrink-0 items-center gap-1 border-l border-stone-200 pl-2">
                    {CATALOG_MAP[selectedItem.type].swatches.slice(0, 5).map((sw) => (
                      <button
                        key={sw}
                        type="button"
                        onClick={() => onUpdateItem(selectedItem.id, { color: sw })}
                        className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                          selectedItem.color.toLowerCase() === sw.toLowerCase()
                            ? 'border-stone-900 ring-1 ring-stone-900'
                            : 'border-stone-300'
                        }`}
                        style={{ backgroundColor: sw }}
                        title={sw}
                      />
                    ))}
                  </div>

                  {/* Duplicate & Delete */}
                  <div className="flex shrink-0 items-center gap-1 border-l border-stone-200 pl-2">
                    <button
                      type="button"
                      onClick={() => onDuplicateItem(selectedItem.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:bg-stone-100"
                      title="Дублировать"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteItem(selectedItem.id);
                        setSelectedId(null);
                      }}
                      className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-700 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                      title="Удалить"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center gap-1 text-stone-500 pr-2 border-r border-stone-200">
                    <Layers className="h-3.5 w-3.5" />
                    <span className="text-xs font-medium whitespace-nowrap">Камера</span>
                  </div>
                  {CAMERA_PRESETS.map((cp) => (
                    <button
                      key={cp.id}
                      type="button"
                      onClick={() => {
                        setViewMode('3d');
                        viewportRef.current?.setCameraPreset(cp.id);
                      }}
                      className="rounded-md px-2.5 py-1.5 text-xs font-medium text-stone-700 whitespace-nowrap transition-colors hover:bg-stone-100 hover:text-stone-900"
                    >
                      {cp.label}
                    </button>
                  ))}
                  <span className="hidden text-xs text-stone-400 pl-2 border-l border-stone-200 md:inline whitespace-nowrap">
                    {project.items.length} предмет(ов)
                  </span>
                </>
              )}
            </div>
          </div>

          {toast && (
            <div className="pointer-events-none absolute top-14 left-1/2 -translate-x-1/2 rounded-md bg-stone-900 px-3.5 py-1.5 text-xs font-medium text-white shadow-sm">
              {toast}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
