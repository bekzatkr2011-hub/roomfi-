import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, ImagePlus, Loader2, Sparkles, X } from 'lucide-react';
import { CATALOG_MAP } from '../data/catalog';
import { STYLE_PRESETS } from '../data/styles';
import type { AIPlanResponse, RoomConfig } from '../types/room';

interface AIDesignerViewProps {
  currentRoom: RoomConfig;
  onApplyPlan: (plan: AIPlanResponse) => void;
  onApplyPreset: (styleId: string) => void;
}

const EXAMPLE_PROMPTS = [
  'Сделай комнату современной, с тёмными стенами, LED-подсветкой, большой кроватью и игровым ПК',
  'Светлая скандинавская спальня с дубовым полом, мягким ковром, растением и торшером',
  'Минималистичная гостиная в белых и бежевых тонах с большим диваном, ТВ-тумбой и стеллажом',
  'Японский интерьер джапанди с татами, низкой кроватью, тёплым светом и деревянным столиком',
];

export function AIDesignerView({ currentRoom, onApplyPlan, onApplyPreset }: AIDesignerViewProps) {
  const [prompt, setPrompt] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [apiStatus, setApiStatus] = useState<'checking' | 'ready' | 'offline'>('checking');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [plan, setPlan] = useState<AIPlanResponse | null>(null);
  const [usedImage, setUsedImage] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/ai-status')
      .then((res) => (res.ok ? res.json() : { configured: false }))
      .then((data) => {
        if (!active) return;
        setApiStatus(data?.configured ? 'ready' : 'offline');
      })
      .catch(() => {
        if (active) setApiStatus('offline');
      });
    return () => {
      active = false;
    };
  }, []);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Пожалуйста, выберите изображение (PNG, JPEG или WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Размер изображения не должен превышать 5 МБ.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleGenerate = async () => {
    setErrorMsg(null);
    if (!prompt.trim() && !imageDataUrl) {
      setErrorMsg('Введите описание комнаты или загрузите фотографию.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/ai-design', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: prompt.trim(),
          image: imageDataUrl || undefined,
          room: {
            width: currentRoom.width,
            length: currentRoom.length,
            shape: currentRoom.shape,
            cutWidth: currentRoom.cutWidth,
            cutLength: currentRoom.cutLength,
          },
        }),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 503 || response.status === 404) {
          setApiStatus('offline');
        }
        setErrorMsg(
          data?.message ||
            'AI-сервис сейчас недоступен (API-ключ не настроен на сервере). Вы можете применить любой готовый стиль ниже или настроить комнату вручную в 3D-редакторе.'
        );
        return;
      }

      if (data?.plan) {
        setPlan(data.plan as AIPlanResponse);
        setUsedImage(Boolean(data.usedImage));
      } else {
        setErrorMsg('Получен некорректный ответ от сервера.');
      }
    } catch {
      setApiStatus('offline');
      setErrorMsg(
        'Не удалось подключиться к серверному API (/api/ai-design). Приложение работает в локальном демо-режиме — выберите готовый стиль ниже или отредактируйте комнату вручную.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-[1180px] px-6 py-10 md:px-10 md:py-14">
      <div className="border-b border-stone-200 pb-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-stone-900">
            AI Designer
          </h1>
          <span className="text-xs text-stone-500">
            Текущая комната:{' '}
            <span className="font-mono tabular-nums text-stone-800">
              {currentRoom.width.toFixed(1)} × {currentRoom.length.toFixed(1)} м
            </span>{' '}
            · {currentRoom.shape === 'l-shape' ? 'L-образная' : 'Прямоугольная'}
          </span>
        </div>
        <p className="mt-2 max-w-[65ch] text-sm text-stone-600">
          Опишите желаемую атмосферу, материалы и мебель — AI вернёт структурированный план (цвета,
          напольное покрытие, освещение и точные позиции предметов) и применит его к вашей 3D-сцене.
        </p>
      </div>

      {/* Honest API availability notice when offline/demo */}
      {apiStatus === 'offline' && (
        <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#DFD2BE] bg-[#FAF6EE] px-4 py-3.5 text-sm text-stone-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#8C6E48]" />
          <div className="space-y-1">
            <p className="font-semibold">Демо-режим без подключённого AI API</p>
            <p className="text-xs leading-relaxed text-stone-600">
              Серверный ключ <code className="font-mono">GEMINI_API_KEY</code> не найден, поэтому
              живая генерация и мультимодальный разбор фотографий временно отключены (никаких
              фейковых ответов не подставляется). Для мгновенного преображения сцены используйте
              архитектурные пресеты стилей ниже или ручной 3D-редактор.
            </p>
          </div>
        </div>
      )}

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left: Prompt & Photo input */}
        <div className="space-y-5 lg:col-span-7">
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <label htmlFor="ai-prompt" className="block text-sm font-semibold text-stone-900">
              Опишите интерьер
            </label>
            <textarea
              id="ai-prompt"
              rows={4}
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Например: Сделай комнату современной, с тёмными стенами, LED-подсветкой, большой кроватью и игровым ПК..."
              className="mt-2.5 w-full resize-none rounded-lg border border-stone-200 bg-[#FAF9F7] px-3.5 py-3 text-sm leading-relaxed text-stone-900 outline-none transition-colors placeholder:text-stone-400 focus:border-stone-900 focus:bg-white"
            />

            {/* Example prompt chips */}
            <div className="mt-3 space-y-1.5">
              <p className="text-[11px] font-medium text-stone-500">Примеры запросов:</p>
              <div className="flex flex-wrap gap-1.5">
                {EXAMPLE_PROMPTS.map((ex) => (
                  <button
                    key={ex}
                    type="button"
                    onClick={() => setPrompt(ex)}
                    className="rounded-md border border-stone-200 bg-white px-2.5 py-1 text-left text-[11px] text-stone-700 transition-colors hover:border-stone-400 hover:bg-stone-50"
                  >
                    {ex.slice(0, 56)}…
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Room Photo Upload */}
            <div className="mt-5 border-t border-stone-100 pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-stone-900">
                    Фотография комнаты (необязательно)
                  </p>
                  <p className="text-[11px] text-stone-500">
                    Отправляется в мультимодальный запрос Gemini, если серверный ключ активен.
                  </p>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleImageChange}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50"
                >
                  <ImagePlus className="h-3.5 w-3.5" />
                  Загрузить фото
                </button>
              </div>

              {imageDataUrl && (
                <div className="relative mt-3 inline-block overflow-hidden rounded-lg border border-stone-200">
                  <img
                    src={imageDataUrl}
                    alt="Загруженное фото комнаты"
                    className="h-32 w-48 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setImageDataUrl(null)}
                    className="absolute top-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-stone-900/80 text-white hover:bg-stone-900"
                    title="Убрать фото"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {errorMsg && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-800">
                {errorMsg}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={handleGenerate}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-stone-800 disabled:opacity-50"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Формируем план…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Создать план комнаты
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Instant preset fallback shortcuts */}
          <div className="rounded-xl border border-stone-200 bg-[#FAF9F6] p-5">
            <p className="text-sm font-semibold text-stone-900">
              Быстрые готовые концепции
            </p>
            <p className="mt-0.5 text-xs text-stone-600">
              Мгновенно применяют продуманную палитру, отделку и расстановку без API-запроса.
            </p>
            <div className="mt-4 grid gap-2 sm:grid-cols-3">
              {['gaming', 'scandinavian', 'modern', 'japanese', 'loft', 'minimalism'].map((id) => {
                const st = STYLE_PRESETS.find((s) => s.id === id);
                if (!st) return null;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => onApplyPreset(st.id)}
                    className="flex items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-3 py-2 text-left text-xs font-semibold text-stone-900 transition-colors hover:border-stone-900"
                  >
                    <span className="truncate">{st.name}</span>
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-sm border border-stone-300"
                      style={{ backgroundColor: st.wallColor }}
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Structured Plan Result */}
        <div className="lg:col-span-5">
          {plan ? (
            <div className="flex flex-col rounded-xl border border-stone-900 bg-white p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#8C6E48]">
                    {plan.styleName}
                    {usedImage ? ' · С учётом фото' : ''}
                  </p>
                  <h2 className="mt-0.5 font-display text-xl font-semibold text-stone-900">
                    {plan.title}
                  </h2>
                </div>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-stone-600">{plan.summary}</p>

              {/* Palette & materials */}
              <div className="mt-4 grid grid-cols-2 gap-3 border-y border-stone-100 py-4 text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-6 w-6 rounded border border-stone-300"
                    style={{ backgroundColor: plan.wallColor }}
                  />
                  <div>
                    <p className="font-semibold text-stone-900">Стены</p>
                    <p className="text-stone-500">{plan.wallTexture}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="h-6 w-6 rounded border border-stone-300"
                    style={{ backgroundColor: plan.floorColor }}
                  />
                  <div>
                    <p className="font-semibold text-stone-900">Пол</p>
                    <p className="text-stone-500">{plan.floorType}</p>
                  </div>
                </div>
                <div>
                  <p className="font-semibold text-stone-900">Освещение</p>
                  <p className="text-stone-500">{plan.lightingMode}</p>
                </div>
                <div>
                  <p className="font-semibold text-stone-900">LED-подсветка</p>
                  <p className="text-stone-500">
                    {plan.ledEnabled ? `Включена (${plan.ledColor})` : 'Выключена'}
                  </p>
                </div>
              </div>

              {/* Furniture list */}
              <div className="mt-4 space-y-2">
                <p className="text-xs font-semibold text-stone-900">
                  Мебель в плане ({plan.items.length})
                </p>
                <div className="studio-scroll max-h-60 divide-y divide-stone-100 overflow-y-auto pr-1">
                  {plan.items.map((it, idx) => (
                    <div key={`${it.type}_${idx}`} className="flex items-center justify-between py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-3 w-3 shrink-0 rounded-sm border border-stone-300"
                          style={{ backgroundColor: it.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-medium text-stone-900">
                            {CATALOG_MAP[it.type]?.name || it.type}
                          </p>
                          {it.note && <p className="truncate text-[11px] text-stone-500">{it.note}</p>}
                        </div>
                      </div>
                      <span className="shrink-0 font-mono text-[11px] text-stone-500 tabular-nums">
                        {it.x.toFixed(1)}, {it.z.toFixed(1)} м
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => onApplyPlan(plan)}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-stone-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-stone-800"
              >
                Применить к 3D-сцене
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex h-full min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-stone-300 bg-[#FAF9F7] p-8 text-center">
              <Sparkles className="h-7 w-7 text-stone-400" />
              <p className="mt-3 font-display text-base font-semibold text-stone-900">
                Структурированный план появится здесь
              </p>
              <p className="mt-1.5 max-w-[34ch] text-xs leading-relaxed text-stone-500">
                После генерации вы увидите палитру, материалы, настройки света и список мебели с
                координатами перед применением в 3D-редактор.
              </p>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
