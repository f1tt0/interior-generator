import { useId } from 'react';
import type { Room } from '../../types';
import { ROOM_TYPE_LABELS, formatNumber } from '../RoomForm/roomDraft';
import styles from './RoomPreview.module.scss';

export interface RoomPreviewProps {
  room: Room;
}

const GRID_STEP_CM = 50;

/**
 * Контур кімнати в масштабі з розмірами.
 * Тимчасовий: його замінить FloorPlan із зонами й меблями.
 */
export default function RoomPreview({ room }: RoomPreviewProps) {
  const gridId = useId();
  const { width, length } = room;
  const size = Math.max(width, length);
  const font = size / 14;
  const pad = font * 2.6;
  const wall = size / 50;
  const offset = font * 1.1;
  const tick = font * 0.3;

  const widthM = formatNumber(width / 100);
  const lengthM = formatNumber(length / 100);
  const area = formatNumber((width * length) / 10000);
  const label = ROOM_TYPE_LABELS[room.type];

  return (
    <figure className={styles.roomPreview}>
      <svg
        className={styles.plan}
        viewBox={`${-pad} ${-pad} ${width + pad * 2} ${length + pad * 2}`}
        role="img"
        aria-label={`${label}: ${widthM} на ${lengthM} м`}
      >
        <defs>
          <pattern
            id={gridId}
            width={GRID_STEP_CM}
            height={GRID_STEP_CM}
            patternUnits="userSpaceOnUse"
          >
            <path
              className={styles.gridLine}
              d={`M ${GRID_STEP_CM} 0 H 0 V ${GRID_STEP_CM}`}
              vectorEffect="non-scaling-stroke"
            />
          </pattern>
        </defs>

        <rect width={width} height={length} fill={`url(#${gridId})`} />
        <rect
          className={styles.walls}
          width={width}
          height={length}
          strokeWidth={wall}
        />

        <path
          className={styles.dimension}
          vectorEffect="non-scaling-stroke"
          d={[
            `M 0 ${-offset} H ${width}`,
            `M 0 ${-offset - tick} V ${-offset + tick}`,
            `M ${width} ${-offset - tick} V ${-offset + tick}`,
            `M ${width + offset} 0 V ${length}`,
            `M ${width + offset - tick} 0 H ${width + offset + tick}`,
            `M ${width + offset - tick} ${length} H ${width + offset + tick}`,
          ].join(' ')}
        />
        <text
          className={styles.size}
          x={width / 2}
          y={-offset - font * 0.45}
          fontSize={font}
          textAnchor="middle"
        >
          {widthM} м
        </text>
        <text
          className={styles.size}
          transform={`translate(${width + offset + font * 0.45} ${length / 2}) rotate(90)`}
          fontSize={font}
          textAnchor="middle"
        >
          {lengthM} м
        </text>
      </svg>
      <figcaption className={styles.caption}>
        <span>{label}</span>
        <span>{area} м²</span>
      </figcaption>
    </figure>
  );
}
