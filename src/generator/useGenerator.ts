import {
  defaults,
  generateInterior,
  roomPrograms,
  type Settings,
  type Program,
} from './interior';
import { useMemo, useState } from 'react';
import type { EditorState } from '../editor/history';
import type { Point } from '../editor/model';
import { previewLayout, exclude } from './preview';
import type { Furniture } from '../editor/furniture';
import { type Result, ofRole, type LivingRequest } from './livingRoom';

type Target = { roomId: string; selection?: readonly Point[] };
type Options = Settings &
  Pick<LivingRequest, 'mode' | 'counts' | 'sofaModel' | 'palette' | 'passage'>;

export function useGenerator(state: EditorState, clearance: number) {
  const [target, setTarget] = useState<Target>({ roomId: '' });
  const [options, setOptions] = useState<Options>({});
  const [original, setOriginal] = useState<Options>({});
  const [result, setResult] = useState<Result>();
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
  function select(next: Target, initial = false) {
    reset();
    setTarget(next);
    const room = state.project.objects.find((o) => o.id === next.roomId);
    const zone = state.project.objects.find(
      (o) => o.kind === 'zone' && o.boundary === next.selection,
    );
    const program: Program =
      zone?.kind === 'zone'
        ? zone.usage
        : room?.kind === 'room' && room.usage !== 'other'
          ? room.usage
          : 'living';
    if (
      initial ||
      target.roomId !== next.roomId ||
      zone ||
      (options.program && !(options.program in roomPrograms))
    )
      setOptions((old) => ({
        passage: initial ? clearance : old.passage,
        program,
      }));
  }
  function start(next: Target) {
    select(next, true);
    setSeed(1);
  }
  function run(another = false) {
    const nextSeed = another ? seed + 1 : seed;
    const response = generateInterior({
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
    const group = layout.groups.find((g) => g.ids.includes(f.id));
    if (group?.extra) {
      const additional = [...(options.additional ?? [])];
      const index = additional.indexOf(group.extra);
      if (index >= 0) additional.splice(index, 1);
      setOptions({ ...options, additional });
      setExcluded([
        ...excluded,
        ...layout.items.filter((x) => group.ids.includes(x.id)),
      ]);
      return;
    }
    if (options.program && options.program !== 'living') {
      if (!group) return;
      const removed = layout.items.filter((x) => group.ids.includes(x.id));
      setExcluded([...excluded, ...removed]);
      setOptions({
        ...options,
        models: (options.models ?? defaults(options.program)).filter(
          (id) => !removed.some((x) => x.catalogId === id),
        ),
      });
      return;
    }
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
