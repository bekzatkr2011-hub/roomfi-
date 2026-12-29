import { ArrowRight } from 'lucide-react';
import { STYLE_PRESETS } from '../data/styles';
import type { StylePreset } from '../types/room';

interface StylesViewProps {
  onOpenNewWithStyle: (styleId: string) => void;
  onApplyToCurrent: (styleId: string) => void;
}

function StyleBanner({ style }: { style: StylePreset }) {
  if (style.image) {
    return (
      <div className="aspect-[16/10] w-full overflow-hidden bg-stone-100">
        <img
          src={style.image}
          alt={style.name}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>
    );
  }
  return (
    <div
      className="relative flex aspect-[16/10] w-full flex-col justify-between p-6"
      style={{ backgroundColor: style.palette[0] }}
    >
      <div className="flex gap-1.5">
        {style.palette.map((c) => (
          <span key={c} className="h-6 w-6 rounded border border-black/10" style={{ backgroundColor: c }} />
        ))}
      </div>
      <div>
        <p className="font-display text-2xl font-semibold text-stone-900">{style.name}</p>
        <p className="text-xs text-stone-600">{style.subtitle}</p>
      </div>
    </div>
  );
}

export function StylesView({ onOpenNewWithStyle, onApplyToCurrent }: StylesViewProps) {
  return (
    <main className="mx-auto max-w-[1360px] px-6 py-10 md:px-10 md:py-14">
      <div className="border-b border-stone-200 pb-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-stone-900">
          Стили интерьера
        </h1>
        <p className="mt-1.5 max-w-[60ch] text-sm text-stone-600">
          Выберите готовое направление: каждый стиль меняет цвет и фактуру стен, напольное
          покрытие, освещение, LED-подсветку и набор мебели в 3D-сцене.
        </p>
      </div>

      <div className="mt-10 grid gap-8 md:grid-cols-2 lg:grid-cols-3">
        {STYLE_PRESETS.map((style) => (
          <article
            key={style.id}
            className="group flex flex-col overflow-hidden rounded-xl border border-stone-200 bg-white transition-shadow hover:shadow-md"
          >
            <StyleBanner style={style} />
            <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-stone-900">
                      {style.name}
                    </h2>
                    <p className="text-xs text-stone-500">{style.subtitle}</p>
                  </div>
                  <div className="flex gap-1 pt-1">
                    {style.palette.map((c) => (
                      <span
                        key={c}
                        className="h-4 w-4 rounded-sm border border-stone-200"
                        style={{ backgroundColor: c }}
                        title={c}
                      />
                    ))}
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-stone-600">{style.description}</p>
                <p className="mt-3 text-xs text-stone-500">
                  {style.materialsSummary} · {style.items.length} предмет(ов)
                </p>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-4">
                <button
                  type="button"
                  onClick={() => onApplyToCurrent(style.id)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-stone-900 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-stone-800 whitespace-nowrap"
                >
                  Применить сейчас
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenNewWithStyle(style.id)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-semibold text-stone-800 transition-colors hover:border-stone-900 whitespace-nowrap"
                >
                  Новый проект
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </main>
  );
}
