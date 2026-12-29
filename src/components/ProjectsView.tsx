import { useRef, useState } from 'react';
import { Copy, Download, FolderOpen, Plus, Trash2, Upload } from 'lucide-react';
import { CATALOG_MAP } from '../data/catalog';
import type { RoomProject } from '../types/room';
import { getRoomArea, getRoomPolygon } from '../utils/roomGeometry';
import { exportProjectToJson, validateImportedProject } from '../utils/storage';

interface ProjectsViewProps {
  projects: RoomProject[];
  activeProjectId: string;
  onOpenProject: (id: string) => void;
  onCreateProject: () => void;
  onRenameProject: (id: string, name: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onImportProject: (project: RoomProject) => void;
}

function MiniFloorPlan({ project }: { project: RoomProject }) {
  const { room, items } = project;
  const pad = 0.7;
  const viewW = room.width + pad * 2;
  const viewH = room.length + pad * 2;
  const poly = getRoomPolygon(room)
    .map((p) => `${p.x},${p.z}`)
    .join(' ');

  return (
    <svg
      viewBox={`${-room.width / 2 - pad} ${-room.length / 2 - pad} ${viewW} ${viewH}`}
      className="h-36 w-full bg-[#F6F5F2] p-3"
    >
      <polygon
        points={poly}
        fill={room.floorColor || '#E5D8C5'}
        fillOpacity={0.35}
        stroke="#1C1917"
        strokeWidth={0.12}
      />
      {items.map((item) => {
        const cat = CATALOG_MAP[item.type];
        const w = cat.width * item.scale.x;
        const d = cat.depth * item.scale.z;
        const deg = (item.rotation.y * 180) / Math.PI;
        return (
          <rect
            key={item.id}
            x={-w / 2}
            y={-d / 2}
            width={w}
            height={d}
            transform={`translate(${item.position.x}, ${item.position.z}) rotate(${-deg})`}
            fill={item.color}
            fillOpacity={item.type === 'rug' ? 0.4 : 0.85}
            stroke="#292524"
            strokeWidth={0.03}
          />
        );
      })}
    </svg>
  );
}

export function ProjectsView({
  projects,
  activeProjectId,
  onOpenProject,
  onCreateProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onImportProject,
}: ProjectsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [importError, setImportError] = useState<string | null>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text);
      const valid = validateImportedProject(json);
      if (!valid) {
        setImportError('Файл не соответствует формату проекта ROOMIFY JSON.');
        return;
      }
      onImportProject(valid);
    } catch {
      setImportError('Не удалось прочитать JSON-файл.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <main className="mx-auto max-w-[1360px] px-6 py-10 md:px-10 md:py-14">
      <div className="flex flex-col justify-between gap-4 border-b border-stone-200 pb-6 sm:flex-row sm:items-end">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-stone-900">
            Мои проекты
          </h1>
          <p className="mt-1.5 text-sm text-stone-600">
            Все изменения автоматически сохраняются в LocalStorage вашего браузера.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-stone-900 hover:bg-stone-50"
          >
            <Upload className="h-3.5 w-3.5" />
            Импорт JSON
          </button>
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800"
          >
            <Plus className="h-3.5 w-3.5" />
            Новый проект
          </button>
        </div>
      </div>

      {importError && (
        <div className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {importError}
        </div>
      )}

      {projects.length === 0 ? (
        <div className="mt-14 rounded-xl border border-dashed border-stone-300 py-16 text-center">
          <p className="font-display text-lg font-semibold text-stone-900">
            Пока нет сохранённых проектов
          </p>
          <p className="mt-1 text-sm text-stone-500">Создайте первую комнату или импортируйте JSON.</p>
          <button
            type="button"
            onClick={onCreateProject}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
          >
            <Plus className="h-4 w-4" />
            Создать комнату
          </button>
        </div>
      ) : (
        <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((proj) => {
            const isActive = proj.id === activeProjectId;
            const dateStr = new Date(proj.updatedAt).toLocaleDateString('ru-RU', {
              day: 'numeric',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={proj.id}
                className={`flex flex-col overflow-hidden rounded-xl border bg-white transition-shadow hover:shadow-md ${
                  isActive ? 'border-stone-900' : 'border-stone-200'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenProject(proj.id)}
                  className="block w-full border-b border-stone-100 text-left"
                >
                  <MiniFloorPlan project={proj} />
                </button>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    {editingId === proj.id ? (
                      <input
                        type="text"
                        value={draftName}
                        autoFocus
                        onChange={(e) => setDraftName(e.target.value)}
                        onBlur={() => {
                          if (draftName.trim()) onRenameProject(proj.id, draftName.trim());
                          setEditingId(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            if (draftName.trim()) onRenameProject(proj.id, draftName.trim());
                            setEditingId(null);
                          }
                        }}
                        className="w-full rounded border border-stone-300 px-2 py-1 text-sm font-semibold outline-none focus:border-stone-900"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(proj.id);
                          setDraftName(proj.name);
                        }}
                        className="truncate text-left font-display text-base font-semibold text-stone-900 hover:text-[#8C6E48]"
                        title="Нажмите, чтобы переименовать"
                      >
                        {proj.name}
                      </button>
                    )}

                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                      <span className="font-mono tabular-nums">
                        {proj.room.width.toFixed(1)}×{proj.room.length.toFixed(1)} м
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{getRoomArea(proj.room)} м²</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.items.length} предмет(ов)</span>
                    </div>
                    <p className="mt-1 text-[11px] text-stone-400">Обновлён {dateStr}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-100 pt-3">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id)}
                      className="inline-flex items-center gap-1.5 rounded-md bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-stone-800"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      Открыть
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onDuplicateProject(proj.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                        title="Дублировать"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => exportProjectToJson(proj)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-600 hover:bg-stone-100 hover:text-stone-900"
                        title="Экспорт JSON"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteProject(proj.id)}
                        className="flex h-8 w-8 items-center justify-center rounded-md border border-stone-200 text-stone-600 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                        title="Удалить"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
