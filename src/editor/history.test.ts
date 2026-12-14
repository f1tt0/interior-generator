import { describe, expect, it } from 'vitest';
import { createEditor, editorReducer } from './history';
import type { Change, PlanObject, Project } from './model';

const floorId = 'ground';
const base = { floorId, locked: false };
const node = (id: string, x: number, y: number) => ({
  ...base,
  kind: 'node' as const,
  id,
  x,
  y,
});
const wall = (id: string, startId: string, endId: string) => ({
  ...base,
  kind: 'wall' as const,
  id,
  startId,
  endId,
  thickness: 12,
  loadBearing: false,
});

// A ---- B ---- C
// |      |      |
// D ---- E ---- F
const plan: Project = {
  id: 'home',
  kind: 'house',
  name: 'Будинок',
  floors: [
    { id: floorId, name: '1' },
    { id: 'upper', name: '2' },
  ],
  objects: [
    node('a', 0, 0),
    node('b', 400, 0),
    node('c', 800, 0),
    node('d', 0, 500),
    node('e', 400, 500),
    node('f', 800, 500),
    wall('ab', 'a', 'b'),
    wall('bc', 'b', 'c'),
    wall('cf', 'c', 'f'),
    wall('ef', 'e', 'f'),
    wall('de', 'd', 'e'),
    wall('ad', 'a', 'd'),
    wall('be', 'b', 'e'),
    {
      ...base,
      id: 'left',
      kind: 'room',
      usage: 'living',
      wallIds: ['ab', 'be', 'de', 'ad'],
    },
    {
      ...base,
      id: 'right',
      kind: 'room',
      usage: 'kitchen',
      wallIds: ['bc', 'cf', 'ef', 'be'],
    },
    {
      ...base,
      id: 'door',
      kind: 'opening',
      wallId: 'be',
      offset: 100,
      width: 90,
      type: 'door',
    },
  ],
};
const initial = createEditor(plan);
const sofa: PlanObject = {
  ...base,
  id: 'sofa',
  kind: 'furniture',
  catalogId: 'sofa-1',
  x: 0,
  y: 0,
  width: 210,
  depth: 90,
  rotation: 0,
  roomId: 'left',
};
const moveWall: Change[] = [
  { type: 'replace', object: node('b', 420, 0) },
  { type: 'replace', object: node('e', 420, 500) },
];
const commit = (changes: Change[]) =>
  editorReducer(initial, { type: 'commit', changes });

