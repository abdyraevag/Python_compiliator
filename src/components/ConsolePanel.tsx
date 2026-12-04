import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CornerDownLeft,
  Loader2,
  Square,
  Terminal,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { ConsoleEntry, ExecutionStatus } from '../types/ide';

interface ConsolePanelProps {
  entries: ConsoleEntry[];
  status: ExecutionStatus;
  inputPrompt: string | null;
  lastRunInfo: { exitCode: number; durationMs: number } | null;
  onSubmitInput: (value: string) => void;
  onClear: () => void;
  onStop: () => void;
  onJumpToLine: (line: number) => void;
}

const STATUS_META: Record<
  ExecutionStatus,
  { label: string; colorClass: string; Icon: typeof Terminal }
> = {
  idle: {
    label: 'Даяр',
    colorClass: 'text-slate-500 dark:text-slate-400',
    Icon: Terminal,
  },
  loading_runtime: {
    label: 'Python жүктөлүүдө...',
    colorClass: 'text-amber-600 dark:text-amber-400',
    Icon: Loader2,
  },
  running: {
    label: 'Иштеп жатат',
    colorClass: 'text-blue-600 dark:text-blue-400',
    Icon: Loader2,
  },
  waiting_input: {
    label: 'Киргизүү күтүлүүдө',
    colorClass: 'text-amber-600 dark:text-amber-400',
    Icon: CornerDownLeft,
  },
  success: {
    label: 'Ийгиликтүү',
    colorClass: 'text-emerald-600 dark:text-emerald-400',
    Icon: CheckCircle2,
  },
  error: {
    label: 'Ката',
    colorClass: 'text-red-600 dark:text-red-400',
    Icon: XCircle,
  },
  stopped: {
    label: 'Токтотулду',
    colorClass: 'text-amber-600 dark:text-amber-400',
    Icon: AlertCircle,
  },
};

export function ConsolePanel({
  entries,
  status,
  inputPrompt,
  lastRunInfo,
  onSubmitInput,
  onClear,
  onStop,
  onJumpToLine,
}: ConsolePanelProps) {
  const [inputValue, setInputValue] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [entries, status, inputPrompt]);

  useEffect(() => {
    if (status === 'waiting_input' && inputRef.current) {
      inputRef.current.focus();
    }
  }, [status]);

  const meta = STATUS_META[status];
  const StatusIcon = meta.Icon;
  const isSpinning = status === 'running' || status === 'loading_runtime';
  const isRunning = isSpinning || status === 'waiting_input';

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const val = inputValue;
      setInputValue('');
      onSubmitInput(val);
    }
  };

  return (
    <section
      className="h-full flex flex-col bg-slate-50 dark:bg-[#0D1117] border-t border-slate-200 dark:border-slate-800"
      aria-label="Консоль панели"
    >
      {/* Header */}
      <div className="h-9 px-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#161B22] shrink-0">
        <div className="flex items-center gap-3 text-xs">
          <span className="font-semibold text-slate-800 dark:text-slate-200">Консоль</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className={`inline-flex items-center gap-1.5 font-medium ${meta.colorClass}`}>
            <StatusIcon className={`w-3.5 h-3.5 ${isSpinning ? 'animate-spin' : ''}`} />
            <span>{meta.label}</span>
          </span>
          {lastRunInfo && !isRunning && (
            <>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                ·
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                Код: {lastRunInfo.exitCode} · {lastRunInfo.durationMs} мс
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {isRunning && (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium bg-red-600 hover:bg-red-700 text-white transition-colors"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>Токтотуу</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1 px-2 py-1 rounded text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors"
          >
            <Trash2 className="w-3 h-3" />
            <span>Тазалоо</span>
          </button>
        </div>
      </div>

      {/* Output stream */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-3 font-mono text-[13px] leading-relaxed space-y-1 select-text"
      >
        {entries.length === 0 && status !== 'waiting_input' ? (
          <div className="text-xs text-slate-400 dark:text-slate-500">
            Программанын жыйынтыгы ушул жерде көрсөтүлөт. Иштетүү үчүн «Иштетүү» баскычын же F5 басыңыз.
          </div>
        ) : (
          entries.map((entry) => {
            if (entry.type === 'stderr') {
              return (
                <div
                  key={entry.id}
                  className="text-red-600 dark:text-red-400 whitespace-pre-wrap break-words"
                >
                  <div>{entry.text}</div>
                  {entry.line !== undefined && (
                    <button
                      type="button"
                      onClick={() => onJumpToLine(entry.line!)}
                      className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium underline underline-offset-2 text-red-700 dark:text-red-300 hover:text-red-900 dark:hover:text-red-100"
                    >
                      Сап {entry.line} → Ката сапка өтүү
                    </button>
                  )}
                </div>
              );
            }

            if (entry.type === 'input_echo') {
              return (
                <div
                  key={entry.id}
                  className="text-blue-600 dark:text-blue-400 whitespace-pre-wrap break-words"
                >
                  {entry.text}
                </div>
              );
            }

            if (entry.type === 'system' || entry.type === 'info') {
              return (
                <div
                  key={entry.id}
                  className="text-xs text-slate-500 dark:text-slate-400 whitespace-pre-wrap break-words"
                >
                  {entry.text}
                </div>
              );
            }

            return (
              <div
                key={entry.id}
                className="text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words"
              >
                {entry.text}
              </div>
            );
          })
        )}

        {/* Interactive stdin input bar */}
        {status === 'waiting_input' && (
          <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            {inputPrompt && (
              <span className="text-slate-700 dark:text-slate-200 whitespace-pre">
                {inputPrompt}
              </span>
            )}
            <div className="flex-1 flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Маанини жазып Enter басыңыз..."
                className="flex-1 px-2.5 py-1 rounded border border-blue-500 bg-white dark:bg-[#161B22] text-slate-900 dark:text-white font-mono text-[13px] outline-none focus:ring-2 focus:ring-blue-500/30"
              />
              <button
                type="button"
                onClick={() => {
                  const val = inputValue;
                  setInputValue('');
                  onSubmitInput(val);
                }}
                className="px-3 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-sans font-medium whitespace-nowrap"
              >
                Киргизүү
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
