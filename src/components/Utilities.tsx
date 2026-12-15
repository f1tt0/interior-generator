import { networks, type Utility } from '../editor/utilities';
import { utilityRoutes } from '../editor/utilityRoutes';
import type { Scene } from '../editor/furniture';
const lanes = { cold: -6, hot: 0, drain: 6, power: 12 };
export function Utilities({
  scene,
  hidden,
  lines,
  scale,
  selected,
}: {
  scene: Scene;
  hidden: Utility['network'][];
  lines: Utility[];
  scale: number;
  selected: string | null;
}) {
  return (
    <g>
      <g pointerEvents="none">
        {utilityRoutes(scene, lines).map(
          ({ id, network, points, estimated }) => {
            if (hidden.includes(network)) return null;
            const offset = lanes[network];
            const color = networks[network][2];
            const start = points[0],
              end = points[points.length - 1];
            const coords = points.map((p) =>
              [p.x * scale + offset, p.y * scale + offset].join(','),
            );
            if (!estimated)
              coords.push([end.x * scale, end.y * scale].join(','));
            const path = coords.join(' ');
            return (
              <g key={id} strokeLinejoin="round" fill="none" stroke={color}>
                <polyline
                  points={path}
                  stroke="white"
                  strokeWidth={4.5}
                  opacity={0.8}
                />
                <polyline
                  points={path}
                  strokeWidth={2.7}
                  strokeDasharray={estimated ? '7 3' : undefined}
                />
                <circle
                  cx={start.x * scale + offset}
                  cy={start.y * scale + offset}
                  r={3}
                  fill={color}
                  stroke="white"
                />
                {estimated && (
                  <rect
                    x={end.x * scale + offset - 3}
                    y={end.y * scale + offset - 3}
                    width={6}
                    height={6}
                    strokeWidth={2}
                    fill="white"
                  />
                )}
              </g>
            );
          },
        )}
      </g>
      {lines.map((u) => {
        const [, label, color] = networks[u.network],
          a = u.x * scale,
          b = u.y * scale;
        return (
          <g
            key={u.id}
            data-id={u.id}
            stroke={color}
            strokeWidth={selected === u.id ? 5 : 3}
            style={{ cursor: 'pointer' }}
          >
            {u.end && (
              <>
                <line x1={a} y1={b} x2={u.end.x * scale} y2={u.end.y * scale} />
                <circle
                  cx={u.end.x * scale}
                  cy={u.end.y * scale}
                  r={4}
                  fill="white"
                />
              </>
            )}
            <circle
              cx={a}
              cy={b}
              r={10}
              fill={selected === u.id ? '#212632' : 'white'}
            />
            <text
              x={a}
              y={b + 4}
              textAnchor="middle"
              fontSize={12}
              stroke="none"
              fill={selected === u.id ? 'white' : '#212632'}
            >
              {label}
            </text>
          </g>
        );
      })}
    </g>
  );
}
