import { useState } from 'react';
import {
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCw,
  FlipHorizontal2,
  Search,
  X,
} from 'lucide-react';
import { categories, catalog, type Product } from '../editor/catalog';
import { FurnitureDrawing } from './FurnitureDrawing';
import s from './Catalog.module.scss';

type Category = Product['category'];
const groups = (Object.keys(categories) as Category[]).map((id) => ({
  id,
  name: categories[id],
  items: catalog
    .filter((p) => p.category === id)
    .sort((a, b) => a.width - b.width),
}));

export function Catalog({
  visible,
  folded,
  toggleFold,
  selected,
  angle,
  turn,
  mirrored,
  mirror,
  pick,
  close,
}: {
  visible: boolean;
  folded: boolean;
  toggleFold: () => void;
  selected?: Product;
  angle: number;
  turn: () => void;
  mirrored: boolean;
  mirror: () => void;
  pick: (p: Product) => void;
  close: () => void;
}) {
  const [expanded, setExpanded] = useState<Category[]>([]);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Category[]>([]);
  const search = query.trim().toLowerCase();
  const results = groups
    .map((g) => ({
      ...g,
      items: g.items.filter((p) =>
        [p.name, g.name, p.width, p.depth]
          .join(' ')
          .toLowerCase()
          .includes(search),
      ),
    }))
    .filter((g) => g.items.length);
  function toggle(id: Category) {
    const update = (list: Category[]) =>
      list.includes(id) ? list.filter((k) => k !== id) : [...list, id];
    if (search) setCollapsed(update);
    else setExpanded(update);
  }
  return (
    <section
      hidden={!visible}
      className={s.menu}
      data-folded={folded}
      aria-label="Каталог меблів"
    >
      <header>
        <button
          aria-expanded={!folded}
          aria-label={folded ? 'Розгорнути каталог' : 'Згорнути каталог'}
          title={folded ? 'Розгорнути каталог' : 'Згорнути каталог'}
          onClick={toggleFold}
        >
          {folded ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
        <strong>Меблі</strong>
        {selected?.sectionDepth && (
          <button
            aria-pressed={mirrored}
            onClick={mirror}
            aria-label="Віддзеркалити"
            title="Змінити бік секції"
          >
            <FlipHorizontal2 size={15} />
          </button>
        )}
        {selected && (
          <button
            onClick={turn}
            title="Повернути на 90° (R)"
            aria-label="Повернути"
          >
            <RotateCw size={15} />
            {angle}°
          </button>
        )}
        <button onClick={close} aria-label="Закрити каталог">
          <X size={16} />
        </button>
      </header>
      <label>
        <Search size={15} />
        <input
          type="search"
          aria-label="Пошук меблів"
          placeholder="Назва або розмір"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setCollapsed([]);
          }}
        />
      </label>
      <nav aria-label="Категорії меблів">
        {!results.length && <p>Нічого не знайдено</p>}
        {results.map(({ id, name, items }) => {
          const open = search ? !collapsed.includes(id) : expanded.includes(id);
          return (
            <div key={id}>
              <button
                className={s.folder}
                aria-expanded={open}
                aria-label={name}
                onClick={() => toggle(id)}
              >
                <ChevronRight size={15} />
                {name}
                <small>{items.length}</small>
              </button>
              {open && (
                <ul>
                  {items.map((p) => (
                    <li key={p.id}>
                      <button
                        aria-label={p.name}
                        aria-pressed={selected === p}
                        title={
                          p.name + ' · ' + p.width + ' × ' + p.depth + ' см'
                        }
                        onClick={() => pick(p)}
                      >
                        <svg
                          viewBox={[
                            -p.width / 2 - 4,
                            -p.depth / 2 - 4,
                            p.width + 8,
                            p.depth + 8,
                          ].join(' ')}
                          stroke="#344152"
                          strokeWidth={
                            Math.max(p.width / 32, p.depth / 23) * 1.1
                          }
                          aria-hidden="true"
                        >
                          <FurnitureDrawing entry={p} />
                        </svg>
                        <span>
                          {p.name}
                          <small>
                            {p.width} × {p.depth} см
                          </small>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </nav>
    </section>
  );
}
