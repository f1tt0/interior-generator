import { editorReducer, type EditorState } from '../editor/history';
import { sceneFor } from '../editor/scene';
import type { Furniture } from '../editor/furniture';
import { ofRole, roles } from './livingRoom';
import type { LivingLayout } from './proposal';

// Стіл та крісло групи вилучаємо разом. Наявні предмети не чіпаємо.
export function exclude(layout: LivingLayout, item: Furniture) {
  const added = layout.changes.flatMap((c) =>
    c.type === 'add' && c.object.kind === 'furniture' ? [c.object] : [],
  );
  if (!added.some((f) => f.id === item.id)) return;
  const role =
    item.catalogId === 'office'
      ? 'work'
      : item.catalogId === 'chair'
        ? 'dining'
        : roles.find((r) => ofRole([item], r).length);
  if (!role) return;
  const removed =
    role === 'work' || role === 'dining'
      ? added.filter(
          (f) =>
            f.catalogId === (role === 'work' ? 'office' : 'chair') ||
            ofRole([f], role).length,
        )
      : [item];
  return { role, removed };
}

export function previewLayout(
  state: EditorState,
  layout: LivingLayout,
  excluded: Furniture[],
) {
  if (layout.revision !== state.revision) return;
  const changes = layout.changes.filter(
    (c) => c.type !== 'add' || !excluded.some((f) => f.id === c.object.id),
  );
  const next = editorReducer(state, {
    type: 'commit',
    changes,
    revision: layout.revision,
  });
  if (next === state && changes.length) return;
  return {
    changes,
    revision: layout.revision,
    scene: sceneFor(next.project),
    rooms: next.project.objects.filter((o) => o.kind === 'room'),
  };
}
