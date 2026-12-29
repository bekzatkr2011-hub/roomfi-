import { ArrowRight } from 'lucide-react';
import { HERO_INTERIOR_IMAGE, STYLE_PRESETS } from '../data/styles';
import type { StylePreset } from '../types/room';

interface HomeViewProps {
  onCreateRoom: () => void;
  onOpenStyle: (styleId: string) => void;
  onNavigate: (page: 'projects' | 'styles' | 'ai') => void;
}

function StyleVisual({ style }: { style: StylePreset }) {
  if (style.image) {
    return (
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-stone-100">
        <img
          src={style.image}
          alt={`${style.name} — ${style.subtitle}`}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div
      className="relative flex aspect-[4/3] w-full flex-col justify-between overflow-hidden p-5"
      style={{ backgroundColor: style.palette[0] }}
    >
      {/* Subtle architectural linework SVG preview */}
      <svg
        viewBox="0 0 240 160"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16]"
        fill="none"
        stroke={style.palette[3] || '#1C1917'}
        strokeWidth="1.2"
      >
        <rect x="28" y="24" width="184" height="112" />
        <line x1="28" y1="88" x2="212" y2="88" strokeDasharray="4 4" />
        <rect x="52" y="42" width="66" height="36" />
        <rect x="142" y="48" width="44" height="62" />
        <circle cx="88" cy="112" r="14" />
      </svg>

      <div className="relative z-10 flex items-center gap-1.5">
        {style.palette.map((hex) => (
          <span
            key={hex}
            className="h-5 w-5 rounded-sm border border-black/10"
            style={{ backgroundColor: hex }}
          />
        ))}
      </div>

      <div className="relative z-10">
        <p className="font-display text-2xl font-semibold tracking-tight text-stone-900">
          {style.name}
        </p>
        <p className="mt-1 text-xs text-stone-600">{style.materialsSummary}</p>
      </div>
    </div>
  );
}

