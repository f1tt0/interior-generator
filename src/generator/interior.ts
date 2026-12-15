import { createEditor, editorReducer } from '../editor/history';
import { checkAccess, connected, frontWarning } from '../editor/access';
import { catalog, product, isRug } from '../editor/catalog';
import {
  placementError,
  roomAt,
  corners,
  footprint,
  type Furniture,
} from '../editor/furniture';
import type { Change } from '../editor/model';
import { sceneFor } from '../editor/scene';
import { connections, connectionCost } from '../editor/utilities';
import {
  containsZone,
  roomFor,
  simplePolygon,
  type Room,
} from '../editor/zones';
import {
  coverage,
  generateLivingRoom,
  type LivingRequest,
  type Result,
} from './livingRoom';
import {
  alongWalls,
  diningGroups,
  rugPositions,
  wallRuns,
  workspace,
} from './positions';
import { colors, type LivingLayout } from './proposal';

export const roomPrograms = {
  living: 'Вітальня',
  bedroom: 'Спальня',
  kitchen: 'Кухня',
  bathroom: 'Суміщений санвузол',
  wc: 'Туалет',
  hall: 'Передпокій',
};
export const programs = {
  ...roomPrograms,
  sleep: 'Зона сну',
  cooking: 'Готування',
  washing: 'Гігієна',
  storage: 'Зберігання',
  work: 'Робоче місце',
  dining: 'Їдальня',
  rest: 'Відпочинок',
};
export type Program = keyof typeof programs;
const sets: Record<Exclude<Program, 'living'>, string[]> = {
  bedroom: ['bed-2', 'bedside', 'wardrobe'],
  kitchen: ['sink', 'counter', 'hob', 'fridge'],
  bathroom: ['basin', 'shower', 'toilet'],
  wc: ['toilet', 'basin'],
  hall: ['shoes', 'closet', 'pouf'],
  sleep: ['bed-2', 'bedside'],
  cooking: ['sink', 'counter', 'hob'],
  washing: ['basin', 'shower'],
  storage: ['wardrobe', 'chest'],
  work: ['desk'],
  dining: ['dining-4'],
  rest: ['sofa-3', 'lounge'],
};
export const extras: Partial<Record<Program, string[]>> = {
  bedroom: ['desk', 'chest'],
  kitchen: ['dishwasher', 'dining-4'],
  bathroom: ['washer'],
  cooking: ['dishwasher'],
  washing: ['washer'],
  hall: ['chest'],
};
export type Settings = {
  program?: Program;
  models?: string[];
  additional?: string[];
};
export function defaults(program: Program) {
  return program === 'living' ? [] : sets[program];
}

