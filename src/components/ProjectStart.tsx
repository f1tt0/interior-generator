import { ArrowUpRight } from 'lucide-react';
import { presets } from '../editor/workspace';
import { apartmentPlan } from '../editor/apartment';
import { at, swing } from '../editor/openings';
import s from '../App.module.scss';
const choices = {
  empty: presets.empty,
  apartment: presets.apartment,
  load: {
    name: 'Завантажити проєкт',
    description: 'Відкрийте збережений файл JSON',
  },
};
type Kind = keyof typeof choices;
function Sketch({ kind }: { kind: Kind }) {
  return (
    <svg
      className={s.sketch}
      viewBox="0 0 240 144"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      {kind === 'load' ? (
        <g strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
          <path d="M78 117V20H140L162 42V117Z" fill="var(--panel)" />
          <path d="M140 20V42H162M94 45H121M94 56H110" />
          <path
            d="M120 68V103M104 87L120 103L136 87"
            stroke="var(--highlight)"
            strokeWidth="4"
          />
          <path d="M61 104V129H179V104" strokeWidth="3" />
        </g>
      ) : kind === 'apartment' ? (
        <g transform="translate(36 14) scale(.2)" strokeLinecap="square">
          <rect width="844" height="584" fill="var(--panel)" />
          {apartmentPlan.walls.map((w) => (
            <line
              key={w.id}
              x1={w.a.x}
              y1={w.a.y}
              x2={w.b.x}
              y2={w.b.y}
              strokeWidth={w.thickness}
            />
          ))}
          {apartmentPlan.openings.map((o) => {
            const w = apartmentPlan.walls.find((w) => w.id === o.wallId)!;
            const a = at(w, o.offset),
              b = at(w, o.offset + o.width);
            const { pivot, closed, open, sweep } = swing(w, o);
            return (
              <g key={o.id} strokeLinecap="butt" strokeWidth={6}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="var(--panel)"
                  strokeWidth={w.thickness + 2}
                />
                {o.type === 'window' && (
                  <line
                    x1={a.x}
                    y1={a.y}
                    x2={b.x}
                    y2={b.y}
                    stroke="var(--highlight)"
                    strokeWidth={9}
                  />
                )}
                {o.type === 'door' && (
                  <path
                    d={`M${closed.x} ${closed.y}A${o.width} ${o.width} 0 0 ${sweep} ${open.x} ${open.y}L${pivot.x} ${pivot.y}`}
                  />
                )}
              </g>
            );
          })}
        </g>
      ) : (
        <>
          <path d="M40 21H200V123H40Z" strokeDasharray="4 5" />
          <path d="M101 72H139M120 53V91" strokeWidth="2" />
          {[
            [40, 21],
            [200, 21],
            [40, 123],
            [200, 123],
          ].map(([x, y]) => (
            <rect
              key={x + '-' + y}
              x={x - 3}
              y={y - 3}
              width="6"
              height="6"
              fill="var(--panel)"
            />
          ))}
        </>
      )}
    </svg>
  );
}
export default function ProjectStart({
  onStart,
  onLoad,
}: {
  onStart: (kind: Exclude<Kind, 'load'>) => void;
  onLoad: () => void;
}) {
  return (
    <section className={s.start}>
      <h1>Новий проєкт</h1>
      <div className={s.cards}>
        {(Object.keys(choices) as Kind[]).map((kind) => (
          <button
            key={kind}
            className={s.card}
            onClick={() => (kind === 'load' ? onLoad() : onStart(kind))}
          >
            <Sketch kind={kind} />
            <span className={s.name}>
              {choices[kind].name}
              <ArrowUpRight size={19} />
            </span>
            <span className={s.description}>{choices[kind].description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
