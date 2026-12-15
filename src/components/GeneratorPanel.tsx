import { useState } from 'react';
import {
  programs,
  roomPrograms,
  defaults,
  extras,
  type Program,
} from '../generator/interior';
import {
  Plus,
  ArrowLeft,
  Check,
  RefreshCw,
  Scan,
  Trash2,
  X,
} from 'lucide-react';
import { catalog, product, categories } from '../editor/catalog';
import { usages } from '../editor/rooms';
import { area, type Room } from '../editor/zones';
import {
  labels,
  limits,
  roles,
  type LivingRequest,
} from '../generator/livingRoom';
import type { Palette } from '../generator/proposal';
import type { Generator } from '../generator/useGenerator';
import { formatNumber } from '../utils/numbers';
import { FurnitureDrawing } from './FurnitureDrawing';
import s from './GeneratorPanel.module.scss';

const maxQuantity = 99;

export function GeneratorPanel({
  g,
  rooms,
  close,
  apply,
  error,
  clearError,
}: {
  g: Generator;
  rooms: Room[];
  close: () => void;
  apply: () => void;
  error: string;
  clearError: () => void;
}) {
  const { options, setOptions, target, result, layout, preview } = g;
  const { palette, counts = {} } = options;
  const program = options.program ?? 'living';
  const [adding, setAdding] = useState(false);
  const additional = options.additional ?? [];
  const quantities = new Map<string, number>();
  for (const id of additional)
    quantities.set(id, (quantities.get(id) ?? 0) + 1);
  const [emptyQuantity, setEmptyQuantity] = useState<string>();
  function setQuantity(id: string, count: number) {
    const next = new Map(quantities).set(id, count);
    setOptions({
      ...options,
      additional: Array.from(next).flatMap(([model, amount]) =>
        Array<string>(amount).fill(model),
      ),
    });
  }
  const models = options.models ?? defaults(program);
  const colors = (value?: Palette) =>
    setOptions({ ...options, palette: value });
  const title = (room: Room, i: number) =>
    room.name || usages[room.usage][0] + ' ' + (i + 1);
  const selection = target.selection;
  return (
    <section
      className={s.panel}
      aria-label="Генератор інтер’єру"
      onChange={clearError}
    >
      <header>
        <button
          onClick={layout ? g.reset : close}
          aria-label={layout ? 'До параметрів' : 'До інструментів'}
        >
          <ArrowLeft size={17} />
        </button>
        <strong>{layout ? 'Варіанти' : programs[program]}</strong>
        <button onClick={close} aria-label="Закрити генератор">
          <X size={16} />
        </button>
      </header>
      {!layout ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            clearError();
            g.run();
          }}
        >
          <label>
            Кімната
            <select
              value={target.roomId}
              onChange={(e) => g.select({ roomId: e.target.value })}
            >
              <option value="" disabled>
                Виберіть на плані
              </option>
              {rooms.map((room, i) => (
                <option key={room.id} value={room.id}>
                  {title(room, i)}
                </option>
              ))}
            </select>
          </label>
          {program in roomPrograms && (
            <label>
              Призначення
              <select
                value={program}
                onChange={(e) =>
                  setOptions({
                    ...options,
                    program: e.target.value as Program,
                    models: undefined,
                    additional: undefined,
                  })
                }
              >
                {(Object.keys(roomPrograms) as Program[]).map((k) => (
                  <option key={k} value={k}>
                    {programs[k]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {selection ? (
            <button
              className={s.outline}
              type="button"
              onClick={() => g.select({ roomId: target.roomId })}
            >
              {formatNumber(area(selection) / 10000)} м² · Скинути межі{' '}
              <X size={14} />
            </button>
          ) : (
            <button
              type="button"
              className={s.outline}
              aria-pressed={g.drawing}
              onClick={() => {
                clearError();
                g.setDrawing(!g.drawing);
              }}
            >
              <Scan size={16} />
              Виділити ділянку
            </button>
          )}
          {g.drawing && <small>Потягніть від кута до кута вздовж стіни.</small>}
          {!rooms.length && <small>Спочатку замкніть кімнату стінами.</small>}
          <label>
            Наявні меблі
            <select
              value={options.mode ?? 'complete'}
              onChange={(e) =>
                setOptions({
                  ...options,
                  mode: e.target.value as LivingRequest['mode'],
                })
              }
            >
              <option value="complete">Доповнити</option>
              <option value="regenerate">Перегенерувати</option>
            </select>
          </label>
          {options.mode === 'regenerate' && (
            <small>Незаблоковані меблі в межах вибору буде замінено.</small>
          )}
          {program === 'living' ? (
            <>
              <label>
                Диван
                <select
                  value={counts.sofa === 0 ? 'none' : (options.sofaModel ?? '')}
                  onChange={(e) => {
                    const value = e.target.value;
                    setOptions({
                      ...options,
                      sofaModel:
                        value && value !== 'none'
                          ? (value as LivingRequest['sofaModel'])
                          : undefined,
                      counts: {
                        ...counts,
                        sofa: value === 'none' ? 0 : undefined,
                      },
                    });
                  }}
                >
                  <option value="">Авто</option>
                  {catalog
                    .filter((p) => p.icon === 'sofa' || p.icon === 'sectional')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} · {p.width} см
                      </option>
                    ))}
                  <option value="none">Без дивана</option>
                </select>
              </label>
              <details>
                <summary>Склад меблів</summary>
                {roles
                  .filter((r) => r !== 'sofa')
                  .map((r) => (
                    <label key={r} className={s.row}>
                      {labels[r]}
                      <select
                        aria-label={labels[r]}
                        value={counts[r] ?? ''}
                        onChange={(e) =>
                          setOptions({
                            ...options,
                            counts: {
                              ...counts,
                              [r]:
                                e.target.value === ''
                                  ? undefined
                                  : Number(e.target.value),
                            },
                          })
                        }
                      >
                        <option value="">
                          {r === 'work' ? 'Не додавати' : 'Авто'}
                        </option>
                        {Array.from({ length: limits[r] + 1 }, (_, i) => (
                          <option key={i}>{i}</option>
                        ))}
                      </select>
                    </label>
                  ))}
              </details>
            </>
          ) : (
            <details open>
              <summary>Склад меблів</summary>
              {[...defaults(program), ...(extras[program] ?? [])].map((id) => {
                const alt =
                  id === 'bed-2'
                    ? 'bed-1'
                    : id === 'shower'
                      ? 'bath'
                      : undefined;
                const current = alt && models.includes(alt) ? alt : id;
                return (
                  <label key={id} className={s.row}>
                    <input
                      type="checkbox"
                      checked={models.includes(current)}
                      onChange={() =>
                        setOptions({
                          ...options,
                          models: models.includes(current)
                            ? models.filter((m) => m !== current)
                            : [...models, id],
                        })
                      }
                    />
                    {alt ? (
                      <select
                        aria-label="Модель"
                        value={current}
                        disabled={!models.includes(current)}
                        onChange={(e) =>
                          setOptions({
                            ...options,
                            models: models.map((m) =>
                              m === current ? e.target.value : m,
                            ),
                          })
                        }
                      >
                        {[id, alt].map((k) => (
                          <option value={k} key={k}>
                            {catalog.find((p) => p.id === k)?.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      catalog.find((p) => p.id === id)?.name
                    )}
                  </label>
                );
              })}
            </details>
          )}
          <button
            type="button"
            className={s.outline}
            aria-expanded={adding}
            onClick={() => setAdding(!adding)}
          >
            <Plus size={16} />
            Додати меблі
          </button>
          {adding && (
            <select
              aria-label="Додати з каталогу"
              value=""
              onChange={(e) => {
                const id = e.target.value;
                if (id) setQuantity(id, (quantities.get(id) ?? 0) + 1);
              }}
            >
              <option value="" disabled>
                Виберіть предмет
              </option>
              {Object.entries(categories).map(([key, name]) => (
                <optgroup key={key} label={name}>
                  {catalog
                    .filter((p) => p.category === key)
                    .map((p) => (
                      <option
                        key={p.id}
                        value={p.id}
                        disabled={quantities.get(p.id) === maxQuantity}
                      >
                        {p.name} · {p.width} × {p.depth} см
                      </option>
                    ))}
                </optgroup>
              ))}
            </select>
          )}
          {!!additional.length && (
            <ul aria-label="Додаткові меблі">
              {Array.from(quantities).map(([id, count]) => {
                const p = product({ catalogId: id })!;
                return (
                  <li key={id}>
                    <svg
                      viewBox={[
                        -p.width / 2 - 5,
                        -p.depth / 2 - 5,
                        p.width + 10,
                        p.depth + 10,
                      ].join(' ')}
                      stroke="#283445"
                      strokeWidth={3}
                      aria-hidden="true"
                    >
                      <FurnitureDrawing entry={p} />
                    </svg>
                    <span>{p.name}</span>
                    <input
                      className={s.quantity}
                      aria-label={'Кількість — ' + p.name}
                      type="number"
                      min={1}
                      max={maxQuantity}
                      required
                      value={emptyQuantity === id ? '' : count}
                      onBlur={() => setEmptyQuantity(undefined)}
                      onChange={(e) => {
                        const value = e.target.valueAsNumber;
                        if (Number.isNaN(value)) return setEmptyQuantity(id);
                        setEmptyQuantity(undefined);
                        setQuantity(
                          id,
                          Math.max(1, Math.min(maxQuantity, Math.trunc(value))),
                        );
                      }}
                    />
                    <button
                      type="button"
                      aria-label={'Прибрати ' + p.name}
                      onClick={() => setQuantity(id, 0)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <label>
            Палітра
            <select
              value={palette?.mode ?? ''}
              onChange={(e) => {
                const mode = e.target.value;
                colors(
                  mode === 'custom'
                    ? {
                        mode,
                        floor: '#e5d6c1',
                        main: '#90b1d1',
                        accent: '#dfa47c',
                      }
                    : mode === 'mono' || mode === 'triad'
                      ? {
                          mode,
                          hue: palette && 'hue' in palette ? palette.hue : 210,
                        }
                      : undefined,
                );
              }}
            >
              <option value="">Без кольорів</option>
              <option value="mono">Монохромна</option>
              <option value="triad">Тріада</option>
              <option value="custom">Власна</option>
            </select>
          </label>
          {palette &&
            (palette.mode === 'custom' ? (
              <div className={s.colors}>
                {(['floor', 'main', 'accent'] as const).map((k) => (
                  <label key={k}>
                    {{ floor: 'Підлога', main: 'Меблі', accent: 'Акцент' }[k]}
                    <input
                      type="color"
                      value={palette[k]}
                      disabled={k === 'floor' && !!selection}
                      onChange={(e) =>
                        colors({ ...palette, [k]: e.target.value })
                      }
                    />
                  </label>
                ))}
              </div>
            ) : (
              <label>
                Основний тон
                <input
                  type="range"
                  min={0}
                  max={359}
                  value={palette.hue}
                  onChange={(e) =>
                    colors({ ...palette, hue: Number(e.target.value) })
                  }
                />
              </label>
            ))}
          <label className={s.row}>
            Прохід, см
            <input
              type="number"
              min={1}
              required
              value={options.passage || ''}
              onChange={(e) =>
                setOptions({ ...options, passage: Number(e.target.value) })
              }
            />
          </label>
          {(error || result?.error) && (
            <p role="alert">{error || result?.error}</p>
          )}
          <button disabled={!target.roomId || g.drawing} className={s.primary}>
            Згенерувати
          </button>
        </form>
      ) : (
        <>
          <div className={s.variants}>
            {result?.layouts.map((_, i) => (
              <button
                key={i}
                disabled={!!g.excluded.length && i !== g.index}
                aria-label={'Варіант ' + (i + 1)}
                aria-pressed={i === g.index}
                onClick={() => g.setIndex(i)}
              >
                {i + 1}
              </button>
            ))}
          </div>
          {g.excluded.length > 0 && (
            <button className={s.outline} onClick={g.restore}>
              Відновити склад
            </button>
          )}
          <div className={s.contents} key={g.index}>
            {result?.warnings.map((w) => (
              <small key={w}>{w}</small>
            ))}
            {layout.changes.some((c) => c.type === 'remove') && (
              <small>
                Буде вилучено предметів:{' '}
                {layout.changes.filter((c) => c.type === 'remove').length}
              </small>
            )}
            <ul>
              {layout.items
                .filter((f) => !g.excluded.some((x) => x.id === f.id))
                .map((f) => {
                  const p = product(f);
                  const added = layout.changes.some(
                    (c) => c.type === 'add' && c.object.id === f.id,
                  );
                  return (
                    <li key={f.id}>
                      {p && (
                        <svg
                          viewBox={[
                            -f.width / 2 - 5,
                            -f.depth / 2 - 5,
                            f.width + 10,
                            f.depth + 10,
                          ].join(' ')}
                          stroke="#283445"
                          strokeWidth={Math.max(f.width, f.depth) / 24}
                          aria-hidden="true"
                        >
                          <g transform={f.mirrored ? 'scale(-1 1)' : undefined}>
                            <FurnitureDrawing
                              entry={{ ...p, width: f.width, depth: f.depth }}
                              color={f.color}
                            />
                          </g>
                        </svg>
                      )}
                      <span>
                        {p?.name ?? f.catalogId}
                        <small>
                          {added
                            ? f.width + ' × ' + f.depth + ' см'
                            : f.locked
                              ? 'Закріплено'
                              : 'Наявні'}
                        </small>
                      </span>
                      {added && (
                        <button
                          aria-label={'Вилучити ' + p?.name}
                          onClick={() => g.drop(f)}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </li>
                  );
                })}
            </ul>
            {layout.skipped.length > 0 && (
              <small>Не додано: {layout.skipped.join(', ')}.</small>
            )}
            {preview && !preview.changes.length && (
              <small>Усі вибрані предмети вже є на плані.</small>
            )}
            {(!preview || error) && (
              <p role="alert">{error || 'План змінився. Повторіть пошук.'}</p>
            )}
          </div>
          <button className={s.outline} onClick={() => g.run(true)}>
            <RefreshCw size={15} />
            Інші варіанти
          </button>
          <button
            className={s.primary}
            disabled={!preview?.changes.length}
            onClick={apply}
          >
            <Check size={17} />
            Застосувати
          </button>
        </>
      )}
    </section>
  );
}
