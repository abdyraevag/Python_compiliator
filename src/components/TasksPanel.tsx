import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  FileCode2,
  Lightbulb,
  Loader2,
  PanelRightClose,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { AddTaskModal } from './AddTaskModal';
import type { TaskItem, TaskLevel, TaskSuiteResult } from '../types/ide';

interface TasksPanelProps {
  tasks: TaskItem[];
  topics: string[];
  completedTaskIds: string[];
  activeTaskId?: string;
  gradingResult: TaskSuiteResult | null;
  isGrading: boolean;
  isCustomTask: (taskId: string) => boolean;
  onTransferToEditor: (task: TaskItem) => void;
  onCheckTask: (task: TaskItem) => void;
  onAddManualTask: (task: Omit<TaskItem, 'id'> & { id?: string }) => {
    task?: TaskItem;
    errors: string[];
  };
  onImportTasks: (jsonText: string) => { added: number; errors: string[] };
  onDeleteCustomTask: (taskId: string) => void;
  onExportTasks: () => void;
  onCollapsePanel: () => void;
}

const LEVEL_LABELS: Record<TaskLevel, string> = {
  easy: 'Жеңил',
  medium: 'Орточо',
  hard: 'Татаал',
};

const LEVEL_COLOR: Record<TaskLevel, string> = {
  easy: 'text-emerald-600 dark:text-emerald-400',
  medium: 'text-amber-600 dark:text-amber-400',
  hard: 'text-red-600 dark:text-red-400',
};

