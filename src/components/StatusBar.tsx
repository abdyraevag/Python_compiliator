import type { CursorPosition, ExecutionStatus, RuntimeInfo } from '../types/ide';

interface StatusBarProps {
  runtimeInfo: RuntimeInfo;
  cursor: CursorPosition;
  status: ExecutionStatus;
  lastSavedAt: number;
  autoSaveEnabled: boolean;
}

const STATUS_TEXT: Record<ExecutionStatus, string> = {
  idle: 'Даяр',
  loading_runtime: 'Python жүктөлүүдө',
  running: 'Иштеп жатат',
  waiting_input: 'Киргизүү күтүлүүдө',
  success: 'Ийгиликтүү',
  error: 'Ката',
  stopped: 'Токтотулду',
};

export function StatusBar({
  runtimeInfo,
  cursor,
  status,
  lastSavedAt,
  autoSaveEnabled,
}: StatusBarProps) {
  const savedTime = new Date(lastSavedAt).toLocaleTimeString('ky-KG', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <footer className="h-7 px-3 flex items-center justify-between text-[11px] border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#161B22] text-slate-600 dark:text-slate-400 select-none shrink-0">
      <div className="flex items-center gap-3 truncate">
        <span className="truncate">
          {runtimeInfo.environment === 'electron-cpython'
            ? `Desktop · ${runtimeInfo.pythonVersion}`
            : `Веб-прототип · Python ${runtimeInfo.pythonVersion}`}
        </span>
        <span aria-hidden="true">·</span>
        <span>Абал: {STATUS_TEXT[status]}</span>
      </div>

      <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
        <span className="font-sans text-slate-700 dark:text-slate-300 font-medium whitespace-nowrap">
          &quot;Креатив Софт&quot; автор: Жунусалиев Касымбек
        </span>
        <span aria-hidden="true">·</span>
        {autoSaveEnabled && (
          <>
            <span className="hidden xl:inline font-sans">Автосактоо: {savedTime}</span>
            <span aria-hidden="true" className="hidden xl:inline">
              ·
            </span>
          </>
        )}
        <span className="hidden md:inline">
          Сап {cursor.line}, Мам {cursor.col}
        </span>
        <span aria-hidden="true" className="hidden md:inline">
          ·
        </span>
        <span className="hidden sm:inline">UTF-8</span>
      </div>
    </footer>
  );
}
