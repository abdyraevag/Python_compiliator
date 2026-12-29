import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelRightOpen } from 'lucide-react';
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor';
import { ConsolePanel } from './components/ConsolePanel';
import { HelpRuntimeModal, SettingsModal, UnsavedChangesModal } from './components/Modals';
import { StatusBar } from './components/StatusBar';
import { TabBar } from './components/TabBar';
import { TasksPanel } from './components/TasksPanel';
import { Toolbar } from './components/Toolbar';
import { TopMenuBar } from './components/TopMenuBar';
import { fileService } from './services/fileService';
import { autoGradingService } from './services/gradingService';
import { createPythonExecutionService } from './services/pythonExecutionService';
import {
  RecentFilesStore,
  SessionStore,
  SettingsStore,
  createInitialTab,
} from './services/sessionStorage';
import { taskRepository } from './services/taskRepository';
import type {
  AppSettings,
  ConsoleEntry,
  CursorPosition,
  EditorTab,
  ExecutionStatus,
  RecentFile,
  TaskItem,
  TaskSuiteResult,
} from './types/ide';

function makeEntryId(): string {
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export default function App() {
  const initialSettings = useMemo(() => SettingsStore.load(), []);
  const initialSession = useMemo(() => SessionStore.load(), []);

  const [settings, setSettings] = useState<AppSettings>(initialSettings);
  const [tabs, setTabs] = useState<EditorTab[]>(initialSession.tabs);
  const [activeTabId, setActiveTabId] = useState<string>(initialSession.activeTabId);
  const [nextTabNumber, setNextTabNumber] = useState<number>(initialSession.nextTabNumber);
  const [completedTaskIds, setCompletedTaskIds] = useState<string[]>(
    initialSession.completedTaskIds
  );
  const [consoleHeight, setConsoleHeight] = useState<number>(initialSession.consoleHeight);
  const [tasksPanelWidth, setTasksPanelWidth] = useState<number>(initialSession.tasksPanelWidth);
  const [showConsole, setShowConsole] = useState<boolean>(initialSession.showConsole);
  const [showTasksPanel, setShowTasksPanel] = useState<boolean>(initialSession.showTasksPanel);
  const [lastSavedAt, setLastSavedAt] = useState<number>(initialSession.lastSavedAt);
  const [recoveredBanner, setRecoveredBanner] = useState<boolean>(
    Boolean(initialSession.recoveredFromCrash)
  );

  const [recentFiles, setRecentFiles] = useState<RecentFile[]>(() => RecentFilesStore.load());
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [gradingResult, setGradingResult] = useState<TaskSuiteResult | null>(null);
  const [isGrading, setIsGrading] = useState<boolean>(false);

  const [status, setStatus] = useState<ExecutionStatus>('idle');
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);
  const [inputPrompt, setInputPrompt] = useState<string | null>(null);
  const [lastRunInfo, setLastRunInfo] = useState<{ exitCode: number; durationMs: number } | null>(
    null
  );

  const [pendingCloseTabId, setPendingCloseTabId] = useState<string | null>(null);
  const [showSettingsModal, setShowSettingsModal] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);

  const editorRef = useRef<CodeEditorHandle | null>(null);
  const executionServiceRef = useRef(createPythonExecutionService());
  const resizingRef = useRef<'console' | 'tasks' | null>(null);

  const activeTab = useMemo(
    () => tabs.find((t) => t.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId]
  );

  const runtimeInfo = executionServiceRef.current.getRuntimeInfo();

  // Load tasks repository on mount
  useEffect(() => {
    let active = true;
    void taskRepository.getAllTasks().then((loaded) => {
      if (active) setTasks(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const topics = useMemo(() => taskRepository.getTopics(tasks), [tasks]);

  // Sync theme class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    SettingsStore.save(settings);
  }, [settings]);

  // Collapse tasks panel automatically on narrow viewports
  useEffect(() => {
    if (window.innerWidth < 900) {
      setShowTasksPanel(false);
    }
  }, []);

  // Dispose Python execution worker on unmount
  useEffect(() => {
    const svc = executionServiceRef.current;
    return () => {
      svc.dispose();
    };
  }, []);

  // Autosave session periodically and on changes
  useEffect(() => {
    if (!settings.autoSaveEnabled) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      SessionStore.save({
        tabs,
        activeTabId,
        nextTabNumber,
        completedTaskIds,
        consoleHeight,
        tasksPanelWidth,
        showConsole,
        showTasksPanel,
        lastSavedAt: now,
      });
      setLastSavedAt(now);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [
    tabs,
    activeTabId,
    nextTabNumber,
    completedTaskIds,
    consoleHeight,
    tasksPanelWidth,
    showConsole,
    showTasksPanel,
    settings.autoSaveEnabled,
  ]);

  // Warn if closing with unsaved changes; mark clean close otherwise
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      const hasDirty = tabs.some((t) => t.code !== t.savedCode);
      if (hasDirty) {
        e.preventDefault();
        e.returnValue = '';
      } else {
        SessionStore.markSessionClosedCleanly();
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [tabs]);

  // Drag-resize handlers for console height and tasks panel width
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (resizingRef.current === 'console') {
        const nextHeight = Math.min(Math.max(120, window.innerHeight - e.clientY - 28), 520);
        setConsoleHeight(nextHeight);
      } else if (resizingRef.current === 'tasks') {
        const nextWidth = Math.min(Math.max(280, window.innerWidth - e.clientX), 620);
        setTasksPanelWidth(nextWidth);
      }
    };
    const handleMouseUp = () => {
      resizingRef.current = null;
      document.body.style.cursor = '';
    };
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const appendStdout = useCallback((chunk: string) => {
    setConsoleEntries((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.type === 'stdout' && !last.text.endsWith('\n')) {
        return [...prev.slice(0, -1), { ...last, text: last.text + chunk }];
      }
      return [...prev, { id: makeEntryId(), type: 'stdout', text: chunk, timestamp: Date.now() }];
    });
  }, []);

  const appendStderr = useCallback((text: string, line?: number) => {
    setConsoleEntries((prev) => [
      ...prev,
      { id: makeEntryId(), type: 'stderr', text, line, timestamp: Date.now() },
    ]);
  }, []);

  const handleNewTab = useCallback(() => {
    const created = createInitialTab(nextTabNumber);
    setTabs((prev) => [...prev, created]);
    setActiveTabId(created.id);
    setNextTabNumber((n) => n + 1);
  }, [nextTabNumber]);

  const handleOpenFile = useCallback(async () => {
    const result = await fileService.openFile();
    if (result.canceled || result.content === undefined) return;

    const cleanTitle = result.fileName.replace(/\.py$/i, '') || `Программа ${nextTabNumber}`;
    const newTab: EditorTab = {
      id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      number: nextTabNumber,
      title: cleanTitle,
      code: result.content,
      savedCode: result.content,
      filePath: result.filePath,
      cursor: { line: 1, col: 1 },
    };

    setTabs((prev) => [...prev, newTab]);
    setActiveTabId(newTab.id);
    setNextTabNumber((n) => n + 1);
    setRecentFiles(
      RecentFilesStore.add({
        name: result.fileName,
        filePath: result.filePath,
        content: result.content,
        openedAt: Date.now(),
      })
    );
  }, [nextTabNumber]);

  const handleOpenRecentFile = useCallback(
    (rf: RecentFile) => {
      const existing = tabs.find(
        (t) => t.filePath && rf.filePath && t.filePath === rf.filePath
      );
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }
      const cleanTitle = rf.name.replace(/\.py$/i, '') || `Программа ${nextTabNumber}`;
      const newTab: EditorTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        number: nextTabNumber,
        title: cleanTitle,
        code: rf.content,
        savedCode: rf.content,
        filePath: rf.filePath,
        cursor: { line: 1, col: 1 },
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      setNextTabNumber((n) => n + 1);
    },
    [nextTabNumber, tabs]
  );

  const saveTabById = useCallback(
    async (tabId: string, forceSaveAs = false): Promise<boolean> => {
      const target = tabs.find((t) => t.id === tabId);
      if (!target) return false;

      const defaultName = target.title.toLowerCase().endsWith('.py')
        ? target.title
        : `${target.title}.py`;

      const res = forceSaveAs
        ? await fileService.saveFileAs(defaultName, target.code)
        : await fileService.saveFile(target.filePath, defaultName, target.code);

      if (res.canceled) return false;

      const cleanTitle = res.fileName.replace(/\.py$/i, '') || target.title;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === tabId
            ? {
                ...t,
                title: cleanTitle,
                filePath: res.filePath,
                savedCode: target.code,
              }
            : t
        )
      );
      setRecentFiles(
        RecentFilesStore.add({
          name: res.fileName,
          filePath: res.filePath,
          content: target.code,
          openedAt: Date.now(),
        })
      );
      return true;
    },
    [tabs]
  );

  const actuallyCloseTab = useCallback(
    (tabId: string) => {
      setTabs((prev) => {
        const remaining = prev.filter((t) => t.id !== tabId);
        if (remaining.length === 0) {
          const fallback = createInitialTab(nextTabNumber);
          setNextTabNumber((n) => n + 1);
          setActiveTabId(fallback.id);
          return [fallback];
        }
        if (activeTabId === tabId) {
          const closedIdx = prev.findIndex((t) => t.id === tabId);
          const nextActive = remaining[Math.max(0, closedIdx - 1)] ?? remaining[0];
          setActiveTabId(nextActive.id);
        }
        return remaining;
      });
    },
    [activeTabId, nextTabNumber]
  );

  const handleRequestCloseTab = useCallback(
    (tabId: string) => {
      const target = tabs.find((t) => t.id === tabId);
      if (!target) return;
      if (target.code !== target.savedCode) {
        setPendingCloseTabId(tabId);
      } else {
        actuallyCloseTab(tabId);
      }
    },
    [actuallyCloseTab, tabs]
  );

  const handleRenameTab = useCallback((tabId: string, newTitle: string) => {
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, title: newTitle } : t)));
  }, []);

  const handleCodeChange = useCallback(
    (value: string) => {
      setTabs((prev) =>
        prev.map((t) => (t.id === activeTab.id ? { ...t, code: value } : t))
      );
    },
    [activeTab.id]
  );

  const handleCursorChange = useCallback(
    (cursor: CursorPosition) => {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTab.id &&
          (t.cursor.line !== cursor.line || t.cursor.col !== cursor.col)
            ? { ...t, cursor }
            : t
        )
      );
    },
    [activeTab.id]
  );

  const handleRun = useCallback(() => {
    if (!activeTab) return;
    setShowConsole(true);
    setInputPrompt(null);
    setLastRunInfo(null);
    setConsoleEntries([
      {
        id: makeEntryId(),
        type: 'system',
        text: `▶ Иштетилүүдө: ${activeTab.title}`,
        timestamp: Date.now(),
      },
    ]);

    void executionServiceRef.current.run(activeTab.code, settings.timeoutMs, {
      onStatusChange: (nextStatus) => {
        setStatus(nextStatus);
        if (nextStatus !== 'waiting_input') {
          setInputPrompt(null);
        }
      },
      onStdout: (chunk) => {
        appendStdout(chunk);
      },
      onStderr: (errText, line) => {
        appendStderr(errText, line);
      },
      onInputRequest: (prompt) => {
        setInputPrompt(prompt);
      },
      onComplete: (res) => {
        setInputPrompt(null);
        setLastRunInfo({ exitCode: res.exitCode, durationMs: res.durationMs });
      },
    });
  }, [activeTab, appendStderr, appendStdout, settings.timeoutMs]);

  const handleStop = useCallback(() => {
    executionServiceRef.current.stop();
    setInputPrompt(null);
    setConsoleEntries((prev) => [
      ...prev,
      {
        id: makeEntryId(),
        type: 'system',
        text: '■ Аткаруу колдонуучу тарабынан токтотулду.',
        timestamp: Date.now(),
      },
    ]);
  }, []);

  const handleSubmitInput = useCallback(
    (value: string) => {
      const prefix = inputPrompt ? `${inputPrompt}` : '';
      setConsoleEntries((prev) => [
        ...prev,
        {
          id: makeEntryId(),
          type: 'input_echo',
          text: `${prefix}${value}`,
          timestamp: Date.now(),
        },
      ]);
      setInputPrompt(null);
      executionServiceRef.current.submitInput(value);
    },
    [inputPrompt]
  );

  const handleClearConsole = useCallback(() => {
    setConsoleEntries([]);
    setLastRunInfo(null);
    if (status === 'success' || status === 'error' || status === 'stopped') {
      setStatus('idle');
    }
  }, [status]);

  const handleTransferTaskToEditor = useCallback(
    (task: TaskItem) => {
      const existing = tabs.find((t) => t.taskId === task.id);
      if (existing) {
        setActiveTabId(existing.id);
        return;
      }

      const rawLines = (task.starterCode || '')
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map((line) => line.replace(/\s+$/, ''))
        .filter((line) => {
          const trimmed = line.trim();
          return trimmed.length > 0 && !trimmed.startsWith('#');
        });

      // Keep at most 2 starter code lines (and fewer if the full solution is only 1-2 lines)
      const maxLines = rawLines.length <= 2 ? Math.max(0, rawLines.length - 1) : 2;
      const keptLines = rawLines.slice(0, maxLines);

      const parts: string[] = [`# Тапшырма: ${task.id} — ${task.title}`];
      if (keptLines.length > 0) {
        parts.push(...keptLines);
        const lastKept = keptLines[keptLines.length - 1];
        if (lastKept.trimEnd().endsWith(':')) {
          const indent = lastKept.match(/^\s*/)?.[0] ?? '';
          parts.push(`${indent}    # Бул блоктун кодун өзүңүз улантып жазыңыз`);
        }
      }
      if (task.hints && task.hints.length > 0) {
        for (const hint of task.hints.slice(0, 2)) {
          parts.push(`# Кеңеш: ${hint}`);
        }
      }
      parts.push('# Калган кодун өзүңүз ойлонуп, улантып жазыңыз:');
      parts.push('');
      const code = parts.join('\n');

      const newTab: EditorTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        number: nextTabNumber,
        title: task.title,
        code,
        savedCode: code,
        filePath: null,
        cursor: { line: 1, col: 1 },
        taskId: task.id,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      setNextTabNumber((n) => n + 1);
    },
    [nextTabNumber, tabs]
  );

  const handleCheckTask = useCallback(
    async (task: TaskItem) => {
      const linkedTab = tabs.find((t) => t.taskId === task.id) ?? activeTab;
      if (!linkedTab) return;

      setIsGrading(true);
      setGradingResult(null);

      const suiteResult = await autoGradingService.gradeTask(
        task,
        linkedTab.code,
        executionServiceRef.current,
        5000
      );

      setGradingResult(suiteResult);
      setIsGrading(false);

      if (suiteResult.allPassed) {
        setCompletedTaskIds((prev) => (prev.includes(task.id) ? prev : [...prev, task.id]));
      }
    },
    [activeTab, tabs]
  );

  const handleImportTasks = useCallback((jsonText: string) => {
    const res = taskRepository.importFromJsonString(jsonText);
    if (res.added > 0) {
      void taskRepository.getAllTasks().then(setTasks);
    }
    return res;
  }, []);

  const handleAddManualTask = useCallback(
    (taskInput: Omit<TaskItem, 'id'> & { id?: string }) => {
      const res = taskRepository.addCustomTask(taskInput);
      if (res.task) {
        void taskRepository.getAllTasks().then(setTasks);
      }
      return res;
    },
    []
  );

  const handleDeleteCustomTask = useCallback((taskId: string) => {
    if (taskRepository.deleteCustomTask(taskId)) {
      void taskRepository.getAllTasks().then(setTasks);
    }
  }, []);

  const handleExportTasks = useCallback(() => {
    const json = taskRepository.exportToJsonString(tasks);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'python_edu_tasks.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [tasks]);

  const handleResetSession = useCallback(() => {
    SessionStore.clearAll();
    const fresh = createInitialTab(1);
    setTabs([fresh]);
    setActiveTabId(fresh.id);
    setNextTabNumber(2);
    setCompletedTaskIds([]);
    setRecentFiles([]);
    setGradingResult(null);
    setConsoleEntries([]);
    setShowSettingsModal(false);
  }, []);

  const canDownloadPortable =
    runtimeInfo.environment === 'web-pyodide' &&
    typeof window !== 'undefined' &&
    window.location.protocol !== 'file:';

  const handleDownloadPortable = useCallback(() => {
    const link = document.createElement('a');
    link.href = './Python_EDU_IDE_Portable.html';
    link.download = 'Python_EDU_IDE_Portable.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  // Global keyboard shortcuts (Ctrl+N, Ctrl+O, Ctrl+S, Ctrl+Shift+S, F5)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const isMod = e.ctrlKey || e.metaKey;
      if (isMod && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewTab();
      } else if (isMod && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        void handleOpenFile();
      } else if (isMod && e.shiftKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeTab) void saveTabById(activeTab.id, true);
      } else if (isMod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (activeTab) void saveTabById(activeTab.id, false);
      } else if (e.key === 'F5') {
        e.preventDefault();
        handleRun();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, handleNewTab, handleOpenFile, handleRun, saveTabById]);

  const pendingCloseTab = pendingCloseTabId
    ? tabs.find((t) => t.id === pendingCloseTabId) ?? null
    : null;

  return (
    <div className="h-screen w-screen flex flex-col overflow-hidden bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100">
      <TopMenuBar
        theme={settings.theme}
        showConsole={showConsole}
        showTasksPanel={showTasksPanel}
        recentFiles={recentFiles}
        onNewFile={handleNewTab}
        onOpenFile={() => void handleOpenFile()}
        onOpenRecentFile={handleOpenRecentFile}
        onSaveFile={() => activeTab && void saveTabById(activeTab.id, false)}
        onSaveAsFile={() => activeTab && void saveTabById(activeTab.id, true)}
        onUndo={() => editorRef.current?.undo()}
        onRedo={() => editorRef.current?.redo()}
        onFindReplace={() => editorRef.current?.openSearch()}
        onToggleConsole={() => setShowConsole((v) => !v)}
        onToggleTasksPanel={() => setShowTasksPanel((v) => !v)}
        onToggleTheme={() =>
          setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
        }
        onOpenSettings={() => setShowSettingsModal(true)}
        onOpenHelp={() => setShowHelpModal(true)}
        onDownloadPortable={canDownloadPortable ? handleDownloadPortable : undefined}
      />

      {recoveredBanner && (
        <div className="px-3 py-1.5 text-xs bg-blue-50 dark:bg-blue-950/40 border-b border-blue-200 dark:border-blue-800 text-blue-800 dark:text-blue-200 flex items-center justify-between">
          <span>
            Күтүүсүз жабылуудан кийин мурунку сессиядагы сакталбаган коддор калыбына келтирилди.
          </span>
          <button
            type="button"
            onClick={() => setRecoveredBanner(false)}
            className="text-[11px] font-medium underline"
          >
            Түшүнүктүү
          </button>
        </div>
      )}

      {/* Main Separated Regions: Code Workspace vs Tasks Region */}
      <main className="flex-1 flex min-h-0 overflow-hidden p-2 gap-1.5 bg-slate-200/80 dark:bg-[#070A0F]">
        {/* Left Region: Editor Toolbar + Tabs + Code Editor + Console */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1117] overflow-hidden">
          <Toolbar
            theme={settings.theme}
            status={status}
            showConsole={showConsole}
            onNewFile={handleNewTab}
            onOpenFile={() => void handleOpenFile()}
            onSaveFile={() => activeTab && void saveTabById(activeTab.id, false)}
            onSaveAsFile={() => activeTab && void saveTabById(activeTab.id, true)}
            onRun={handleRun}
            onStop={handleStop}
            onToggleTheme={() =>
              setSettings((s) => ({ ...s, theme: s.theme === 'dark' ? 'light' : 'dark' }))
            }
            onToggleConsole={() => setShowConsole((v) => !v)}
          />

          <TabBar
            tabs={tabs}
            activeTabId={activeTab.id}
            onSelectTab={setActiveTabId}
            onNewTab={handleNewTab}
            onCloseTab={handleRequestCloseTab}
            onRenameTab={handleRenameTab}
          />

          <div className="flex-1 min-h-0 overflow-hidden">
            <CodeEditor
              ref={editorRef}
              tabId={activeTab.id}
              code={activeTab.code}
              theme={settings.theme}
              fontSize={settings.fontSize}
              initialCursor={activeTab.cursor}
              onChange={handleCodeChange}
              onCursorChange={handleCursorChange}
              onRunShortcut={handleRun}
            />
          </div>

          {showConsole && (
            <>
              <div
                role="separator"
                aria-orientation="horizontal"
                aria-label="Консолдун бийиктигин өзгөртүү"
                onMouseDown={() => {
                  resizingRef.current = 'console';
                  document.body.style.cursor = 'row-resize';
                }}
                className="h-1.5 w-full cursor-row-resize bg-transparent hover:bg-blue-500/40 transition-colors shrink-0"
              />
              <div style={{ height: consoleHeight }} className="shrink-0 min-h-[120px]">
                <ConsolePanel
                  entries={consoleEntries}
                  status={status}
                  inputPrompt={inputPrompt}
                  lastRunInfo={lastRunInfo}
                  onSubmitInput={handleSubmitInput}
                  onClear={handleClearConsole}
                  onStop={handleStop}
                  onJumpToLine={(line) => editorRef.current?.jumpToLine(line)}
                />
              </div>
            </>
          )}
        </div>

        {/* Right Independent Region: Tasks Section */}
        {showTasksPanel ? (
          <>
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Тапшырмалар бөлүмүнүн туурасын өзгөртүү"
              onMouseDown={() => {
                resizingRef.current = 'tasks';
                document.body.style.cursor = 'col-resize';
              }}
              className="w-1.5 h-full cursor-col-resize rounded hover:bg-blue-500/40 transition-colors shrink-0"
            />
            <div
              style={{ width: tasksPanelWidth }}
              className="shrink-0 min-w-[280px] max-w-[90vw] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161D] overflow-hidden"
            >
              <TasksPanel
                tasks={tasks}
                topics={topics}
                completedTaskIds={completedTaskIds}
                activeTaskId={activeTab?.taskId}
                gradingResult={gradingResult}
                isGrading={isGrading}
                isCustomTask={(taskId) => taskRepository.isCustomTask(taskId)}
                onTransferToEditor={handleTransferTaskToEditor}
                onCheckTask={(task) => void handleCheckTask(task)}
                onAddManualTask={handleAddManualTask}
                onImportTasks={handleImportTasks}
                onDeleteCustomTask={handleDeleteCustomTask}
                onExportTasks={handleExportTasks}
                onCollapsePanel={() => setShowTasksPanel(false)}
              />
            </div>
          </>
        ) : (
          <div className="shrink-0 flex flex-col">
            <button
              type="button"
              onClick={() => setShowTasksPanel(true)}
              title="Тапшырмалар бөлүмүн ачуу"
              className="h-full px-2 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#11161D] hover:bg-slate-50 dark:hover:bg-[#161B22] text-slate-600 dark:text-slate-300 flex flex-col items-center gap-2 transition-colors"
            >
              <PanelRightOpen className="w-4 h-4 shrink-0" />
              <span
                className="text-xs font-medium tracking-wide"
                style={{ writingMode: 'vertical-rl' }}
              >
                Тапшырмалар
              </span>
            </button>
          </div>
        )}
      </main>

      <StatusBar
        runtimeInfo={runtimeInfo}
        cursor={activeTab.cursor}
        status={status}
        lastSavedAt={lastSavedAt}
        autoSaveEnabled={settings.autoSaveEnabled}
      />

      {pendingCloseTab && (
        <UnsavedChangesModal
          tabTitle={pendingCloseTab.title}
          onCancel={() => setPendingCloseTabId(null)}
          onDontSave={() => {
            const id = pendingCloseTab.id;
            setPendingCloseTabId(null);
            actuallyCloseTab(id);
          }}
          onSave={async () => {
            const id = pendingCloseTab.id;
            const saved = await saveTabById(id, false);
            if (saved) {
              setPendingCloseTabId(null);
              actuallyCloseTab(id);
            }
          }}
        />
      )}

      {showSettingsModal && (
        <SettingsModal
          settings={settings}
          onUpdate={setSettings}
          onResetSession={handleResetSession}
          onClose={() => setShowSettingsModal(false)}
        />
      )}

      {showHelpModal && (
        <HelpRuntimeModal
          runtimeInfo={runtimeInfo}
          onDownloadPortable={canDownloadPortable ? handleDownloadPortable : undefined}
          onClose={() => setShowHelpModal(false)}
        />
      )}
    </div>
  );
}
