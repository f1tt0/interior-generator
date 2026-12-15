import { z } from 'zod';
import { product } from './catalog';
import type { Project } from './model';
import { validPlan } from './validate';
import { simplePolygon, roomFor } from './zones';
import { regions } from './rooms';
import { segments } from './walls';

const id = z.string().regex(/\S/);
const size = z.int().positive();
const dimensions = z.object({ width: size, depth: size });
const point = z.object({ x: z.int(), y: z.int() });
const color = z
  .string()
  .regex(/^(#[\da-f]{6}|hsl\(\d{1,3} \d{1,2}% \d{1,2}%\))$/i)
  .optional();
const base = { id, locked: z.boolean() };

const footprint = {
  ...point.shape,
  ...dimensions.shape,
  rotation: z.literal([0, 90, 180, 270]),
};
const object = z.discriminatedUnion('kind', [
  z.object({ ...base, kind: z.literal('node'), ...point.shape }),
  z.object({
    ...base,
    kind: z.literal('wall'),
    startId: id,
    endId: id,
    thickness: size,
    loadBearing: z.boolean(),
  }),
  z.object({
    ...base,
    kind: z.literal('opening'),
    wallId: id,
    offset: z.int().nonnegative(),
    width: size,
    type: z.enum(['door', 'window', 'passage']),
    hinge: z.enum(['start', 'end']).optional(),
    side: z.literal([1, -1]).optional(),
  }),
  z.object({
    ...base,
    kind: z.literal('room'),
    name: z.string().optional(),
    floorMaterial: z.enum(['parquet', 'tile', 'laminate']).optional(),
    floorColor: color,
    usage: z.enum([
      'living',
      'bedroom',
      'kitchen',
      'hall',
      'wc',
      'bathroom',
      'other',
    ]),
    wallIds: z.array(id),
  }),
  z.object({
    ...base,
    kind: z.literal('zone'),
    roomId: id,
    usage: z.enum([
      'rest',
      'dining',
      'cooking',
      'sleep',
      'work',
      'storage',
      'washing',
    ]),
    boundary: z.array(point).min(3),
  }),
  z.object({
    ...base,
    ...footprint,
    kind: z.literal('furniture'),
    catalogId: id,
    mirrored: z.boolean().optional(),
    generated: z.enum(['living', 'interior']).optional(),
    color,
    roomId: id.optional(),
    zoneId: id.optional(),
  }),
  z.object({
    ...base,
    ...point.shape,
    kind: z.literal('utility'),
    network: z.enum(['power', 'cold', 'hot', 'drain']),
    end: point.optional(),
  }),
]);
const version = 2;
const units = 'cm';
const fileSchema = z.object({
  version: z.literal(version),
  units: z.literal(units),
  project: z.object({
    id,
    name: z.string().min(1),
    kind: z.enum(['house', 'apartment', 'empty']),
    site: dimensions.optional(),
    objects: z.array(object),
  }),
});

export function serialize(project: Project) {
  return JSON.stringify({ version, units, project });
}

export function parseProject(text: string): Project {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Не вдалося прочитати JSON. Перевірте вміст файлу.');
  }
  if (
    data &&
    typeof data === 'object' &&
    'version' in data &&
    data.version === 1
  ) {
    const old = z
      .object({
        project: z.object({
          floors: z.array(z.object({ id })).length(1),
          objects: z.array(z.object({ floorId: id })),
        }),
      })
      .safeParse(data);
    if (
      !old.success ||
      old.data.project.objects.some(
        (o) => o.floorId !== old.data.project.floors[0].id,
      )
    )
      throw new Error('Некоректні зв’язки у файлі версії 1.');
    data = { ...data, version };
  }
  if (
    data &&
    typeof data === 'object' &&
    'version' in data &&
    data.version !== version
  )
    throw new Error('Ця версія файлу не підтримується.');
  const result = fileSchema.safeParse(data);
  if (!result.success)
    throw new Error(
      'Некоректний формат проєкту. Очікується JSON версії 2 у сантиметрах.',
    );
  const { project } = result.data;
  if (!validPlan(project))
    throw new Error('Порушено геометрію або зв’язки між об’єктами плану.');
  const nodes = new Map(
    project.objects.filter((o) => o.kind === 'node').map((n) => [n.id, n]),
  );
  for (const item of project.objects) {
    if (item.kind === 'wall') {
      const a = nodes.get(item.startId)!,
        b = nodes.get(item.endId)!;
      if (a.x !== b.x && a.y !== b.y)
        throw new Error('Стіни мають бути горизонтальними або вертикальними.');
    }
    if (item.kind === 'furniture' && !product(item))
      throw new Error('Модель меблів відсутня в каталозі.');
    if (item.kind === 'zone' && !simplePolygon(item.boundary))
      throw new Error('Некоректна межа зони.');
  }
  // У попередніх збереженнях до контуру могли потрапити торці
  // сусідніх стін. Зберігаємо ID кімнати, її оздоблення та зв’язки.
  const rooms = project.objects.filter((o) => o.kind === 'room');
  if (rooms.length) {
    const faces = regions(segments(project));
    const unmatched = faces.filter((face) => !roomFor(face, rooms));
    for (const room of rooms) {
      if (faces.some((face) => roomFor(face, [room]))) continue;
      const matches = unmatched.filter(
        (face) =>
          face.wallIds.filter((id) => room.wallIds.includes(id)).length >=
          Math.max(3, face.wallIds.length - 1),
      );
      if (matches.length === 1) {
        room.wallIds = matches[0].wallIds;
        unmatched.splice(unmatched.indexOf(matches[0]), 1);
      }
    }
  }
  return project;
}

const key = 'ig.project';
export function restore() {
  try {
    const text = localStorage.getItem(key);
    return { project: text === null ? null : parseProject(text), warning: '' };
  } catch {
    return {
      project: null,
      warning:
        'Не вдалося відновити автозбереження. Відкрийте файл або створіть проєкт.',
    };
  }
}
export function autosave(project: Project) {
  try {
    localStorage.setItem(key, serialize(project));
    return true;
  } catch {
    return false;
  }
}
export function download(project: Project) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(
    new Blob([serialize(project)], { type: 'application/json' }),
  );
  link.href = url;
  link.download = project.name + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
