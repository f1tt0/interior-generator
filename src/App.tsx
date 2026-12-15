import {
  autosave,
  download,
  parseProject,
  restore,
} from './editor/persistence';
import { Activity, useState, useRef, useCallback } from 'react';
import {
  Sun,
  Moon,
  Grid3X3,
  Layers,
  FilePlus2,
  FolderOpen,
  Download,
  ChevronDown,
} from 'lucide-react';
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
  const [initial] = useState(restore);
  const [project, setProject] = useState<Project | null>(initial.project);
  const [landing, setLanding] = useState(!initial.project);
  const [session, setSession] = useState(0);
  const [warning, setWarning] = useState(initial.warning);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef<Project | null>(null);
  const onProject = useCallback((next: Project) => {
    setProject(next);
    setWarning(
      autosave(next)
        ? ''
        : 'Автозбереження недоступне. Збережіть проєкт у JSON.',
    );
  }, []);
  function open(next: Project) {
    setError('');
    setProject(next);
    setSession((n) => n + 1);
    setLanding(false);
  }
  function replace(next: Project) {
    if (!project) {
      open(next);
      return;
    }
    pending.current = next;
    dialog.current?.showModal();
  }
  async function read(file: File) {
    try {
      const next = parseProject(await file.text());
      setError('');
      replace(next);
    } catch (reason) {
      setError(
        reason instanceof Error && !(reason instanceof DOMException)
          ? reason.message
          : 'Не вдалося відкрити файл.',
      );
    }
  }
  function pick() {
    menu.current?.hidePopover();
    input.current?.click();
  }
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
        {project && !landing && (
          <>
            <button className={s.control} popoverTarget="project-menu">
              Проєкт <ChevronDown size={16} />
            </button>
            <div
              id="project-menu"
              className={s.projectMenu}
              popover="auto"
              ref={menu}
            >
              <button
                className={s.control}
                onClick={() => {
                  menu.current?.hidePopover();
                  setError('');
                  setLanding(true);
                }}
              >
                <FilePlus2 size={16} />
                Новий проєкт
              </button>
              <button className={s.control} onClick={pick}>
                <FolderOpen size={16} />
                Відкрити JSON
              </button>
              <button
                className={s.control}
                onClick={() => {
                  menu.current?.hidePopover();
                  download(project);
                }}
              >
                <Download size={16} />
                Зберегти JSON
              </button>
              {!warning && <small>Автозбереження увімкнено</small>}
            </div>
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
      <input
        ref={input}
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void read(file);
        }}
      />
      {warning && (
        <div className={s.notice} role="status">
          {warning}
        </div>
      )}
      {error && (
        <div className={s.notice} role="alert">
          {error} <button onClick={() => setError('')}>Закрити</button>
        </div>
      )}
      {project && (
        <dialog
          className={s.replace}
          ref={dialog}
          aria-labelledby="replace-title"
          onClose={() => {
            pending.current = null;
          }}
        >
          <strong id="replace-title">Замінити поточний проєкт?</strong>
          <p>
            Новий план замінить автозбереження. Зберегти копію поточного плану у
            файл?
          </p>
          <form method="dialog">
            <button className={s.control}>Скасувати</button>
            <button
              className={s.control}
              onClick={() => {
                if (pending.current) open(pending.current);
              }}
            >
              Замінити без копії
            </button>
            <button
              className={s.control}
              onClick={() => {
                download(project);
                if (pending.current) open(pending.current);
              }}
            >
              Зберегти й замінити
            </button>
          </form>
        </dialog>
      )}
      {project && (
        <Activity mode={landing ? 'hidden' : 'visible'}>
          <Workspace key={session} project={project} onProject={onProject} />
        </Activity>
      )}
      {landing && (
        <main className={s.landing}>
          <div className={s.start}>
            <ProjectStart
              onStart={(kind: Kind) => replace(startProject(kind))}
            />
            <div className={s.fileActions}>
              <button className={s.control} onClick={pick}>
                <FolderOpen size={17} />
                Відкрити JSON
              </button>
              {project && (
                <button
                  className={s.control}
                  onClick={() => {
                    setError('');
                    setLanding(false);
                  }}
                >
                  Повернутися до плану
                </button>
              )}
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
