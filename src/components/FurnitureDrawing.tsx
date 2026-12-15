import type { Product } from '../editor/catalog';

export function FurnitureDrawing({
  entry,
  color,
}: {
  entry: Product;
  color?: string;
}) {
  const { width: w, depth: h, icon } = entry;
  const x = w / 2,
    y = h / 2;
  const face = color ?? '#f7f7f5';
  const shade = 'color-mix(in srgb, ' + face + ', #384354 17%)';
  const light = 'color-mix(in srgb, ' + face + ', white 20%)';
  function panel(
    left = 1,
    top = 1,
    width = w - 2,
    height = h - 2,
    r = 2,
    fill = face,
  ) {
    return (
      <rect x={left} y={top} width={width} height={height} rx={r} fill={fill} />
    );
  }
  const line = (d: string) => <path d={d} fill="none" />;
  function repeat(n: number, render: (i: number) => React.ReactNode) {
    return Array.from({ length: n }, (_, i) => <g key={i}>{render(i)}</g>);
  }
  function shape() {
    switch (icon) {
      case 'sectional': {
        const t = entry.sectionDepth!,
          arm = 13;
        const seat = (w - t - arm) / 3,
          side = (h - t - arm) / 2;
        return (
          <>
            <path
              d={`M1 10 Q1 1 10 1 H${w - 10} Q${w - 1} 1 ${w - 1} 10 V${t - 10} Q${w - 1} ${t - 1} ${w - 10} ${t - 1} H${t - 1} V${h - 10} Q${t - 1} ${h - 1} ${t - 10} ${h - 1} H10 Q1 ${h - 1} 1 ${h - 10} Z`}
              fill={shade}
            />
            {panel(22, 22, t - 24, t - 24, 6)}
            {panel(4, 4, t - 6, 17, 5, light)}
            {panel(4, 22, 17, t - 24, 5, light)}
            {repeat(3, (i) => (
              <>
                {panel(t + i * seat, 22, seat - 2, t - 25, 6)}
                {panel(t + i * seat, 4, seat - 2, 17, 5, light)}
              </>
            ))}
            {repeat(2, (i) => (
              <>
                {panel(22, t + i * side, t - 25, side - 2, 6)}
                {panel(4, t + i * side, 17, side - 2, 5, light)}
              </>
            ))}
            {panel(w - arm, 12, arm - 2, t - 20, 4, light)}
            {panel(12, h - arm, t - 20, arm - 2, 4, light)}
          </>
        );
      }
      case 'round':
      case 'stool':
        return (
          <>
            <circle cx={x} cy={y} r={x - 1} fill={face} />
            <circle cx={x} cy={y} r={x - 5} opacity=".5" />
          </>
        );
      case 'table':
        return (
          <>
            {panel(1, 1, w - 2, h - 2, 6)}
            {panel(6, 6, w - 12, h - 12, 3, 'none')}
          </>
        );
      case 'coffee':
        return (
          <>
            {panel(1, 1, w - 2, h - 2, 18)}
            {panel(6, 6, w - 12, h - 12, 14, 'none')}
          </>
        );
      case 'desk':
        return (
          <>
            {panel()}
            {panel(8, 7, w - 16, 9, 2, shade)}
            {panel(x - 21, y, 42, 14, 2, light)}
            {panel(x + 27, y + 2, 7, 10, 4, light)}
            {line('M' + (x - 24) + ' 20h48')}
          </>
        );
      case 'chair':
      case 'office':
      case 'lounge':
      case 'sofa': {
        const soft = icon === 'sofa' || icon === 'lounge',
          arm = soft ? 13 : icon === 'office' ? 6 : 3;
        const n = icon === 'sofa' ? Math.round(w / 70) : 1;
        const seat = (w - 2 * arm) / n;
        return (
          <>
            {panel(1, 1, w - 2, h - 2, soft ? 10 : 8, shade)}
            {repeat(n, (i) => (
              <>
                {panel(arm + i * seat + 1, h * 0.23, seat - 2, h * 0.73, 6)}
                {panel(arm + i * seat + 1, 4, seat - 2, h * 0.23, 5, light)}
              </>
            ))}
            {icon !== 'chair' &&
              repeat(2, (i) =>
                panel(i ? w - arm : 1, h * 0.17, arm - 1, h * 0.68, 4, light),
              )}
          </>
        );
      }
      case 'pouf':
        return (
          <>
            {panel(1, 1, w - 2, h - 2, 10)}
            {panel(6, 6, w - 12, h - 12, 8, 'none')}
            <circle cx={x} cy={y} r={2} />
          </>
        );
      case 'bed': {
        const n = w > 100 ? 2 : 1;
        return (
          <>
            {panel(1, 1, w - 2, h - 2, 5, shade)}
            {panel(5, 9, w - 10, h - 14, 7, light)}
            {repeat(n, (i) =>
              panel(11 + (i * (w - 12)) / n, 16, (w - 12) / n - 10, 34, 8),
            )}
            {panel(4, 58, w - 8, h - 62, 5)}
            {panel(4, 55, w - 8, 18, 4, light)}
            {panel(5, h - 39, w - 10, 22, 2, shade)}
            {line('M12 78v105M' + (w - 12) + ' 78v105')}
          </>
        );
      }
      case 'slide':
        return (
          <>
            {panel()}
            {panel(4, h - 13, w - 8, 10, 1, shade)}
            {line(
              'M4 ' +
                (h - 8) +
                'h' +
                (w - 8) +
                'M' +
                x +
                ' ' +
                (h - 13) +
                'v10',
            )}
          </>
        );
      case 'shelf':
        return (
          <>
            {panel()}
            {repeat(4, (i) =>
              panel(3 + (i * w) / 4, 5, w / 4 - 5, h - 10, 1, shade),
            )}
          </>
        );
      case 'tv':
        return (
          <>
            {panel()}
            {panel(x - 20, y - 6, 40, 12, 2, shade)}
            {panel(17, y - 2, w - 34, 5, 2, '#505762')}
          </>
        );
      case 'wardrobe':
      case 'shoe':
      case 'drawers':
      case 'counter': {
        const n = Math.max(1, Math.round(w / 55));
        return (
          <>
            {panel()}
            {repeat(n, (i) => (
              <>
                {panel(1 + (i * (w - 2)) / n, h - 10, (w - 2) / n, 9, 1, shade)}
                {line('M' + (((i + 0.5) * w) / n - 6) + ' ' + (h - 5) + 'h12')}
                {i > 0 &&
                  icon === 'wardrobe' &&
                  line('M' + (i * w) / n + ' 1V' + (h - 10))}
              </>
            ))}
          </>
        );
      }
      case 'sink':
      case 'basin':
        return (
          <>
            {panel()}
            {panel(7, 11, w - 14, h - 17, icon === 'sink' ? 6 : 16, shade)}
            <circle cx={x} cy={y + 4} r={3} />
            {panel(x - 2, 4, 4, 14, 2, light)}
          </>
        );
      case 'hob':
        return (
          <>
            {panel()}
            {repeat(4, (i) => (
              <circle
                cx={17 + (i % 2) * 26}
                cy={15 + Math.floor(i / 2) * 24}
                r={i === 1 || i === 2 ? 10 : 7}
                fill={shade}
              />
            ))}
            {line('M20 54h20')}
          </>
        );
      case 'fridge':
        return (
          <>
            {panel(1, 1, w - 2, h - 2, 5)}
            {panel(2, h - 12, w - 4, 10, 3, shade)}
            {line('M8 62h16')}
          </>
        );
      case 'bath':
        return (
          <>
            {panel(1, 1, w - 2, h - 2, 6)}
            {panel(8, 8, w - 16, h - 16, 28, shade)}
            <circle cx={w - 30} cy={y} r={3} />
            {panel(w - 17, y - 3, 14, 6, 2, light)}
          </>
        );
      case 'shower':
        return (
          <>
            {panel()}
            {panel(6, 6, w - 12, h - 12, 3, shade)}
            {line('M6 6L84 84M6 84L84 6')}
            <circle cx={x} cy={y} r={5} fill={face} />
          </>
        );
      case 'toilet':
        return (
          <>
            {panel(1, 1, w - 2, 17, 3, shade)}
            <ellipse cx={x} cy={42} rx={18} ry={25} fill={face} />
            <ellipse cx={x} cy={43} rx={12} ry={17} fill={shade} />
          </>
        );
      default:
        return panel();
    }
  }
  return (
    <g
      transform={'translate(' + -x + ' ' + -y + ')'}
      fill="none"
      fillOpacity="var(--fabric,1)"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {shape()}
    </g>
  );
}
