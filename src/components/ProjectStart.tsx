import { ArrowUpRight } from 'lucide-react';
import { presets, type Kind } from '../editor/workspace';
import s from '../App.module.scss';
function Sketch({ kind }: { kind: Kind }) {
  return (
    <svg
      className={s.sketch}
      viewBox="0 0 240 144"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
    >
      {kind === 'house' ? (
        <>
          <path d="M38 15H202V129H38Z" strokeDasharray="5 4" />
          <path
            d="M69 40H159V61H178V103H69Z"
            strokeWidth="3"
            fill="var(--panel)"
          />
          <path d="M69 40L91 62H137L159 40M69 103L91 81V62M91 81H137L159 103M137 62V81M149 51V71H178M149 92V71" />
          <circle cx="53" cy="29" r="10" />
          <circle cx="181" cy="36" r="12" />
          <circle cx="191" cy="47" r="7" />
          <path d="M100 105V129M122 105V129M100 112H122M100 120H122" />
        </>
      ) : kind === 'apartment' ? (
        <>
          <path
            d="M102 129H40V15H200V129H137"
            fill="var(--panel)"
            strokeWidth="5"
          />
          <path
            d="M114 15V51M114 75V85H40M114 85H137M160 85H200M158 15V52H200"
            strokeWidth="3"
          />
          <path d="M102 129V94A35 35 0 0 1 137 129M114 51H90A24 24 0 0 0 114 75M137 85V62A23 23 0 0 1 160 85" />
          <path
            d="M57 15H90M126 15H146M200 61V76"
            stroke="var(--panel)"
            strokeWidth="4"
          />
          <path d="M57 15H90M126 15H146M200 61V76" />
        </>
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
}: {
  onStart: (kind: Kind) => void;
}) {
  return (
    <section className={s.start}>
      <h1>Новий проєкт</h1>
      <div className={s.cards}>
        {(Object.keys(presets) as Kind[]).map((kind) => (
          <button key={kind} className={s.card} onClick={() => onStart(kind)}>
            <Sketch kind={kind} />
            <span className={s.name}>
              {presets[kind].name}
              <ArrowUpRight size={19} />
            </span>
            <span className={s.description}>{presets[kind].description}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
