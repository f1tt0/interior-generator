import { connectionCost } from '../editor/utilities';
import { isRug } from '../editor/catalog';
import { checkAccess, connected, frontWarning } from '../editor/access';
import {
  footprint,
  overlaps,
  localPoint,
  placementError,
  roomAt,
  type Furniture,
} from '../editor/furniture';
import type { GenerationRequest, Point } from '../editor/model';
import { sceneFor } from '../editor/scene';
import {
  area,
  clippedArea,
  containsZone,
  roomFor,
  simplePolygon,
} from '../editor/zones';
import {
  alongWalls,
  wallRows,
  viewingAxis,
  televisions,
  diningGroups,
  relative,
  make,
  sectionalPositions,
  workspace,
  tables,
  wallRuns,
} from './positions';
import {
  proposal,
  rank,
  directRoutes,
  compareLayouts,
  type LivingLayout,
  type Palette,
} from './proposal';

const models = {
  sofa: ['sofa-3', 'sofa-4', 'sofa-2', 'sofa-sectional'],
  tv: ['tv'],
  coffee: ['coffee'],
  dining: ['dining-4'],
  lounge: ['lounge'],
  storage: ['closet', 'wardrobe', 'slide', 'single'],
  books: ['bookcase'],
  chest: ['chest'],
  work: ['desk', 'desk-xl'],
  pouf: ['pouf'],
};
export type Role = keyof typeof models;
export type LivingRequest = GenerationRequest & {
  mode?: 'complete' | 'regenerate';
  counts?: Partial<Record<Role, number>>;
  sofaModel?: 'sofa-2' | 'sofa-3' | 'sofa-4' | 'sofa-sectional';
  passage?: number;
  palette?: Palette;
};
export type Result = {
  layouts: LivingLayout[];
  warnings: string[];
  error?: string;
};
export const roles = Object.keys(models) as Role[];
export const limits: Record<Role, number> = {
  sofa: 1,
  coffee: 1,
  tv: 1,
  dining: 1,
  lounge: 2,
  storage: 3,
  books: 1,
  chest: 1,
  work: 1,
  pouf: 2,
};
export const labels: Record<Role, string> = {
  sofa: 'диван',
  coffee: 'журнальний столик',
  dining: 'обідній стіл із 4 стільцями',
  tv: 'тумба під телевізор',
  lounge: 'крісло',
  storage: 'шафа',
  books: 'книжкова шафа',
  chest: 'комод',
  work: 'робоче місце',
  pouf: 'пуф',
};
export function ofRole(items: Furniture[], role: Role) {
  return items.filter((f) => models[role].includes(f.catalogId));
}
export function coverage(poly: readonly Point[], item: Furniture) {
  return footprint(item).reduce((total, f) => {
    const radians = (-f.rotation * Math.PI) / 180,
      c = Math.cos(radians),
      s = Math.sin(radians);
    const local = poly.map((p) => ({
      x: (p.x - f.x) * c - (p.y - f.y) * s,
      y: (p.x - f.x) * s + (p.y - f.y) * c,
    }));
    return (
      total + clippedArea(local, -f.width / 2, -f.depth / 2, f.width, f.depth)
    );
  }, 0);
}