describe('editor history', () => {
  it('only undoes the last 30 edits after 31 changes', () => {
    let state = initial;
    for (let i = 1; i <= 31; i++) {
      state = editorReducer(state, {
        type: 'commit',
        changes: [{ type: 'replace', object: node('b', 400 + i, 0) }],
      });
    }
    expect(state.past).toHaveLength(30);
    for (let i = 0; i < 30; i++) {
      state = editorReducer(state, { type: 'undo' });
    }
    expect(state.project.objects).toContainEqual(node('b', 401, 0));
    expect(editorReducer(state, { type: 'undo' })).toBe(state);
    expect(state.future).toHaveLength(30);
  });
  it('checks links after the entire command, regardless of insertion order', () => {
    const empty = createEditor({ ...plan, objects: [] });
    const built = editorReducer(empty, {
      type: 'commit',
      changes: [...plan.objects]
        .reverse()
        .map((object) => ({ type: 'add', object })),
    });
    expect(built.project.objects).toHaveLength(plan.objects.length);
    expect(editorReducer(built, { type: 'undo' }).project).toEqual(
      empty.project,
    );
  });

  it('accepts a shared staircase only between two existing, distinct floors', () => {
    const stairs = {
      id: 'stairs',
      kind: 'stairs',
      locked: false,
      lowerFloorId: floorId,
      upperFloorId: 'upper',
      x: 100,
      y: 100,
      width: 100,
      depth: 300,
      rotation: 0,
    } as const;
    expect(commit([{ type: 'add', object: stairs }]).revision).toBe(1);
    for (const upperFloorId of [floorId, 'missing']) {
      expect(
        commit([{ type: 'add', object: { ...stairs, upperFloorId } }]),
      ).toBe(initial);
    }
  });

  it('rejects furniture linked to a zone in another room', () => {
    const zone = {
      ...base,
      id: 'work',
      kind: 'zone',
      roomId: 'left',
      usage: 'work',
      boundary: [
        { x: 0, y: 0 },
        { x: 200, y: 0 },
        { x: 200, y: 100 },
      ],
    } as const;
    const changes: Change[] = [
      { type: 'add', object: zone },
      { type: 'add', object: { ...sofa, zoneId: zone.id } },
    ];
    expect(commit(changes).revision).toBe(1);
    expect(
      commit([
        { type: 'add', object: { ...zone, roomId: 'right' } },
        changes[1],
      ]),
    ).toBe(initial);
  });
  it('moves the shared wall in one step without duplicating it or losing the door', () => {
    const moved = commit(moveWall);
    expect(moved.past).toHaveLength(1);
    expect(moved.project.objects.filter((o) => o.id === 'be')).toHaveLength(1);
    expect(
      moved.project.objects.filter(
        (o) => o.kind === 'room' && o.wallIds.includes('be'),
      ),
    ).toHaveLength(2);
    expect(moved.project.objects).toContainEqual(node('b', 420, 0));
    expect(moved.project.objects).toContainEqual(node('e', 420, 500));
    expect(moved.project.objects.find((o) => o.id === 'door')).toMatchObject({
      wallId: 'be',
      offset: 100,
    });
    const undone = editorReducer(moved, { type: 'undo' });
    expect(undone.project).toEqual(plan);
    expect(editorReducer(undone, { type: 'redo' }).project).toEqual(
      moved.project,
    );
    expect(initial.project).toEqual(plan);
  });
  it('adds and removes standalone furniture and invalidates redo on a new edit', () => {
    const added = commit([{ type: 'add', object: sofa }]);
    expect(added.project.objects).toContainEqual(sofa);
    const removed = editorReducer(added, {
      type: 'commit',
      changes: [{ type: 'remove', id: 'sofa' }],
    });
    expect(removed.project).toEqual(plan);
    const undone = editorReducer(removed, { type: 'undo' });
    const branch = editorReducer(undone, { type: 'commit', changes: moveWall });
    expect(branch.future).toHaveLength(0);
    expect(editorReducer(branch, { type: 'redo' })).toBe(branch);
  });
  it.each(['be', 'door', 'left'])(
    'protects geometry referenced by locked %s',
    (id) => {
      const locked = commit([{ type: 'lock', id, locked: true }]);
      expect(
        editorReducer(locked, {
          type: 'commit',
          changes: [{ type: 'add', object: sofa }, ...moveWall],
        }),
      ).toBe(locked);
      const unlocked = editorReducer(locked, {
        type: 'commit',
        changes: [{ type: 'lock', id, locked: false }],
      });
      expect(
        editorReducer(unlocked, { type: 'commit', changes: moveWall }).revision,
      ).toBe(3);
    },
  );
  it('rejects deletion and replacement of a locked object', () => {
    const locked = commit([{ type: 'add', object: { ...sofa, locked: true } }]);
    expect(
      editorReducer(locked, {
        type: 'commit',
        changes: [{ type: 'remove', id: sofa.id }],
      }),
    ).toBe(locked);
    expect(
      editorReducer(locked, {
        type: 'commit',
        changes: [{ type: 'replace', object: { ...sofa, x: 50 } }],
      }),
    ).toBe(locked);
  });
  it('rejects dangling links, wrong floors, duplicate IDs and invalid lengths', () => {
    expect(commit([{ type: 'remove', id: 'be' }])).toBe(initial);
    expect(
      commit([{ type: 'add', object: { ...sofa, floorId: 'upper' } }]),
    ).toBe(initial);
    expect(commit([{ type: 'add', object: node('a', 20, 20) }])).toBe(initial);
    expect(commit([{ type: 'replace', object: node('e', 400, 120) }])).toBe(
      initial,
    );
    expect(commit([{ type: 'replace', object: node('e', 400.5, 500) }])).toBe(
      initial,
    );
  });
  it('keeps a monotonic revision through undo and rejects a stale proposal', () => {
    const undone = editorReducer(commit(moveWall), { type: 'undo' });
    expect(undone.revision).toBe(2);
    expect(
      editorReducer(undone, {
        type: 'commit',
        revision: 0,
        changes: [{ type: 'add', object: sofa }],
      }),
    ).toBe(undone);
    expect(undone.future).toHaveLength(1);
  });
  it('ignores empty commands and redundant locks', () => {
    expect(commit([])).toBe(initial);
    expect(commit([{ type: 'lock', id: 'be', locked: false }])).toBe(initial);
    expect(editorReducer(initial, { type: 'undo' })).toBe(initial);
  });
});
