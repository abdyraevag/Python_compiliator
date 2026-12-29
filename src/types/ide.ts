export type ThemeMode = 'dark' | 'light';

export type ExecutionStatus =
  | 'idle'
  | 'loading_runtime'
  | 'running'
  | 'waiting_input'
  | 'success'
  | 'error'
  | 'stopped';

export type TaskLevel = 'easy' | 'medium' | 'hard';

export interface CursorPosition {
  line: number;
  col: number;
}

export interface EditorTab {
  id: string;
  number: number;
  title: string;
  code: string;
  savedCode: string;
  filePath: string | null;
  cursor: CursorPosition;
  taskId?: string;
}

export interface ConsoleEntry {
  id: string;
  type: 'stdout' | 'stderr' | 'input_echo' | 'system' | 'info';
  text: string;
  line?: number;
  timestamp: number;
}

export interface TaskExample {
  input: string;
  output: string;
}

export interface TaskTestCase {
  input: string;
  expected: string;
}

export interface TaskItem {
  id: string;
  topic: string;
  title: string;
  level: TaskLevel;
  description: string;
  starterCode: string;
  examples: TaskExample[];
  hints: string[];
  tests: TaskTestCase[];
  requiresDesktopGui?: boolean;
}

export interface TaskTestResult {
  index: number;
  input: string;
  expected: string;
  actual: string;
  stderr: string;
  passed: boolean;
  timedOut: boolean;
  durationMs: number;
}

export interface TaskSuiteResult {
  taskId: string;
  passedCount: number;
  totalCount: number;
  allPassed: boolean;
  errorMessage?: string;
  results: TaskTestResult[];
  ranAt: number;
}

export interface RecentFile {
  name: string;
  filePath: string | null;
  content: string;
  openedAt: number;
}

export interface AppSettings {
  theme: ThemeMode;
  fontSize: number;
  timeoutMs: number;
  autoSaveEnabled: boolean;
}

export interface SessionState {
  tabs: EditorTab[];
  activeTabId: string;
  nextTabNumber: number;
  completedTaskIds: string[];
  consoleHeight: number;
  tasksPanelWidth: number;
  showConsole: boolean;
  showTasksPanel: boolean;
  lastSavedAt: number;
  recoveredFromCrash?: boolean;
}

export interface RuntimeInfo {
  environment: 'web-pyodide' | 'electron-cpython';
  pythonVersion: string;
  supportsInteractiveInput: boolean;
  supportsTurtleGui: boolean;
  supportsTkinterGui: boolean;
  isOfflineCapable: boolean;
}

export interface ExecutionCallbacks {
  onStatusChange: (status: ExecutionStatus) => void;
  onStdout: (text: string) => void;
  onStderr: (text: string, line?: number) => void;
  onInputRequest: (prompt: string) => void;
  onComplete: (result: { exitCode: number; durationMs: number; stopped?: boolean }) => void;
}

export interface BatchRunResult {
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
  timedOut: boolean;
}

export interface PythonExecutionService {
  getRuntimeInfo(): RuntimeInfo;
  run(code: string, timeoutMs: number, callbacks: ExecutionCallbacks): Promise<void>;
  submitInput(value: string): void;
  stop(): void;
  runBatchTest(code: string, stdinInput: string, timeoutMs: number): Promise<BatchRunResult>;
  dispose(): void;
}

export interface FileOperationResult {
  canceled: boolean;
  filePath: string | null;
  fileName: string;
  content?: string;
}

export interface FileService {
  isDesktopAvailable(): boolean;
  openFile(): Promise<FileOperationResult>;
  saveFile(filePath: string | null, fileName: string, content: string): Promise<FileOperationResult>;
  saveFileAs(defaultName: string, content: string): Promise<FileOperationResult>;
}

export interface ElectronBridgeAPI {
  openFile: () => Promise<FileOperationResult>;
  saveFile: (payload: { filePath: string | null; fileName: string; content: string }) => Promise<FileOperationResult>;
  saveFileAs: (payload: { defaultName: string; content: string }) => Promise<FileOperationResult>;
  runPython: (payload: { code: string; timeoutMs: number; workingDir?: string }) => Promise<{ runId: string }>;
  runBatchTest: (payload: { code: string; stdinInput: string; timeoutMs: number }) => Promise<BatchRunResult>;
  sendPythonInput: (payload: { runId: string; value: string }) => void;
  stopPython: (payload: { runId: string }) => Promise<void>;
  onPythonEvent: (
    callback: (event: {
      runId: string;
      type: 'stdout' | 'stderr' | 'input_request' | 'exit' | 'error';
      data?: string;
      exitCode?: number;
      durationMs?: number;
    }) => void
  ) => () => void;
  readTaskData: () => Promise<TaskItem[]>;
  getAppInfo: () => Promise<{ version: string; pythonVersion: string; platform: string; userDataPath: string }>;
}

declare global {
  interface Window {
    electronAPI?: ElectronBridgeAPI;
  }
}
