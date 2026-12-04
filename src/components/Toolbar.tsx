import {
  FilePlus,
  FolderOpen,
  Save,
  SaveAll,
  Play,
  Square,
  Trash2,
  Sun,
  Moon,
  PanelBottom,
} from 'lucide-react';
import type { ExecutionStatus, ThemeMode } from '../types/ide';

interface ToolbarProps {
  theme: ThemeMode;
  status: ExecutionStatus;
  showConsole: boolean;
  onNewFile: () => void;
  onOpenFile: () => void;
  onSaveFile: () => void;
  onSaveAsFile: () => void;
  onRun: () => void;
  onStop: () => void;
  onClearConsole: () => void;
  onToggleTheme: () => void;
  onToggleConsole: () => void;
}

export function Toolbar({
  theme,
  status,
  showConsole,
  onNewFile,
  onOpenFile,
  onSaveFile,
  onSaveAsFile,
  onRun,
  onStop,
  onClearConsole,
  onToggleTheme,
  onToggleConsole,
}: ToolbarProps) {
  const isRunning =
    status === 'running' || status === 'waiting_input' || status === 'loading_runtime';

  const btnBase =
    'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';
  const btnGhost =
    'text-slate-700 dark:text-slate-200 hover:bg-slate-200/80 dark:hover:bg-slate-800';

  return (
    <div className="h-11 px-3 flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] overflow-x-auto">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={onNewFile}
          title="Жаңы файл (Ctrl+N)"
          className={`${btnBase} ${btnGhost}`}
        >
          <FilePlus className="w-3.5 h-3.5" />
          <span>Жаңы файл</span>
        </button>

        <button
          type="button"
          onClick={onOpenFile}
          title="Файл ачуу (Ctrl+O)"
          className={`${btnBase} ${btnGhost}`}
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Ачуу</span>
        </button>

        <button
          type="button"
          onClick={onSaveFile}
          title="Сактоо (Ctrl+S)"
          className={`${btnBase} ${btnGhost}`}
        >
          <Save className="w-3.5 h-3.5" />
          <span>Сактоо</span>
        </button>

        <button
          type="button"
          onClick={onSaveAsFile}
          title="Башкача сактоо (Ctrl+Shift+S)"
          className={`${btnBase} ${btnGhost}`}
        >
          <SaveAll className="w-3.5 h-3.5" />
          <span>Башкача сактоо</span>
        </button>

        <div className="w-px h-5 mx-1.5 bg-slate-200 dark:bg-slate-800 shrink-0" />

        <button
          type="button"
          onClick={onRun}
          disabled={isRunning}
          title="Кодду иштетүү (F5 же Ctrl+Enter)"
          className={`${btnBase} ${
            isRunning
              ? 'bg-blue-600/50 text-white/80 cursor-not-allowed'
              : 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Иштетүү</span>
        </button>

        <button
          type="button"
          onClick={onStop}
          disabled={!isRunning}
          title="Активдүү процессти токтотуу"
          className={`${btnBase} ${
            isRunning
              ? 'bg-red-600 hover:bg-red-700 text-white'
              : 'text-slate-400 dark:text-slate-600 cursor-not-allowed'
          }`}
        >
          <Square className="w-3.5 h-3.5 fill-current" />
          <span>Токтотуу</span>
        </button>

        <button
          type="button"
          onClick={onClearConsole}
          title="Консолду тазалоо"
          className={`${btnBase} ${btnGhost}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Консолду тазалоо</span>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleConsole}
          title="Консолду көрсөтүү/жашыруу"
          className={`${btnBase} ${
            showConsole
              ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
              : btnGhost
          }`}
        >
          <PanelBottom className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Консоль</span>
        </button>

        <button
          type="button"
          onClick={onToggleTheme}
          title={theme === 'dark' ? 'Ачык темага өтүү' : 'Караңгы темага өтүү'}
          className={`${btnBase} ${btnGhost}`}
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">{theme === 'dark' ? 'Ачык тема' : 'Караңгы тема'}</span>
        </button>
      </div>
    </div>
  );
}
