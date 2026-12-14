import type { Change, PlanObject, Project } from './model';
import { validPlan } from './validate';

const HISTORY_LIMIT = 30;

export type EditorState = Readonly<{
  project: Project;
  revision: number;
  past: readonly Project[];
  future: readonly Project[];
}>;

export type EditorCommand =
  | { type: 'resize'; site: NonNullable<Project['site']> }
  | { type: 'undo' | 'redo' }
  | { type: 'commit'; changes: readonly Change[]; revision?: number };

export function createEditor(project: Project): EditorState {
  if (!validPlan(project)) throw new Error('Некоректні дані плану');
  return {
    project: structuredClone(project),
    revision: 0,
    past: [],
    future: [],
  };
}

// Блокування стіни захищає також її вузли. Отвір і кімната залежать від стін.
function protectedIds(objects: readonly PlanObject[]) {
  const index = new Map(objects.map((o) => [o.id, o]));
  const ids = new Set<string>();
  function protect(id: string) {
    if (ids.has(id)) return;
    ids.add(id);
    const obj = index.get(id);
    if (obj?.kind === 'wall') {
      protect(obj.startId);
      protect(obj.endId);
    }
    if (obj?.kind === 'opening') protect(obj.wallId);
    if (obj?.kind === 'room') obj.wallIds.forEach(protect);
  }
  for (const item of objects) if (item.locked) protect(item.id);
  return ids;
}

function apply(project: Project, changes: readonly Change[]): Project | null {
  const items = new Map(project.objects.map((item) => [item.id, item]));
  const blocked = protectedIds(project.objects);
  const touched = new Set<string>();
  for (const change of changes) {
    const id = 'object' in change ? change.object.id : change.id;
    if (touched.has(id)) return null;
    touched.add(id);
    const old = items.get(id);
    if (change.type === 'add') {
      if (old) return null;
      items.set(id, structuredClone(change.object));
      continue;
    }
    if (!old) return null;
    if (change.type === 'lock') {
      if (old.locked !== change.locked)
        items.set(id, { ...old, locked: change.locked });
      continue;
    }
    if (blocked.has(id)) return null;
    if (change.type === 'remove') items.delete(id);
    else {
      if (
        old.kind !== change.object.kind ||
        change.object.locked !== old.locked
      )
        return null;
      items.set(id, structuredClone(change.object));
    }
  }
  const objects = [...items.values()];
  if (
    objects.length === project.objects.length &&
    objects.every((item, i) => item === project.objects[i])
  )
    return null;
  const next = { ...project, objects };
  return validPlan(next) ? next : null;
}

// Один commit — одна завершена дія. Камера, тема та чернетка перетягування залишаються в UI.
export function editorReducer(
  state: EditorState,
  action: EditorCommand,
): EditorState {
  const { project, past, future } = state;
  const revision = state.revision + 1;
  if (action.type === 'commit' || action.type === 'resize') {
    if (
      action.type === 'resize' &&
      (!project.site ||
        !Object.values(action.site).every(
          (v) => Number.isSafeInteger(v) && v > 0,
        ))
    )
      return state;
    if (
      action.type === 'commit' &&
      action.revision !== undefined &&
      action.revision !== state.revision
    )
      return state;
    const next =
      action.type === 'resize'
        ? { ...project, site: { ...action.site } }
        : apply(project, action.changes);
    return next
      ? {
          project: next,
          revision,
          past: [...past.slice(1 - HISTORY_LIMIT), project],
          future: [],
        }
      : state;
  }
  if (action.type === 'undo') {
    const previous = past.at(-1);
    return previous
      ? {
          project: previous,
          revision,
          past: past.slice(0, -1),
          future: [...future, project],
        }
      : state;
  }
  const next = future.at(-1);
  return next
    ? {
        project: next,
        revision,
        past: [...past, project],
        future: future.slice(0, -1),
      }
    : state;
}
