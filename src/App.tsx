import { useState } from 'react';
import { Sun, Moon, Grid3X3, Layers, FilePlus2 } from 'lucide-react';
import '@fontsource/ibm-plex-sans-condensed/latin-400.css';
import '@fontsource/ibm-plex-sans-condensed/latin-600.css';
import '@fontsource/ibm-plex-sans/cyrillic-400.css';
import '@fontsource/ibm-plex-sans/cyrillic-600.css';
import '@fontsource/ibm-plex-mono/400.css';
import ProjectStart from './components/ProjectStart';
import Workspace from './components/Workspace';
import { startProject, type Kind } from './editor/workspace';
import type { Project } from './types';
import s from './App.module.scss';

const themes = [
  { id: 'day', title: 'Денна', Icon: Sun },
  { id: 'night', title: 'Нічна', Icon: Moon },
  { id: 'blue', title: 'Blueprint', Icon: Grid3X3 },
];
function initialTheme() {
  try {
    return (
      themes.find((t) => t.id === localStorage.getItem('ig.theme'))?.id ?? 'day'
    );
  } catch {
    return 'day';
  }
}
export default function App() {
  const [theme, setTheme] = useState(initialTheme);
  const [project, setProject] = useState<Project | null>(null);
  function changeTheme(id: string) {
    setTheme(id);
    try {
      localStorage.setItem('ig.theme', id);
    } catch {
      /* Тема діє в поточній вкладці. */
    }
  }
  return (
    <div className={s.app} data-theme={theme}>
      <header className={s.header}>
        <span className={s.logo}>IG</span>
        <strong>Interior Generator</strong>
        {project && (
          <>
            <button
              className={s.control}
              onClick={() => {
                if (
                  window.confirm(
                    'Закрити поточний план? Незбережені зміни буде втрачено.',
                  )
                )
                  setProject(null);
              }}
            >
              <FilePlus2 size={16} />
              Новий проєкт
            </button>
            <span className={s.level}>
              <Layers size={16} />
              {project.floors[0].name}
            </span>
          </>
        )}
        <div role="group" aria-label="Тема" className={s.themes}>
          {themes.map(({ id, Icon, title }) => (
            <button
              key={id}
              className={s.control}
              aria-pressed={theme === id}
              aria-label={title}
              title={title}
              onClick={() => changeTheme(id)}
            >
              <Icon size={16} />
              <span>{title}</span>
            </button>
          ))}
        </div>
      </header>
      {project ? (
        <Workspace project={project} onResize={setProject} />
      ) : (
        <main className={s.landing}>
          <ProjectStart
            onStart={(kind: Kind) => setProject(startProject(kind))}
          />
        </main>
      )}
    </div>
  );
}
