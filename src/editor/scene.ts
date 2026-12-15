import type { Project } from './model';
import type { Scene } from './furniture';
import { regions } from './rooms';
import { segments } from './walls';

export function sceneFor(project: Project): Scene {
  const walls = segments(project);
  const floor = project.objects.filter(
    (o) => 'floorId' in o && o.floorId === project.floors[0].id,
  );
  return {
    walls,
    openings: floor.filter((o) => o.kind === 'opening'),
    items: floor.filter((o) => o.kind === 'furniture'),
    site: project.site,
    faces: regions(walls),
  };
}
