import { useState } from 'react';
import type { Point, Change } from './model';
import type { Region } from './rooms';
import {
  containsZone,
  rectangle,
  reshape,
  roomFor,
  simplePolygon,
  type Room,
  type Zone,
} from './zones';

export function useZones(
  faces: Region[],
  rooms: Room[],
  commit: (changes: Change[]) => boolean,
  error: (s: string) => void,
  select: (id: string) => void,
) {
  const [usage, setUsage] = useState<Zone['usage']>('rest');
  const [polygon, setPolygon] = useState(false);
  const [vertices, setVertices] = useState<Point[]>([]);
  const [draft, setDraft] = useState<Point[] | null>(null);
  function reset() {
    setVertices([]);
    setDraft(null);
  }
  function save(boundary: Point[]) {
    if (!simplePolygon(boundary)) {
      error('Позначте щонайменше три вершини без самоперетинів.');
      return;
    }
    const face = faces.find((f) => containsZone(f, boundary));
    const room = face && roomFor(face, rooms);
    if (!room || room.locked) {
      error('Зона має бути в межах однієї незаблокованої кімнати.');
      return;
    }
    const id = crypto.getRandomValues(new Uint32Array(3)).join('-');
    if (
      commit([
        {
          type: 'add',
          object: {
            kind: 'zone',
            roomId: room.id,
            floorId: room.floorId,
            locked: false,
            id,
            boundary,
            usage,
          },
        },
      ])
    ) {
      reset();
      select(id);
    }
  }
  function draw(
    a: Point,
    b: Point,
    drag: boolean,
    finish: boolean,
    scale: number,
  ) {
    const rect = !polygon;
    if (rect && finish && (a.x === b.x || a.y === b.y)) {
      setDraft(null);
      error('Задайте ширину й довжину зони.');
      return;
    }
    if (rect && !drag) {
      setDraft(null);
      return;
    }
    if (!finish) {
      setDraft(rect ? rectangle(a, b) : [...vertices, b]);
      return;
    }
    setDraft(null);
    if (rect) save(rectangle(a, b));
    else if (
      vertices.length >= 3 &&
      Math.hypot(b.x - vertices[0].x, b.y - vertices[0].y) * scale < 10
    )
      save(vertices);
    else setVertices([...vertices, b]);
  }
  function move(
    zone: Zone,
    vertex: number,
    delta: Point,
    finish: boolean,
    snap: (p: Point) => Point,
  ) {
    if (!delta.x && !delta.y) {
      setDraft(null);
      return;
    }
    const boundary = reshape(zone.boundary, vertex, delta, snap);
    if (!finish) {
      setDraft(boundary);
      return;
    }
    setDraft(null);
    if (
      boundary.some(
        (p, i) => p.x !== zone.boundary[i].x || p.y !== zone.boundary[i].y,
      )
    )
      commit([{ type: 'replace', object: { ...zone, boundary } }]);
  }
  return {
    usage,
    polygon,
    toggleShape: () => {
      reset();
      setPolygon(!polygon);
    },
    setUsage,
    vertices,
    draft,
    reset,
    draw,
    move,
    close: () => save(vertices),
  };
}
