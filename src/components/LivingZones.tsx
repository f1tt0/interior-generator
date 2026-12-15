import { roomAt, type Scene } from '../editor/furniture';
import { livingGroups } from '../generator/proposal';
import { zoneNames } from '../editor/zones';

export function LivingZones({ scene, scale }: { scene: Scene; scale: number }) {
  return (
    <g pointerEvents="none" transform={'scale(' + scale + ')'}>
      {scene.faces.map((face, i) => {
        const items = scene.items.filter(
          (f) => roomAt(f, scene.faces) === face,
        );
        if (!items.some((f) => f.generated === 'living')) return null;
        return (
          <g key={i}>
            {livingGroups(items).map((group) => (
              <g
                key={group.ids[0]}
                fill={
                  group.usage === 'rest'
                    ? '#edab7f'
                    : group.usage === 'dining'
                      ? '#db8567'
                      : group.usage === 'work'
                        ? '#aa8078'
                        : '#b48456'
                }
                opacity={0.6}
              >
                <title>{zoneNames[group.usage]}</title>
                {group.parts.map((part, k) => (
                  <polygon
                    key={k}
                    points={part.map((p) => p.x + ',' + p.y).join(' ')}
                  />
                ))}
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
}