export function generateLivingRoom(request: LivingRequest): Result {
  const { project, roomId, selection, seed, sofaModel, passage = 80 } = request;
  const counts = { ...request.counts };
  const lines = project.objects.filter((o) => o.kind === 'utility');
  const warnings: string[] = [];
  const fail = (error: string): Result => ({ layouts: [], warnings, error });
  if (sofaModel && counts.sofa === 0)
    return fail('Вибраний диван виключено з набору.');
  const room = project.objects.find(
    (o) => o.kind === 'room' && o.id === roomId,
  );
  if (room?.kind !== 'room') return fail('Виберіть кімнату.');
  const scene = sceneFor(project);
  const face = scene.faces.find((f) => roomFor(f, [room]));
  if (!face) return fail('Кімната має бути замкненою.');
  if (
    selection &&
    (!simplePolygon(selection) || !containsZone(face, selection))
  )
    return fail('Виділення має лежати всередині кімнати.');
  if ((selection ? area(selection) / 10000 : face.area) > 60)
    return fail('Для однієї вітальні виділіть ділянку до 60 м².');
  if (!Number.isSafeInteger(passage) || passage <= 0)
    return fail('Перевірте ширину проходу.');
  const { walls, openings } = scene;
  const roomDoors = openings.filter(
    (o) => face.wallIds.includes(o.wallId) && o.type !== 'window',
  );
  if (roomDoors.some((o) => o.width < passage))
    return fail('Ширина отвору менша за потрібний прохід.');
  if (!roomDoors.length)
    warnings.push(
      'Ескіз без входу. Після додавання дверей перевірте маршрути.',
    );
  const manual = project.objects
    .filter((o) => o.kind === 'zone')
    .filter((o) => o.roomId === roomId);
  const inside = (f: Furniture) =>
    roomAt(f, scene.faces) === face &&
    (!selection ||
      Math.abs(
        coverage(selection, f) -
          footprint(f).reduce((sum, part) => sum + part.width * part.depth, 0),
      ) < 1e-5);
  const local = scene.items.filter(inside);
  const remove =
    request.mode === 'regenerate' ? local.filter((f) => !f.locked) : [];
  const retained = local.filter((f) => !remove.includes(f));
  const kept = retained.filter((f) => !isRug(f));
  const fixed = scene.items.filter((f) => !remove.includes(f));
  for (const role of roles) {
    const n = counts[role];
    if (n === undefined) continue;
    if (!Number.isSafeInteger(n) || n < 0 || n > limits[role])
      return fail('Непідтримувана кількість: ' + labels[role] + '.');
    if (ofRole(kept, role).length > n)
      return fail(
        'Збережені меблі перевищують задану кількість: ' + labels[role] + '.',
      );
  }
  if (counts.sofa === 0 && counts.lounge === 0)
    return fail('Для відпочинку потрібен диван або крісло.');
  const bounds =
    selection ?? face.cells.flatMap((c) => [c, { x: c.x + c.w, y: c.y + c.h }]);
  const runs = wallRuns(scene, face, bounds);
  const ids = new Set(project.objects.map((o) => o.id));
  const id = (role: Role | 'office' | 'row', index = 0) => {
    let key = 'living-' + roomId + '-' + role + '-' + index;
    while (ids.has(key)) key += '-';
    return key;
  };
  function fits(items: Furniture[], batch: Furniture[], role: Role) {
    const check = { ...scene, items: [...fixed, ...items, ...batch] };
    for (const f of batch) {
      if (!inside(f) || placementError(f, check)) return false;
      const usage =
        role === 'dining'
          ? 'dining'
          : role === 'work'
            ? 'work'
            : ['books', 'chest', 'storage'].includes(role)
              ? 'storage'
              : 'rest';
      if (
        manual.some((z) => z.usage !== usage && coverage(z.boundary, f) > 1e-5)
      )
        return false;
    }
    return !frontWarning([...kept, ...items, ...batch], walls);
  }
  const primary = counts.sofa === 0 ? 'lounge' : 'sofa';
  const existing = ofRole(kept, primary);
  if (sofaModel && existing.length && existing[0].catalogId !== sofaModel)
    return fail('Збережений диван відрізняється від вибраної моделі.');
  // Перемішуємо рівноцінні позиції відтворювано, незалежно від палітри.
  let state = seed >>> 0;
  function shuffle<T>(list: T[]) {
    for (let i = list.length - 1; i > 0; i--) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      const j = state % (i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }
  const straight = existing.length
    ? [existing[0]]
    : shuffle(
        alongWalls(
          runs,
          id(primary),
          models[primary].filter((m) => m !== 'sofa-sectional'),
        ),
      );
  const sectional =
    existing.length || primary !== 'sofa'
      ? []
      : shuffle(sectionalPositions(runs, id(primary)));
  const anchors: Furniture[] = [];
  for (let i = 0; i < Math.max(straight.length, sectional.length); i++) {
    for (const f of [straight[i], sectional[i]]) {
      if (
        f &&
        (!sofaModel || f.catalogId === sofaModel) &&
        (existing.length || fits([], [f], primary))
      )
        anchors.push(f);
    }
  }
  if (!anchors.length)
    return fail('Немає придатної стіни або кута для місць відпочинку.');
  const tasks: Role[] = [];
  for (const role of roles) {
    if (
      role === 'sofa' ||
      (counts[role] === undefined &&
        !['coffee', 'tv', 'dining', 'lounge'].includes(role))
    )
      continue;
    const count = counts[role] ?? limits[role];
    const n = ofRole(kept, role).length;
    for (let i = role === primary ? Math.max(n, 1) : n; i < count; i++)
      tasks.push(role);
  }
  // Спочатку обов’язкові позиції, потім по одній на функцію та додаткові місця.

  const ordered = tasks
    .map((role, i) => ({
      role,
      index: i,
      priority:
        counts[role] !== undefined ? 0 : tasks.indexOf(role) === i ? 1 : 2,
    }))
    .sort((a, b) => a.priority - b.priority);
  const routes = directRoutes(face, scene, passage);
  const choices = new Map<number, Furniture[][]>();
  for (const { role, index } of ordered) {
    if (['tv', 'coffee', 'lounge', 'pouf'].includes(role)) continue;
    if (role === 'dining') {
      choices.set(
        index,
        diningGroups(
          bounds,

          (i) => id('dining', i),
          passage,
          counts.dining === undefined,
        )
          .filter((batch) => fits([], batch, role))
          .map((batch) => ({
            batch,
            blocked: routes.filter((path) =>
              batch.some((f) => overlaps(f, path)),
            ).length,
          }))
          .sort(
            (a, b) => b.batch.length - a.batch.length || a.blocked - b.blocked,
          )
          .map((o) => o.batch),
      );
      continue;
    }
    const options = alongWalls(runs, id(role, index + 1), models[role]).map(
      (f) => {
        if (role !== 'work') return [f];
        return workspace(f, id('office', index + 1));
      },
    );
    choices.set(
      index,
      shuffle(options.filter((batch) => fits([], batch, role))),
    );
  }
  const best = new Map<string, LivingLayout>();
  let tried = 0,
    checks = 0,
    lastError = '',
    truncated = false;
  const budget = 14000,
    checkLimit = 550;
  const required = ordered.filter((t) => t.priority === 0).length;
  const explore = (main: Furniture) => {
    const axis = viewingAxis(main);
    const options = ordered.map(({ role, index }) => {
      if (role === 'coffee')
        return tables(main, id(role), passage).map((f) => [f]);
      if (role === 'tv')
        return televisions(main, id(role), runs).map((f) => [f]);
      if (role === 'lounge' || role === 'pouf')
        return [-1, 1].flatMap((side) =>
          [190, 145, 220].map((y) => [
            make(
              id(role, index + 1),
              role,
              axis,
              side * (axis.width / 2 + 50),
              y,
              side === 1 ? 90 : 270,
            ),
          ]),
        );
      const choicesForRole = choices.get(index) ?? [];
      if (role === 'dining' || role === 'work') return choicesForRole;
      const adjacent = models[role].flatMap((model) =>
        [-1, 1].map((side) => {
          const f = make(id(role, index + 1), model, main, 0, 0);
          const item = make(
            f.id,
            model,
            main,
            (side * (main.width + f.width)) / 2,
            (f.depth - main.depth) / 2,
          );
          return [item];
        }),
      );
      return [...adjacent, ...choicesForRole];
    });

    const rows = wallRows(
      runs,
      main,
      [
        ...(['books', 'storage', 'chest'] as const)
          .filter((role) => counts[role] === undefined)
          .map((role) => ({
            models: models[role].filter((model) => model !== 'single'),
            limit: limits[role] - ofRole(kept, role).length,
          })),
      ],
      (i) => id('row', i),
    );
    const compatibleGroups = (items: Furniture[]) => {
      const work = items.filter(
        (f) => f.catalogId.startsWith('desk') || f.catalogId === 'office',
      );
      const rest = items.filter(
        (f) =>
          f === main ||
          ['tv', 'coffee', 'lounge', 'pouf'].includes(f.catalogId),
      );
      if (
        work.some((w) =>
          rest.some(
            (f) =>
              (!kept.includes(w) || !kept.includes(f)) &&
              overlaps(f, { ...w, width: w.width + 120, depth: w.depth + 120 }),
          ),
        )
      )
        return false;
      const screen = ofRole(items, 'tv')[0];
      if (!screen) return true;
      const target = relative(axis, screen);
      const gap = target.y - (axis.depth + screen.depth) / 2;
      if (
        Math.abs(target.x) > 1 ||
        gap < 180 ||
        gap > 321 ||
        (screen.rotation - axis.rotation + 360) % 360 !== 180
      )
        return false;
      const view = {
        ...localPoint(axis, 0, (axis.depth + gap) / 2),
        rotation: axis.rotation,
        width: Math.min(screen.width, axis.width),
        depth: gap,
      };
      return items.every(
        (f) =>
          f === main ||
          f === screen ||
          f.catalogId === 'coffee' ||
          !overlaps(f, view),
      );
    };
    let attempts = 0,
      visits = 0;
    const exhausted = () =>
      attempts >= 450 ||
      visits >= 18 ||
      tried >= budget ||
      checks >= checkLimit;
    const visit = (
      step: number,
      added: Furniture[],
      changed = true,
    ): boolean => {
      if (changed && !compatibleGroups([...kept, ...added])) return false;
      if (changed && step >= required && roomDoors.length) {
        checks++;
        visits++;
        const status = checkAccess(walls, openings, passage, [
          ...fixed,
          ...added,
        ]);
        if (status !== connected) {
          lastError = status;
          return false;
        }
      }
      if (step === ordered.length || exhausted()) {
        if (step < required) return false;

        let completeRow = false;
        for (const row of rows) {
          if (row.length) {
            if (
              !fits(added, row, 'storage') ||
              !compatibleGroups([...kept, ...added, ...row])
            )
              continue;
            if (
              roomDoors.length &&
              (++checks > checkLimit ||
                checkAccess(walls, openings, passage, [
                  ...fixed,
                  ...added,
                  ...row,
                ]) !== connected)
            )
              continue;
            added = [...added, ...row];
          }
          completeRow = true;
          break;
        }
        const all = [...kept, ...added];
        const skipped = roles
          .filter(
            (role) =>
              ['tv', 'coffee', 'dining'].includes(role) &&
              counts[role] === undefined &&
              !ofRole(all, role).length,
          )
          .map((r) => labels[r]);
        const ranking = rank(all, face, scene, completeRow, routes);
        ranking.score -= added.reduce(
          (cost, f) => cost + connectionCost(f, lines) / 10,
          0,
        );
        const signature =
          [
            main.rotation,
            main.mirrored,
            main.catalogId === 'sofa-sectional',
          ].join(',') +
          '|' +
          roles.map((r) => ofRole(all, r).length).join(',');
        const previous = best.get(signature);
        if (!previous || compareLayouts(ranking, previous) < 0)
          best.set(
            signature,
            proposal(request, room, remove, added, retained, ranking, skipped),
          );
        return true;
      }
      const { role } = ordered[step];
      for (const batch of options[step]) {
        if (exhausted()) break;
        tried++;
        attempts++;
        if (fits(added, batch, role) && visit(step + 1, [...added, ...batch]))
          return true;
      }
      if (counts[role] !== undefined) return false;
      return visit(step + 1, added, false);
    };
    visit(0, existing.length ? [] : [main]);
    if (exhausted()) truncated = true;
  };
  for (const anchor of anchors) {
    if (tried >= budget || checks >= checkLimit) break;
    explore(anchor);
  }
  if (!best.size) {
    if (truncated)
      return fail(
        'Досягнуто ліміт пошуку. Спробуйте змінити набір меблів або початкове значення.',
      );
    return fail(
      lastError ||
        'Не знайдено розстановки із заданою кількістю меблів і вільними проходами.',
    );
  }
  const ranked = [...best.values()].sort(compareLayouts);
  const layouts = ranked.slice(0, 3);
  // За однакового покриття функцій покажемо й іншу форму групи відпочинку.
  if (!sofaModel && layouts.length === 3) {
    const shape = (l: LivingLayout) =>
      l.items.some((f) => f.catalogId === 'sofa-sectional');
    const alternative = ranked.find(
      (l) =>
        l.priority === layouts[0].priority &&
        l.functions === layouts[0].functions &&
        shape(l) !== shape(layouts[0]),
    );
    if (alternative && !layouts.includes(alternative)) layouts[2] = alternative;
  }
  return { layouts, warnings };
}
