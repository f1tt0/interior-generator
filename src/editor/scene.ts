import type { Project } from './model';
import type { Scene } from './furniture';
import { regions } from './rooms';
import { segments } from './walls';

export function sceneFor(project: Project): Scene {
  const walls = segments(project);
  return {
    walls,
    openings: project.objects.filter((o) => o.kind === 'opening'),
    items: project.objects.filter((o) => o.kind === 'furniture'),
    site: project.site,
    faces: regions(walls),
  };
}