export function HomeView({ onCreateRoom, onOpenStyle, onNavigate }: HomeViewProps) {
  const featuredGallery = STYLE_PRESETS.filter((s) => Boolean(s.image));

  return (
    <main className="w-full bg-white">
      {/* Split Architectural Hero */}
      <section className="mx-auto max-w-[1360px] px-6 pt-10 pb-14 md:px-10 md:pt-14 md:pb-20">
        <div className="grid items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-between lg:col-span-5">
            <div className="space-y-6">
              <p className="text-xs font-medium tracking-wide text-stone-500">
                3D-планировщик интерьеров · Стили · AI Designer
              </p>
              <h1
                className="font-display text-stone-900 font-semibold tracking-tight leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              >
                Пространство, продуманное в 3D до деталей
              </h1>
              <p className="max-w-[46ch] text-base leading-relaxed text-stone-600">
                Меняйте планировку и высоту стен, расставляйте мебель на сетке, подбирайте
                отделку пола и освещение, а также экспериментируйте со стилями и AI-подсказками
                прямо в браузере.
              </p>

              <div className="flex flex-wrap items-center gap-4 pt-2">
                <button
                  type="button"
                  onClick={onCreateRoom}
                  className="inline-flex items-center gap-2 rounded-lg bg-stone-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-stone-800 whitespace-nowrap"
                >
                  Создать комнату
                  <ArrowRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('ai')}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-900 transition-colors hover:border-stone-900 hover:bg-stone-50 whitespace-nowrap"
                >
                  AI Designer
                </button>
              </div>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-6 border-t border-stone-200 pt-6">
              <div>
                <p className="font-display text-2xl font-semibold text-stone-900 tabular-nums">12</p>
                <p className="mt-0.5 text-xs text-stone-500">категорий мебели</p>
              </div>
              <div>
                <p className="font-display text-2xl font-semibold text-stone-900 tabular-nums">9</p>
                <p className="mt-0.5 text-xs text-stone-500">готовых стилей</p>
              </div>
              <div>
                <p className="font-display text-2xl font-semibold text-stone-900 tabular-nums">3D / 2D</p>
                <p className="mt-0.5 text-xs text-stone-500">единая сцена</p>
              </div>
            </div>
          </div>

          <div className="overflow-hidden rounded-xl bg-stone-100 lg:col-span-7">
            <img
              src={HERO_INTERIOR_IMAGE}
              alt="Минималистичная светлая гостиная ROOMIFY"
              referrerPolicy="no-referrer"
              className="h-full min-h-[300px] w-full object-cover lg:min-h-[480px]"
            />
          </div>
        </div>
      </section>

      {/* Quick Entry Strip */}
      <section className="border-y border-stone-200 bg-[#FAF9F6]">
        <div className="mx-auto grid max-w-[1360px] divide-y divide-stone-200 px-6 md:grid-cols-4 md:divide-x md:divide-y-0 md:px-10">
          {[
            {
              title: '01. Создать комнату',
              desc: 'Прямоугольная или L-образная форма, окна, двери и сетка.',
              action: onCreateRoom,
            },
            {
              title: '02. Мои проекты',
              desc: 'Автосохранение в браузере, дублирование и экспорт JSON.',
              action: () => onNavigate('projects'),
            },
            {
              title: '03. Стили интерьера',
              desc: 'Мгновенная смена стен, пола, освещения и расстановки.',
              action: () => onNavigate('styles'),
            },
            {
              title: '04. AI Designer',
              desc: 'Опишите задачу текстом и примените готовый план к 3D-сцене.',
              action: () => onNavigate('ai'),
            },
          ].map((entry) => (
            <button
              key={entry.title}
              type="button"
              onClick={entry.action}
              className="group flex flex-col items-start gap-1.5 py-6 text-left transition-colors hover:bg-white/60 md:px-6 first:md:pl-0 last:md:pr-0"
            >
              <span className="font-display text-sm font-semibold text-stone-900 group-hover:text-[#7D6343]">
                {entry.title}
              </span>
              <span className="text-xs leading-relaxed text-stone-600">{entry.desc}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Ready Interiors Gallery */}
      <section className="mx-auto max-w-[1360px] px-6 py-16 md:px-10 md:py-20">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-display text-2xl font-semibold tracking-tight text-stone-900 md:text-3xl">
              Галерея готовых интерьеров
            </h2>
            <p className="mt-2 max-w-[56ch] text-sm text-stone-600">
              Откройте любой пример в 3D-редакторе, чтобы адаптировать размеры, материалы и мебель под свою комнату.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('styles')}
            className="text-sm font-semibold text-stone-900 underline decoration-stone-300 underline-offset-4 transition-colors hover:decoration-stone-900 whitespace-nowrap"
          >
            Все 9 стилей
          </button>
        </div>

        <div className="mt-10 grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
          {featuredGallery.map((style) => (
            <button
              key={style.id}
              type="button"
              onClick={() => onOpenStyle(style.id)}
              className="group flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white text-left transition-shadow hover:shadow-md"
            >
              <StyleVisual style={style} />
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-semibold text-stone-900">
                      {style.name}
                    </h3>
                    <span className="font-mono text-xs text-stone-500 tabular-nums">
                      {style.recommendedSize.width}×{style.recommendedSize.length} м
                    </span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                    {style.description}
                  </p>
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3 text-xs text-stone-500">
                  <span>{style.materialsSummary}</span>
                  <span className="font-semibold text-stone-900 group-hover:text-[#8C6E48]">
                    Открыть →
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Complete 9-Style Selection */}
      <section className="border-t border-stone-200 bg-[#FAF9F6] py-16 md:py-20">
        <div className="mx-auto max-w-[1360px] px-6 md:px-10">
          <h2 className="font-display text-2xl font-semibold tracking-tight text-stone-900 md:text-3xl">
            Популярные стили интерьера
          </h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {STYLE_PRESETS.map((style) => (
              <button
                key={style.id}
                type="button"
                onClick={() => onOpenStyle(style.id)}
                className="group flex items-center justify-between gap-4 rounded-xl border border-stone-200 bg-white p-4 text-left transition-colors hover:border-stone-900"
              >
                <div className="min-w-0">
                  <p className="font-display text-base font-semibold text-stone-900">
                    {style.name}
                  </p>
                  <p className="mt-0.5 text-xs text-stone-500">
                    {style.subtitle} · {style.items.length} предмет(ов)
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {style.palette.map((hex) => (
                    <span
                      key={hex}
                      className="h-6 w-6 rounded border border-black/10"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-stone-200 bg-white py-8">
        <div className="mx-auto flex max-w-[1360px] flex-col items-start justify-between gap-3 px-6 text-xs text-stone-500 sm:flex-row sm:items-center md:px-10">
          <span className="font-display text-sm font-semibold tracking-tight text-stone-900">
            ROOMIFY
          </span>
          <span>3D-редактор интерьеров · Локальное автосохранение проектов</span>
        </div>
      </footer>
    </main>
  );
}
