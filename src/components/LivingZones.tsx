import { isRug, product } from '../editor/catalog';
import { corners, roomAt, type Scene } from '../editor/furniture';
import { livingGroups } from '../generator/proposal';
import { zoneNames } from '../editor/zones';

export function LivingZones({ scene, scale }: { scene: Scene; scale: number }) {
  return (
    <g pointerEvents="none" transform={'scale(' + scale + ')'}>
      {scene.faces.map((face, i) => {
        const items = scene.items.filter(
          (f) => !isRug(f) && roomAt(f, scene.faces) === face,
        );
        const groups = items.some((f) => f.generated === 'living')
          ? livingGroups(items.filter((f) => f.generated !== 'interior'))
          : [];
        for (const f of items) {
          if (f.generated !== 'interior') continue;
          const usage = product(f)?.zones[0];
          if (usage) groups.push({ usage, ids: [f.id], parts: [corners(f)] });
        }
        return (
          <g key={i}>
            {groups.map((group) => (
              <g
                key={group.ids[0]}
                fill={
                  {
                    rest: '#edab7f',
                    dining: '#db8567',
                    work: '#aa8078',
                    storage: '#b48456',
                    sleep: '#afa6df',
                    washing: '#7eb2dd',
                    cooking: '#efbf76',
                  }[group.usage]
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
