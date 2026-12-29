import { useCallback, useEffect, useRef, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { EditorView } from './components/EditorView';
import { AIDesignerView } from './components/AIDesignerView';
import { HomeView } from './components/HomeView';
import { ProjectsView } from './components/ProjectsView';
import { StylesView } from './components/StylesView';
import { CATALOG_MAP, createFurnitureId } from './data/catalog';
import { STYLES_MAP } from './data/styles';
import type {
  AIPlanResponse,
  AppPage,
  FurnitureItem,
  FurnitureType,
  RoomConfig,
  RoomProject,
} from './types/room';
import { clampToRoom } from './utils/roomGeometry';
import {
  buildProjectFromStyle,
  createEmptyProject,
  duplicateProject,
  loadProjects,
  parseShareUrlHash,
  saveProjects,
} from './utils/storage';

interface SceneSnapshot {
  room: RoomConfig;
  items: FurnitureItem[];
}

export default function App() {
  const [page, setPage] = useState<AppPage>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState<RoomProject[]>(() => {
    const shared = parseShareUrlHash();
    const list = loadProjects();
    if (shared) {
      return [shared, ...list];
    }
    return list;
  });

  const [activeProjectId, setActiveProjectId] = useState<string>(() => projects[0]?.id ?? '');

  // Undo/Redo history for active project scene edits
  const [past, setPast] = useState<SceneSnapshot[]>([]);
  const [future, setFuture] = useState<SceneSnapshot[]>([]);
  const dragSnapshotRef = useRef<SceneSnapshot | null>(null);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? projects[0];

  // Auto-save projects to LocalStorage whenever state changes
  useEffect(() => {
    saveProjects(projects);
  }, [projects]);

  // Clear hash after importing a shared link on first mount so refreshes don't duplicate
  useEffect(() => {
    if (window.location.hash.startsWith('#share=')) {
      setPage('editor');
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }, []);

  const pushHistory = useCallback((project: RoomProject) => {
    const snap: SceneSnapshot = {
      room: JSON.parse(JSON.stringify(project.room)),
      items: JSON.parse(JSON.stringify(project.items)),
    };
    setPast((prev) => [...prev.slice(-24), snap]);
    setFuture([]);
  }, []);

  const mutateActiveProject = useCallback(
    (updater: (p: RoomProject) => RoomProject, recordHistory = true) => {
      setProjects((prev) =>
        prev.map((p) => {
          if (p.id !== activeProjectId) return p;
          if (recordHistory) {
            pushHistory(p);
          }
          const updated = updater(p);
          return { ...updated, updatedAt: new Date().toISOString() };
        })
      );
    },
    [activeProjectId, pushHistory]
  );

  const handleUndo = useCallback(() => {
    if (past.length === 0 || !activeProject) return;
    const previous = past[past.length - 1];
    const currentSnap: SceneSnapshot = {
      room: JSON.parse(JSON.stringify(activeProject.room)),
      items: JSON.parse(JSON.stringify(activeProject.items)),
    };
    setPast((prev) => prev.slice(0, -1));
    setFuture((prev) => [currentSnap, ...prev.slice(0, 24)]);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProjectId
          ? { ...p, room: previous.room, items: previous.items, updatedAt: new Date().toISOString() }
          : p
      )
    );
  }, [past, activeProject, activeProjectId]);

  const handleRedo = useCallback(() => {
    if (future.length === 0 || !activeProject) return;
    const next = future[0];
    const currentSnap: SceneSnapshot = {
      room: JSON.parse(JSON.stringify(activeProject.room)),
      items: JSON.parse(JSON.stringify(activeProject.items)),
    };
    setFuture((prev) => prev.slice(1));
    setPast((prev) => [...prev.slice(-24), currentSnap]);
    setProjects((prev) =>
      prev.map((p) =>
        p.id === activeProjectId
          ? { ...p, room: next.room, items: next.items, updatedAt: new Date().toISOString() }
          : p
      )
    );
  }, [future, activeProject, activeProjectId]);

  const handleUpdateRoom = useCallback(
    (updater: (prev: RoomConfig) => RoomConfig) => {
      mutateActiveProject((p) => {
        const nextRoom = updater(p.room);
        const clampedItems = p.items.map((item) => {
          const c = clampToRoom(item.position.x, item.position.z, nextRoom, 0.25);
          return { ...item, position: { ...item.position, x: c.x, z: c.z } };
        });
        return { ...p, room: nextRoom, items: clampedItems };
      }, true);
    },
    [mutateActiveProject]
  );

  const handleAddFurniture = useCallback(
    (type: FurnitureType) => {
      const cat = CATALOG_MAP[type];
      mutateActiveProject((p) => {
        const jitter = ((p.items.length % 5) - 2) * 0.22;
        const pos = clampToRoom(jitter, jitter * 0.8, p.room, 0.4);
        const newItem: FurnitureItem = {
          id: createFurnitureId(type),
          type,
          position: { x: pos.x, y: 0, z: pos.z },
          rotation: { x: 0, y: 0, z: 0 },
          scale: { x: 1, y: 1, z: 1 },
          color: cat.defaultColor,
        };
        return { ...p, items: [...p.items, newItem] };
      }, true);
    },
    [mutateActiveProject]
  );

  const handleBeginDragHistory = useCallback(() => {
    if (!activeProject) return;
    dragSnapshotRef.current = {
      room: JSON.parse(JSON.stringify(activeProject.room)),
      items: JSON.parse(JSON.stringify(activeProject.items)),
    };
  }, [activeProject]);

  const handleMoveItem = useCallback(
    (id: string, x: number, z: number, commitHistory: boolean) => {
      if (commitHistory && dragSnapshotRef.current) {
        setPast((prev) => [...prev.slice(-24), dragSnapshotRef.current!]);
        setFuture([]);
        dragSnapshotRef.current = null;
      }
      setProjects((prev) =>
        prev.map((p) =>
          p.id === activeProjectId
            ? {
                ...p,
                updatedAt: new Date().toISOString(),
                items: p.items.map((it) =>
                  it.id === id ? { ...it, position: { ...it.position, x, z } } : it
                ),
              }
            : p
        )
      );
    },
    [activeProjectId]
  );

  const handleUpdateItem = useCallback(
    (id: string, patch: Partial<FurnitureItem>) => {
      mutateActiveProject(
        (p) => ({
          ...p,
          items: p.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
        }),
        true
      );
    },
    [mutateActiveProject]
  );

  const handleDuplicateItem = useCallback(
    (id: string) => {
      mutateActiveProject((p) => {
        const src = p.items.find((i) => i.id === id);
        if (!src) return p;
        const pos = clampToRoom(src.position.x + 0.45, src.position.z + 0.35, p.room, 0.3);
        const copy: FurnitureItem = {
          ...src,
          id: createFurnitureId(src.type),
          position: { x: pos.x, y: 0, z: pos.z },
          rotation: { ...src.rotation },
          scale: { ...src.scale },
        };
        return { ...p, items: [...p.items, copy] };
      }, true);
    },
    [mutateActiveProject]
  );

  const handleDeleteItem = useCallback(
    (id: string) => {
      mutateActiveProject(
        (p) => ({ ...p, items: p.items.filter((i) => i.id !== id) }),
        true
      );
    },
    [mutateActiveProject]
  );

  const handleApplyStyleToActive = useCallback(
    (styleId: string) => {
      const style = STYLES_MAP[styleId];
      if (!style) return;
      mutateActiveProject((p) => {
        const nextRoom: RoomConfig = {
          ...p.room,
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
        const nextItems: FurnitureItem[] = style.items.map((it) => {
          const clamped = clampToRoom(it.position.x, it.position.z, nextRoom, 0.25);
          return {
            ...it,
            id: createFurnitureId(it.type),
            position: { x: clamped.x, y: 0, z: clamped.z },
            rotation: { ...it.rotation },
            scale: { ...it.scale },
          };
        });
        return { ...p, styleId: style.id, room: nextRoom, items: nextItems };
      }, true);
    },
    [mutateActiveProject]
  );

  const handleApplyAIPlan = useCallback(
    (plan: AIPlanResponse) => {
      mutateActiveProject((p) => {
        const nextRoom: RoomConfig = {
          ...p.room,
          wallColor: plan.wallColor || p.room.wallColor,
          wallTexture: plan.wallTexture || p.room.wallTexture,
          floorColor: plan.floorColor || p.room.floorColor,
          floorType: plan.floorType || p.room.floorType,
          lightingMode: plan.lightingMode || p.room.lightingMode,
          ceilingLightColor: plan.ceilingLightColor || p.room.ceilingLightColor,
          ledEnabled: Boolean(plan.ledEnabled),
          ledColor: plan.ledColor || p.room.ledColor,
        };
        const nextItems: FurnitureItem[] = (plan.items || [])
          .filter((it) => CATALOG_MAP[it.type])
          .map((it) => {
            const clamped = clampToRoom(Number(it.x) || 0, Number(it.z) || 0, nextRoom, 0.25);
            const sc = Math.max(0.75, Math.min(1.35, Number(it.scale) || 1));
            return {
              id: createFurnitureId(it.type),
              type: it.type,
              position: { x: clamped.x, y: 0, z: clamped.z },
              rotation: { x: 0, y: ((Number(it.rotationY) || 0) * Math.PI) / 180, z: 0 },
              scale: { x: sc, y: it.type === 'rug' ? 1 : sc, z: sc },
              color: it.color || CATALOG_MAP[it.type].defaultColor,
            };
          });
        return {
          ...p,
          name: plan.title ? plan.title.slice(0, 42) : p.name,
          room: nextRoom,
          items: nextItems,
        };
      }, true);
      setPage('editor');
    },
    [mutateActiveProject]
  );

  const openNewProjectWithStyle = (styleId: string) => {
    const created = buildProjectFromStyle(styleId);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setPast([]);
    setFuture([]);
    setPage('editor');
  };

  const handleCreateEmptyProject = () => {
    const created = createEmptyProject(`Комната ${projects.length + 1}`);
    setProjects((prev) => [created, ...prev]);
    setActiveProjectId(created.id);
    setPast([]);
    setFuture([]);
    setPage('editor');
  };

  const navItems: { id: AppPage; label: string }[] = [
    { id: 'home', label: 'Главная' },
    { id: 'projects', label: 'Мои проекты' },
    { id: 'styles', label: 'Стили' },
    { id: 'ai', label: 'AI Designer' },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-white text-stone-900">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-8 px-6 md:px-10">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setPage('home')}
            className="font-display text-lg font-bold tracking-[0.06em] text-stone-900 whitespace-nowrap shrink-0"
          >
            ROOMIFY
          </button>

          {/* Zone 2: 4 single-line text navigation links */}
          <nav className="hidden items-center gap-7 md:flex">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPage(item.id)}
                className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  page === item.id
                    ? 'text-stone-900 underline decoration-stone-900 decoration-2 underline-offset-8'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setPage('editor')}
              className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 whitespace-nowrap shrink-0"
            >
              Создать комнату
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 text-stone-700 md:hidden"
              aria-label="Меню"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav className="flex flex-col border-t border-stone-200 bg-white px-6 py-3 md:hidden">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`py-2.5 text-left text-sm font-medium ${
                  page === item.id ? 'text-stone-900 font-semibold' : 'text-stone-600'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Active Page */}
      {page === 'home' && (
        <HomeView
          onCreateRoom={() => setPage('editor')}
          onOpenStyle={openNewProjectWithStyle}
          onNavigate={(target) => setPage(target)}
        />
      )}

      {page === 'editor' && activeProject && (
        <EditorView
          project={activeProject}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
          onRenameProject={(name) => mutateActiveProject((p) => ({ ...p, name }), false)}
          onUpdateRoom={handleUpdateRoom}
          onAddFurniture={handleAddFurniture}
          onMoveItem={handleMoveItem}
          onBeginDragHistory={handleBeginDragHistory}
          onUpdateItem={handleUpdateItem}
          onDuplicateItem={handleDuplicateItem}
          onDeleteItem={handleDeleteItem}
          onApplyStyle={handleApplyStyleToActive}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onOpenAI={() => setPage('ai')}
        />
      )}

      {page === 'projects' && (
        <ProjectsView
          projects={projects}
          activeProjectId={activeProject?.id ?? ''}
          onOpenProject={(id) => {
            setActiveProjectId(id);
            setPast([]);
            setFuture([]);
            setPage('editor');
          }}
          onCreateProject={handleCreateEmptyProject}
          onRenameProject={(id, name) =>
            setProjects((prev) =>
              prev.map((p) => (p.id === id ? { ...p, name, updatedAt: new Date().toISOString() } : p))
            )
          }
          onDuplicateProject={(id) => {
            const src = projects.find((p) => p.id === id);
            if (!src) return;
            const copy = duplicateProject(src);
            setProjects((prev) => [copy, ...prev]);
          }}
          onDeleteProject={(id) => {
            setProjects((prev) => {
              const next = prev.filter((p) => p.id !== id);
              if (next.length === 0) {
                const fallback = buildProjectFromStyle('scandinavian', 'Новый проект');
                setActiveProjectId(fallback.id);
                return [fallback];
              }
              if (id === activeProjectId) {
                setActiveProjectId(next[0].id);
              }
              return next;
            });
          }}
          onImportProject={(proj) => {
            setProjects((prev) => [proj, ...prev]);
            setActiveProjectId(proj.id);
            setPast([]);
            setFuture([]);
            setPage('editor');
          }}
        />
      )}

      {page === 'styles' && (
        <StylesView
          onOpenNewWithStyle={openNewProjectWithStyle}
          onApplyToCurrent={(styleId) => {
            handleApplyStyleToActive(styleId);
            setPage('editor');
          }}
        />
      )}

      {page === 'ai' && activeProject && (
        <AIDesignerView
          currentRoom={activeProject.room}
          onApplyPlan={handleApplyAIPlan}
          onApplyPreset={(styleId) => {
            handleApplyStyleToActive(styleId);
            setPage('editor');
          }}
        />
      )}
    </div>
  );
}
