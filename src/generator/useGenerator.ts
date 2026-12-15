import { useMemo, useState } from 'react';
import type { EditorState } from '../editor/history';
import type { Point } from '../editor/model';
import { previewLayout, exclude } from './preview';
import type { Furniture } from '../editor/furniture';
import { generateLivingRoom, ofRole, type LivingRequest } from './livingRoom';

type Target = { roomId: string; selection?: readonly Point[] };
type Options = Pick<
  LivingRequest,
  'mode' | 'counts' | 'sofaModel' | 'palette' | 'passage'
>;

export function useGenerator(state: EditorState, clearance: number) {
  const [target, setTarget] = useState<Target>({ roomId: '' });
  const [options, setOptions] = useState<Options>({});
  const [original, setOriginal] = useState<Options>({});
  const [result, setResult] = useState<ReturnType<typeof generateLivingRoom>>();
  const [index, setIndex] = useState(0);
  const [seed, setSeed] = useState(1);
  const [excluded, setExcluded] = useState<Furniture[]>([]);
  const [drawing, setDrawing] = useState(false);
  function reset() {
    setResult(undefined);
    setIndex(0);
    setExcluded([]);
    setDrawing(false);
  }
  function select(next: Target) {
    reset();
    setTarget(next);
  }
  function start(next: Target) {
    select(next);
    setOptions({ passage: clearance });
    setSeed(1);
  }
  function run(another = false) {
    const nextSeed = another ? seed + 1 : seed;
    const response = generateLivingRoom({
      ...target,
      ...options,
      project: state.project,
      revision: state.revision,
      seed: nextSeed,
    });
    reset();
    setOriginal(options);
    setResult(response);
    setSeed(nextSeed);
  }
  const layout = result?.layouts[index];
  const preview = useMemo(
    () => layout && previewLayout(state, layout, excluded),
    [state, layout, excluded],
  );
  function drop(f: Furniture) {
    if (!layout) return;
    const info = exclude(layout, f);
    if (!info) return;
    const next = [...excluded, ...info.removed];
    setExcluded(next);
    const remaining = layout.items.filter(
      (item) => !next.some((f) => f.id === item.id),
    );
    setOptions({
      ...options,
      sofaModel: info.role === 'sofa' ? undefined : options.sofaModel,
      counts: {
        ...options.counts,
        [info.role]: ofRole(remaining, info.role).length,
      },
    });
  }
  function restore() {
    setExcluded([]);
    setOptions(original);
  }
  return {
    restore,
    target,
    select,
    start,
    options,
    setOptions,
    run,
    reset,
    layout,
    preview,
    result,
    index,
    setIndex,
    drop,
    excluded,
    drawing,
    setDrawing,
  };
}
export type Generator = ReturnType<typeof useGenerator>;