export function generateInterior(req: LivingRequest & Settings): Result {
  if (req.program === undefined || req.program === 'living') {
    const result = generateLivingRoom(req);
    const additional = req.additional;
    if (!additional?.length) return result;
    // Для вітальні добираємо додаткові предмети до кожного готового варіанта.
    const state = createEditor(req.project);
    const layouts = result.layouts.map((layout) => {
      const { project } = editorReducer(state, {
        type: 'commit',
        changes: layout.changes,
      });
      const supplement = search(
        { ...req, project, models: [], mode: 'complete' },
        'living',
        false,
      ).layouts[0];
      if (!supplement)
        return {
          ...layout,
          skipped: [
            ...layout.skipped,
            ...additional.map((id) => product({ catalogId: id })?.name ?? id),
          ],
        };
      return {
        ...layout,
        items: supplement.items,
        changes: [...layout.changes, ...supplement.changes],
        groups: [...layout.groups, ...supplement.groups],
        skipped: [...layout.skipped, ...supplement.skipped],
      };
    });
    layouts.sort((a, b) => a.skipped.length - b.skipped.length);
    return { ...result, layouts };
  }
  const initial = search(req, req.program, false);
  if (initial.layouts[0]?.skipped.length === 0) return initial;
  // Додаткові позиції не мають витісняти повний варіант з основного пошуку.
  const refined = search(req, req.program, true);
  const missed = (result: Result) =>
    result.layouts[0]?.skipped.length ?? Infinity;
  const best = missed(refined) < missed(initial) ? refined : initial;
  if (req.program !== 'bathroom' || !missed(best)) return best;
  // У тісному санвузлі умивальник може зайняти єдине місце для ванни.
  const models = req.models ?? defaults('bathroom');
  const large = models.find((id) => id === 'bath' || id === 'shower');
  if (!large || large === models[0]) return best;
  const reordered = [...models].sort((a, b) => {
    const rank = (id: string) => (id === large ? 0 : id === 'toilet' ? 1 : 2);
    return rank(a) - rank(b);
  });
  const alternative = search({ ...req, models: reordered }, 'bathroom', true);
  return missed(alternative) < missed(best) ? alternative : best;
}
function search(
  req: LivingRequest & Settings,
  program: Program,
  refine: boolean,
): Result {
  const { project, selection, roomId, passage = 80, seed } = req;

  const warnings: string[] = [];
  const fail = (error: string) => ({ layouts: [], warnings, error });
  if (!Number.isSafeInteger(passage) || passage < 1)
    return fail('Перевірте ширину проходу.');
  const scene = sceneFor(project);
  const room = project.objects.find((o) => o.id === roomId);
  if (room?.kind !== 'room') return fail('Виберіть кімнату.');
  const face = scene.faces.find((f) => roomFor(f, [room]));
  if (
    !face ||
    (selection && (!simplePolygon(selection) || !containsZone(face, selection)))
  )
    return fail('Перевірте межі кімнати та виділення.');
  const doors = scene.openings.filter(
    (o) => o.type !== 'window' && face.wallIds.includes(o.wallId),
  );
  if (doors.some((o) => o.width < passage))
    return fail('Отвір вужчий за потрібний прохід.');
  if (!doors.length)
    warnings.push('Без входу перевірено лише доступ перед меблями.');
  const bounds =
    selection ?? face.cells.flatMap((c) => [c, { x: c.x + c.w, y: c.y + c.h }]);
  const runs = wallRuns(scene, face, bounds);
  const lines = project.objects.filter((o) => o.kind === 'utility');
  const zones = project.objects
    .filter((o) => o.kind === 'zone')
    .filter((z) => z.roomId === roomId);
  const inside = (f: Furniture) =>
    roomAt(f, scene.faces) === face &&
    (!selection ||
      Math.abs(
        coverage(selection, f) -
          footprint(f).reduce((n, p) => n + p.width * p.depth, 0),
      ) < 1e-5);
  const local = scene.items.filter(inside);
  const standard = req.models ?? defaults(program);
  const additional = [...(req.additional ?? [])].sort(
    (a, b) => Number(isRug({ catalogId: a })) - Number(isRug({ catalogId: b })),
  );
  const models = [...standard, ...additional];
  if (!models.length) return fail('Виберіть меблі.');
  const whole = program !== 'living' && program in roomPrograms;
  const remove = local.filter(
    (f) =>
      req.mode === 'regenerate' &&
      !f.locked &&
      (whole ||
        product(f)?.zones.includes(program as (typeof zones)[number]['usage'])),
  );
  const fixed = scene.items.filter((f) => !remove.includes(f));
  const kept = local.filter((f) => !remove.includes(f));
  const ids = new Set(project.objects.map((o) => o.id));
  let prefix = (program === 'living' ? 'supplement-' : 'auto-') + roomId + '-';
  while ([...ids].some((id) => id.startsWith(prefix))) prefix += '-';
  type Option = {
    groups: LivingLayout['groups'];
    items: Furniture[];
    score: number;
    skipped: string[];
  };
  let beam: Option[] = [{ groups: [], items: [], score: 0, skipped: [] }];
  let random = seed;
  const palette = req.palette && colors(req.palette);
  for (const [i, model] of models.entries()) {
    const entry = catalog.find((p) => p.id === model);
    if (!entry) return fail('Невідома модель.');
    const extra = i >= standard.length;
    if (!extra && kept.some((f) => f.catalogId === model)) continue;
    const id = (j: number) => prefix + i + '-' + j;
    const anchors = connections(model, lines).map((u) =>
      u.end ? { x: (u.x + u.end.x) / 2, y: (u.y + u.end.y) / 2 } : u,
    );
    const next: Option[] = [];
    for (const option of beam) {
      const previous = [...kept, ...option.items];
      const batches =
        entry.category === 'rugs'
          ? rugPositions(runs, id(0), model, previous, face.label)
          : model === 'dining-4'
            ? diningGroups(bounds, id, passage, false)
            : alongWalls(
                runs,
                id(0),
                [model],
                previous,
                anchors,
                refine && doors.length ? passage : 0,
              ).map((f) => (model === 'desk' ? workspace(f, id(1)) : [f]));
      for (const [index, group] of batches.entries()) {
        const items = [...option.items, ...group];
        const all = [...fixed, ...items];
        if (
          group.some(
            (f) =>
              !inside(f) ||
              placementError(f, { ...scene, items: all }) ||
              zones.some(
                (z) =>
                  !product(f)?.zones.includes(z.usage) &&
                  coverage(z.boundary, f) > 0.001,
              ),
          )
        )
          continue;
        if (frontWarning([...kept, ...items], scene.walls)) continue;
        const first = group[0];
        const near = previous.filter(
          (f) =>
            f.rotation === first.rotation &&
            (model === 'bedside'
              ? f.catalogId.startsWith('bed-')
              : product(f)?.category === entry.category),
        );
        const gap =
          entry.category === 'rugs'
            ? index
            : Math.min(
                300,
                ...near.map(
                  (f) =>
                    Math.hypot(f.x - first.x, f.y - first.y) -
                    (first.width + f.width) / 2,
                ),
              );
        random = (Math.imul(1664525, random) + 1013904223) >>> 0;
        const cost = group.reduce(
          (sum, f) => sum + connectionCost(f, lines),
          0,
        );
        next.push({
          items,
          groups: [
            ...option.groups,
            {
              extra: extra ? model : undefined,
              usage: entry.zones[0],
              ids: group.map((f) => f.id),
              parts: group.map(corners),
            },
          ],
          score:
            option.score +
            10000 -
            Math.min(4000, cost) -
            gap +
            random / 2 ** 32,
          skipped: option.skipped,
        });
      }
      if (i > 0 || kept.length || extra)
        next.push({ ...option, skipped: [...option.skipped, entry.name] });
    }
    // Обмежуємо кількість гілок і перевіряємо проходи перед наступним кроком.
    beam = [];
    for (const option of next
      .sort((a, b) => b.score - a.score)
      .slice(0, refine ? 144 : 72)) {
      if (
        doors.length &&
        checkAccess(scene.walls, scene.openings, passage, [
          ...fixed,
          ...option.items,
        ]) !== connected
      )
        continue;
      beam.push(option);
      if (beam.length === (refine ? 24 : 10)) break;
    }
    if (!beam.length) break;
  }
  const layouts: Result['layouts'] = [];
  for (const option of beam) {
    if (!option.items.length && option.skipped.length) continue;
    const changes: Change[] = remove.map((f) => ({ type: 'remove', id: f.id }));
    if (
      !selection &&
      whole &&
      !room.locked &&
      (room.usage !== program || (palette && palette.floor !== room.floorColor))
    )
      changes.push({
        type: 'replace',
        object: {
          ...room,
          usage: program as Room['usage'],
          floorColor: palette?.floor ?? room.floorColor,
        },
      });
    const added = option.items.map((f, i) => ({
      ...f,
      generated: 'interior' as const,
      color: palette && (i % 3 === 1 ? palette.accent : palette.main),
    }));
    for (const object of added) changes.push({ type: 'add', object });
    layouts.push({
      changes,
      items: [...kept, ...added],
      revision: req.revision,
      groups: option.groups,
      count: added.length,
      score: option.score,
      priority: 0,
      functions: 0,
      skipped: option.skipped,
    });
    if (layouts.length === 3) break;
  }
  return layouts.length
    ? { layouts, warnings }
    : fail(
        'Не знайдено доступного розташування. Змініть склад меблів або межі.',
      );
}