export function TasksPanel({
  tasks,
  topics,
  completedTaskIds,
  activeTaskId,
  gradingResult,
  isGrading,
  isCustomTask,
  onTransferToEditor,
  onCheckTask,
  onAddManualTask,
  onImportTasks,
  onDeleteCustomTask,
  onExportTasks,
  onCollapsePanel,
}: TasksPanelProps) {
  const [selectedTopic, setSelectedTopic] = useState<string>('Баары');
  const [selectedLevel, setSelectedLevel] = useState<'all' | TaskLevel>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(activeTaskId ?? null);
  const [showHint, setShowHint] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? null,
    [tasks, selectedTaskId]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((t) => {
      if (selectedTopic !== 'Баары' && t.topic !== selectedTopic) return false;
      if (selectedLevel !== 'all' && t.level !== selectedLevel) return false;
      if (q) {
        const hay = `${t.id} ${t.title} ${t.topic} ${t.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, selectedTopic, selectedLevel, searchQuery]);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = onImportTasks(text);
      if (res.added > 0) {
        setImportNotice(`${res.added} тапшырма ийгиликтүү кошулду.`);
      } else {
        setImportNotice(res.errors[0] ?? 'Импорттоодо ката кетти.');
      }
    } catch {
      setImportNotice('Файлды окуу мүмкүн болгон жок.');
    }
  };

  const taskResult =
    selectedTask && gradingResult && gradingResult.taskId === selectedTask.id
      ? gradingResult
      : null;

  return (
    <aside
      className="h-full flex flex-col bg-white dark:bg-[#11161D] select-none"
      aria-label="Тапшырмалар бөлүмү"
    >
      {/* Header */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#161B22] shrink-0">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-semibold text-slate-900 dark:text-white">Тапшырмалар</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
            ·
          </span>
          <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
            {completedTaskIds.length}/{tasks.length} аткарылды
          </span>
        </div>

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            title="Тапшырма кошуу"
            aria-label="Тапшырма кошуу"
            className="p-1.5 rounded text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="JSON файлдан тапшырма импорттоо"
            className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onExportTasks}
            title="Тапшырмаларды JSON экспорттоо"
            className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onCollapsePanel}
            title="Тапшырмалар бөлүмүн жашыруу"
            aria-label="Тапшырмалар бөлүмүн жашыруу"
            className="p-1.5 rounded text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors"
          >
            <PanelRightClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {importNotice && (
        <div className="px-3 py-2 text-xs bg-slate-100 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-slate-700 dark:text-slate-200">
          <span>{importNotice}</span>
          <button
            type="button"
            onClick={() => setImportNotice(null)}
            className="text-[11px] underline shrink-0"
          >
            Жабуу
          </button>
        </div>
      )}

      {selectedTask ? (
        /* Task Card Detail View */
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSelectedTaskId(null);
                setShowHint(false);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Тизмеге кайтуу</span>
            </button>

            <div className="flex items-center gap-2">
              {completedTaskIds.includes(selectedTask.id) && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Аткарылды</span>
                </span>
              )}
              {isCustomTask(selectedTask.id) && (
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedTask.id;
                    setSelectedTaskId(null);
                    onDeleteCustomTask(id);
                  }}
                  title="Бул өздүк тапшырманы өчүрүү"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Өчүрүү</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4 select-text">
            {/* Unboxed Metadata + Title */}
            <div>
              <div className="flex items-center flex-wrap gap-1.5 text-xs text-slate-500 dark:text-slate-400 mb-1">
                <span className="font-mono">{selectedTask.id}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedTask.topic}</span>
                <span aria-hidden="true">·</span>
                <span className={`font-medium ${LEVEL_COLOR[selectedTask.level]}`}>
                  {LEVEL_LABELS[selectedTask.level]}
                </span>
              </div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white leading-snug">
                {selectedTask.title}
              </h2>
            </div>

            {selectedTask.requiresDesktopGui && (
              <div className="p-2.5 rounded border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                Бул тапшырма графикалык терезе (Turtle / Tkinter) ачат. Браузердик веб-прототипте
                кодду окуп жана жазууга болот, бирок графикалык терезе Windows Desktop (CPython)
                версиясында гана иштейт.
              </div>
            )}

            <div className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {selectedTask.description}
            </div>

            {/* Examples */}
            {selectedTask.examples.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Мисалдар
                </div>
                {selectedTask.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-2 gap-2 p-2.5 rounded bg-slate-50 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800 font-mono text-xs"
                  >
                    <div>
                      <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mb-1">
                        Киргизүү:
                      </div>
                      <pre className="whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                        {ex.input || '—'}
                      </pre>
                    </div>
                    <div>
                      <div className="text-[11px] font-sans text-slate-500 dark:text-slate-400 mb-1">
                        Чыгаруу:
                      </div>
                      <pre className="whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200">
                        {ex.output}
                      </pre>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Hints */}
            {selectedTask.hints.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowHint((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>{showHint ? 'Кеңешти жашыруу' : 'Кеңеш көрүү'}</span>
                </button>
                {showHint && (
                  <ul className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {selectedTask.hints.map((hint, idx) => (
                      <li key={idx}>{hint}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {/* Grading Results */}
            {taskResult && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Текшерүү жыйынтыгы
                  </span>
                  {taskResult.totalCount > 0 && (
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        taskResult.allPassed
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      Өттү: {taskResult.passedCount} / {taskResult.totalCount}
                    </span>
                  )}
                </div>

                {taskResult.errorMessage && (
                  <div className="p-2.5 rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                    {taskResult.errorMessage}
                  </div>
                )}

                {taskResult.results.map((r) => (
                  <div
                    key={r.index}
                    className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0D1117] text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-slate-800 dark:text-slate-200">
                        Тест #{r.index}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          r.passed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-600 dark:text-red-400'
                        }`}
                      >
                        {r.passed ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Өттү ({r.durationMs} мс)</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{r.timedOut ? 'Убакыт ашты' : 'Өтпөдү'}</span>
                          </>
                        )}
                      </span>
                    </div>

                    {!r.passed && (
                      <div className="font-mono text-[11px] space-y-1 pt-1 border-t border-slate-200 dark:border-slate-800">
                        <div>
                          <span className="text-slate-500">Киргизүү: </span>
                          <span className="text-slate-800 dark:text-slate-200">
                            {r.input ? r.input.replace(/\n/g, ' ↵ ') : '—'}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Күтүлгөн: </span>
                          <span className="text-emerald-600 dark:text-emerald-400">
                            {r.expected}
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-500">Чыкканы: </span>
                          <span className="text-red-600 dark:text-red-400">
                            {r.actual || '(бош)'}
                          </span>
                        </div>
                        {r.stderr && (
                          <pre className="text-red-600 dark:text-red-400 whitespace-pre-wrap break-words pt-1">
                            {r.stderr}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card Actions Footer */}
          <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161B22] flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onTransferToEditor(selectedTask)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Редакторго өткөрүү</span>
            </button>

            <button
              type="button"
              onClick={() => onCheckTask(selectedTask)}
              disabled={isGrading}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-700 disabled:bg-blue-600/50 text-white transition-colors whitespace-nowrap"
            >
              {isGrading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Текшерилүүдө...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Текшерүү</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        /* Tasks Filter & List View */
        <div className="flex-1 flex flex-col overflow-hidden">
          <div className="p-3 space-y-2.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Тапшырма издөө..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-500"
              />
            </div>

            {/* Topic select */}
            <select
              aria-label="Теманы тандоо"
              value={selectedTopic}
              onChange={(e) => setSelectedTopic(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
            >
              <option value="Баары">Бардык темалар ({tasks.length})</option>
              {topics.map((topic) => (
                <option key={topic} value={topic}>
                  {topic}
                </option>
              ))}
            </select>

            {/* Level segmented buttons */}
            <div className="grid grid-cols-4 gap-1 p-0.5 rounded bg-slate-100 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800">
              {(['all', 'easy', 'medium', 'hard'] as const).map((lvl) => {
                const label = lvl === 'all' ? 'Баары' : LEVEL_LABELS[lvl];
                const active = selectedLevel === lvl;
                const isAll = lvl === 'all';
                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setSelectedLevel(lvl)}
                    className={`py-1 px-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                      isAll
                        ? active
                          ? 'bg-blue-600 text-white shadow-xs font-semibold'
                          : 'bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-200/80 dark:hover:bg-blue-900/60 font-semibold'
                        : active
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Task rows */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
            {filteredTasks.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Тандалган чыпка боюнча тапшырма табылган жок.
              </div>
            ) : (
              filteredTasks.map((task) => {
                const done = completedTaskIds.includes(task.id);
                const isLinked = activeTaskId === task.id;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => {
                      setSelectedTaskId(task.id);
                      setShowHint(false);
                    }}
                    className={`w-full px-3 py-2.5 text-left transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                      isLinked ? 'bg-blue-50/70 dark:bg-blue-950/20' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-medium text-slate-900 dark:text-slate-100 leading-snug">
                        {task.title}
                      </span>
                      {done && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-mono">{task.id}</span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">{task.topic}</span>
                      <span aria-hidden="true">·</span>
                      <span className={LEVEL_COLOR[task.level]}>{LEVEL_LABELS[task.level]}</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {showAddModal && (
        <AddTaskModal
          topics={topics}
          onAddManualTask={(taskInput) => {
            const res = onAddManualTask(taskInput);
            if (res.task) {
              setSelectedTaskId(res.task.id);
              setImportNotice(`«${res.task.title}» тапшырмасы кошулду.`);
            }
            return res;
          }}
          onPasteJsonTasks={(jsonText) => {
            const res = onImportTasks(jsonText);
            if (res.added > 0) {
              setImportNotice(`${res.added} тапшырма кошулду.`);
            }
            return res;
          }}
          onClose={() => setShowAddModal(false)}
        />
      )}
    </aside>
  );
}
