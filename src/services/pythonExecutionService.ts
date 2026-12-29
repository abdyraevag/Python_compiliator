import type {
  BatchRunResult,
  ExecutionCallbacks,
  PythonExecutionService,
  RuntimeInfo,
} from '../types/ide';
import {
  PYODIDE_CLASSIC_SCRIPT_URL,
  PYODIDE_INDEX_URL,
  PYTHON_BATCH_CODE,
  PYTHON_BOOTSTRAP_CODE,
  PYTHON_INTERACTIVE_CODE,
  createPyodideWorkerScript,
  extractLineNumber,
} from '../workers/pyodideShared';

interface WorkerMessage {
  type:
    | 'runtime_loading'
    | 'runtime_ready'
    | 'init_error'
    | 'stdout'
    | 'stderr'
    | 'input_request'
    | 'complete'
    | 'batch_result';
  runId?: string;
  version?: string;
  message?: string;
  text?: string;
  line?: number;
  prompt?: string;
  exitCode?: number;
  durationMs?: number;
  stdout?: string;
  stderr?: string;
}

interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (key: string, value: unknown) => void;
  };
  FS: {
    mkdirTree: (path: string) => void;
  };
  version?: string;
}

declare global {
  interface Window {
    loadPyodide?: (options: { indexURL: string }) => Promise<PyodideInstance>;
  }
}

class PyodideExecutionService implements PythonExecutionService {
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private useMainThreadFallback = false;
  private mainPyodide: PyodideInstance | null = null;
  private mainInitPromise: Promise<PyodideInstance> | null = null;

  private pythonVersion = '3.12 (Pyodide)';
  private activeRunId: string | null = null;
  private activeCode = '';
  private activeTimeoutMs = 10000;
  private activeInputs: string[] = [];
  private activeCallbacks: ExecutionCallbacks | null = null;
  private timeoutTimer: number | null = null;
  private runStartedAt = 0;

  private batchResolvers = new Map<
    string,
    { resolve: (res: BatchRunResult) => void; timer: number }
  >();

  private ensureWorker(): Worker | null {
    if (this.useMainThreadFallback) return null;
    if (this.worker) return this.worker;

    try {
      if (!this.workerBlobUrl) {
        const blob = new Blob([createPyodideWorkerScript()], {
          type: 'text/javascript',
        });
        this.workerBlobUrl = URL.createObjectURL(blob);
      }

      const worker = new Worker(this.workerBlobUrl);

      worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
        this.handleWorkerMessage(event.data);
      };

      worker.onerror = () => {
        // On file:// or restricted environments where Blob Worker fails,
        // transparently switch to main-thread <script> Pyodide runner.
        const wasRunning = Boolean(this.activeRunId && this.activeCallbacks);
        const savedCode = this.activeCode;
        const savedTimeout = this.activeTimeoutMs;
        const savedCallbacks = this.activeCallbacks;
        const savedInputs = [...this.activeInputs];

        this.destroyWorker();
        this.useMainThreadFallback = true;

        if (wasRunning && savedCallbacks) {
          void this.runOnMainThread(
            this.activeRunId!,
            savedCode,
            savedInputs,
            savedInputs.length,
            savedCallbacks,
            savedTimeout
          );
        }
      };

      this.worker = worker;
      return worker;
    } catch {
      this.useMainThreadFallback = true;
      return null;
    }
  }

  private destroyWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private async loadPyodideScriptTag(): Promise<void> {
    if (typeof window.loadPyodide === 'function') return;
    await new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${PYODIDE_CLASSIC_SCRIPT_URL}"]`
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener(
          'error',
          () => reject(new Error('Pyodide скриптин жүктөө мүмкүн болгон жок.')),
          { once: true }
        );
        return;
      }

      const script = document.createElement('script');
      script.src = PYODIDE_CLASSIC_SCRIPT_URL;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () =>
        reject(
          new Error(
            'Интернет байланышы жок же Pyodide CDN жеткиликсиз. Биринчи жолу иштетүүдө интернет талап кылынат.'
          )
        );
      document.head.appendChild(script);
    });
  }

  private async ensureMainPyodide(callbacks?: ExecutionCallbacks): Promise<PyodideInstance> {
    if (this.mainPyodide) return this.mainPyodide;
    if (this.mainInitPromise) return this.mainInitPromise;

    this.mainInitPromise = (async () => {
      callbacks?.onStatusChange('loading_runtime');
      await this.loadPyodideScriptTag();
      if (typeof window.loadPyodide !== 'function') {
        throw new Error('loadPyodide функциясы табылган жок.');
      }
      const instance = await window.loadPyodide({ indexURL: PYODIDE_INDEX_URL });
      try {
        instance.FS.mkdirTree('/workspace');
      } catch {
        // Ignore if exists
      }
      await instance.runPythonAsync(PYTHON_BOOTSTRAP_CODE);
      this.mainPyodide = instance;
      if (instance.version) {
        this.pythonVersion = `${instance.version} (Pyodide)`;
      }
      return instance;
    })();

    try {
      return await this.mainInitPromise;
    } catch (err) {
      this.mainInitPromise = null;
      throw err;
    }
  }

  private async runOnMainThread(
    runId: string,
    code: string,
    inputs: string[],
    suppressBeforeInputIndex: number,
    callbacks: ExecutionCallbacks,
    _timeoutMs: number
  ): Promise<void> {
    try {
      const py = await this.ensureMainPyodide(callbacks);
      if (this.activeRunId !== runId) return;

      callbacks.onStatusChange('running');

      let pendingInputPrompt: string | null = null;
      py.globals.set('__edu_code', code);
      py.globals.set('__edu_inputs', inputs);
      py.globals.set('__edu_suppress_before', suppressBeforeInputIndex);
      py.globals.set('__edu_emit_stdout', (text: string) => {
        if (this.activeRunId === runId) {
          callbacks.onStdout(text);
        }
      });
      py.globals.set('__edu_request_input', (promptText: string) => {
        pendingInputPrompt = promptText;
      });

      const runnerResult = await py.runPythonAsync(PYTHON_INTERACTIVE_CODE);
      if (this.activeRunId !== runId) return;

      const [status, stderrText] = (runnerResult as { toJs?: () => [string, string] })?.toJs
        ? (runnerResult as { toJs: () => [string, string] }).toJs()
        : (runnerResult as [string, string]);

      const durationMs = Math.round(performance.now() - this.runStartedAt);
      this.clearTimeoutTimer();

      if (status === 'waiting_input') {
        callbacks.onStatusChange('waiting_input');
        callbacks.onInputRequest(pendingInputPrompt ?? '');
      } else if (status === 'error') {
        callbacks.onStderr(stderrText, extractLineNumber(stderrText));
        callbacks.onStatusChange('error');
        callbacks.onComplete({ exitCode: 1, durationMs });
        this.resetInteractiveState();
      } else {
        callbacks.onStatusChange('success');
        callbacks.onComplete({ exitCode: 0, durationMs });
        this.resetInteractiveState();
      }
    } catch (err) {
      if (this.activeRunId !== runId) return;
      this.clearTimeoutTimer();
      callbacks.onStderr(
        err instanceof Error ? err.message : 'Python кодун аткарууда ката кетти.'
      );
      callbacks.onStatusChange('error');
      callbacks.onComplete({
        exitCode: 1,
        durationMs: Math.round(performance.now() - this.runStartedAt),
      });
      this.resetInteractiveState();
    }
  }

  private async runBatchOnMainThread(
    runId: string,
    code: string,
    stdinInput: string
  ): Promise<BatchRunResult> {
    const start = performance.now();
    try {
      const py = await this.ensureMainPyodide();
      const inputLines =
        stdinInput === '' ? [] : stdinInput.replace(/\r\n/g, '\n').split('\n');

      py.globals.set('__edu_batch_code', code);
      py.globals.set('__edu_batch_inputs', inputLines);
      py.globals.set('__edu_batch_id', runId.replace(/[^a-zA-Z0-9_-]/g, ''));

      const res = await py.runPythonAsync(PYTHON_BATCH_CODE);
      const [stdout, stderr, exitCode] = (
        res as { toJs?: () => [string, string, number] }
      )?.toJs
        ? (res as { toJs: () => [string, string, number] }).toJs()
        : (res as [string, string, number]);

      return {
        stdout: stdout ?? '',
        stderr: stderr ?? '',
        exitCode: exitCode ?? 1,
        durationMs: Math.round(performance.now() - start),
        timedOut: false,
      };
    } catch (err) {
      return {
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Тест аткарууда ката кетти.',
        exitCode: 1,
        durationMs: Math.round(performance.now() - start),
        timedOut: false,
      };
    }
  }

  private clearTimeoutTimer(): void {
    if (this.timeoutTimer !== null) {
      window.clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
  }

  private resetInteractiveState(): void {
    this.activeRunId = null;
    this.activeCallbacks = null;
    this.activeCode = '';
    this.activeInputs = [];
  }

  private handleWorkerMessage(msg: WorkerMessage): void {
    if (msg.type === 'runtime_loading') {
      this.activeCallbacks?.onStatusChange('loading_runtime');
      return;
    }

    if (msg.type === 'runtime_ready') {
      if (msg.version) {
        this.pythonVersion = `${msg.version} (Pyodide)`;
      }
      if (this.activeRunId) {
        this.activeCallbacks?.onStatusChange('running');
      }
      return;
    }

    if (msg.type === 'init_error') {
      if (this.activeCallbacks && this.activeRunId) {
        this.clearTimeoutTimer();
        this.activeCallbacks.onStderr(msg.message ?? 'Pyodide жүктөлгөн жок.');
        this.activeCallbacks.onStatusChange('error');
        this.activeCallbacks.onComplete({
          exitCode: 1,
          durationMs: Math.round(performance.now() - this.runStartedAt),
        });
        this.resetInteractiveState();
      }
      return;
    }

    if (msg.type === 'batch_result' && msg.runId) {
      const pending = this.batchResolvers.get(msg.runId);
      if (pending) {
        window.clearTimeout(pending.timer);
        this.batchResolvers.delete(msg.runId);
        pending.resolve({
          stdout: msg.stdout ?? '',
          stderr: msg.stderr ?? '',
          exitCode: msg.exitCode ?? 1,
          durationMs: msg.durationMs ?? 0,
          timedOut: false,
        });
      }
      return;
    }

    if (!msg.runId || msg.runId !== this.activeRunId || !this.activeCallbacks) {
      return;
    }

    if (msg.type === 'stdout' && msg.text !== undefined) {
      this.activeCallbacks.onStdout(msg.text);
      return;
    }

    if (msg.type === 'stderr' && msg.text !== undefined) {
      this.activeCallbacks.onStderr(msg.text, msg.line);
      return;
    }

    if (msg.type === 'input_request') {
      this.clearTimeoutTimer();
      this.activeCallbacks.onStatusChange('waiting_input');
      this.activeCallbacks.onInputRequest(msg.prompt ?? '');
      return;
    }

    if (msg.type === 'complete') {
      this.clearTimeoutTimer();
      const exitCode = msg.exitCode ?? 0;
      const totalDuration = Math.round(performance.now() - this.runStartedAt);
      this.activeCallbacks.onStatusChange(exitCode === 0 ? 'success' : 'error');
      this.activeCallbacks.onComplete({
        exitCode,
        durationMs: totalDuration,
      });
      this.resetInteractiveState();
    }
  }

  private startTimeoutGuard(runId: string, timeoutMs: number): void {
    this.clearTimeoutTimer();
    this.timeoutTimer = window.setTimeout(() => {
      if (this.activeRunId !== runId || !this.activeCallbacks) return;
      const cb = this.activeCallbacks;
      const durationMs = Math.round(performance.now() - this.runStartedAt);
      if (!this.useMainThreadFallback) {
        this.terminateAndRespawn();
      }
      cb.onStderr(
        `\nАткаруу убактысы ашты (${Math.round(timeoutMs / 1000)} сек). Чексиз цикл болушу мүмкүн — процесс токтотулду.`
      );
      cb.onStatusChange('stopped');
      cb.onComplete({ exitCode: 124, durationMs, stopped: true });
      this.resetInteractiveState();
    }, timeoutMs);
  }

  private terminateAndRespawn(): void {
    this.destroyWorker();
    this.ensureWorker();
  }

  getRuntimeInfo(): RuntimeInfo {
    const isFileProtocol =
      typeof window !== 'undefined' && window.location.protocol === 'file:';
    return {
      environment: 'web-pyodide',
      pythonVersion: isFileProtocol ? `${this.pythonVersion} · Көчмө` : this.pythonVersion,
      supportsInteractiveInput: true,
      supportsTurtleGui: false,
      supportsTkinterGui: false,
      isOfflineCapable: false,
    };
  }

  async run(code: string, timeoutMs: number, callbacks: ExecutionCallbacks): Promise<void> {
    if (this.activeRunId) {
      this.stop();
    }

    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    this.activeRunId = runId;
    this.activeCode = code;
    this.activeTimeoutMs = timeoutMs;
    this.activeInputs = [];
    this.activeCallbacks = callbacks;
    this.runStartedAt = performance.now();

    callbacks.onStatusChange('running');

    const worker = this.ensureWorker();
    if (worker) {
      this.startTimeoutGuard(runId, timeoutMs);
      worker.postMessage({
        type: 'run_interactive',
        runId,
        code,
        inputs: [],
        suppressBeforeInputIndex: 0,
      });
    } else {
      await this.runOnMainThread(runId, code, [], 0, callbacks, timeoutMs);
    }
  }

  submitInput(value: string): void {
    if (!this.activeRunId || !this.activeCallbacks) return;
    const suppressBefore = this.activeInputs.length + 1;
    this.activeInputs = [...this.activeInputs, value];

    const newRunId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.activeRunId = newRunId;
    this.activeCallbacks.onStatusChange('running');

    const worker = this.ensureWorker();
    if (worker) {
      this.startTimeoutGuard(newRunId, this.activeTimeoutMs);
      worker.postMessage({
        type: 'run_interactive',
        runId: newRunId,
        code: this.activeCode,
        inputs: this.activeInputs,
        suppressBeforeInputIndex: suppressBefore,
      });
    } else {
      void this.runOnMainThread(
        newRunId,
        this.activeCode,
        this.activeInputs,
        suppressBefore,
        this.activeCallbacks,
        this.activeTimeoutMs
      );
    }
  }

  stop(): void {
    this.clearTimeoutTimer();
    const cb = this.activeCallbacks;
    const durationMs = this.runStartedAt ? Math.round(performance.now() - this.runStartedAt) : 0;
    this.resetInteractiveState();
    if (!this.useMainThreadFallback) {
      this.terminateAndRespawn();
    }

    if (cb) {
      cb.onStatusChange('stopped');
      cb.onComplete({ exitCode: 130, durationMs, stopped: true });
    }
  }

  async runBatchTest(code: string, stdinInput: string, timeoutMs: number): Promise<BatchRunResult> {
    const runId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const worker = this.ensureWorker();

    if (!worker) {
      return this.runBatchOnMainThread(runId, code, stdinInput);
    }

    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.batchResolvers.delete(runId);
        this.terminateAndRespawn();
        resolve({
          stdout: '',
          stderr: `Тест убактысы ашты (${Math.round(timeoutMs / 1000)} сек).`,
          exitCode: 124,
          durationMs: timeoutMs,
          timedOut: true,
        });
      }, timeoutMs);

      this.batchResolvers.set(runId, { resolve, timer });
      worker.postMessage({
        type: 'run_batch_test',
        runId,
        code,
        stdinInput,
      });
    });
  }

  dispose(): void {
    this.clearTimeoutTimer();
    for (const [, entry] of this.batchResolvers) {
      window.clearTimeout(entry.timer);
    }
    this.batchResolvers.clear();
    this.destroyWorker();
    if (this.workerBlobUrl) {
      URL.revokeObjectURL(this.workerBlobUrl);
      this.workerBlobUrl = null;
    }
  }
}

class ElectronExecutionService implements PythonExecutionService {
  private activeRunId: string | null = null;
  private activeCallbacks: ExecutionCallbacks | null = null;
  private unsubscribe: (() => void) | null = null;
  private pythonVersion = 'CPython 3.12 (Desktop)';

  getRuntimeInfo(): RuntimeInfo {
    return {
      environment: 'electron-cpython',
      pythonVersion: this.pythonVersion,
      supportsInteractiveInput: true,
      supportsTurtleGui: true,
      supportsTkinterGui: true,
      isOfflineCapable: true,
    };
  }

  async run(code: string, timeoutMs: number, callbacks: ExecutionCallbacks): Promise<void> {
    if (!window.electronAPI) {
      callbacks.onStderr('Electron IPC байланышы табылган жок.');
      callbacks.onStatusChange('error');
      callbacks.onComplete({ exitCode: 1, durationMs: 0 });
      return;
    }

    if (this.activeRunId) {
      this.stop();
    }

    this.activeCallbacks = callbacks;
    callbacks.onStatusChange('running');

    this.unsubscribe = window.electronAPI.onPythonEvent((ev) => {
      if (ev.runId !== this.activeRunId || !this.activeCallbacks) return;
      if (ev.type === 'stdout' && ev.data) {
        this.activeCallbacks.onStdout(ev.data);
      } else if (ev.type === 'stderr' && ev.data) {
        const match = ev.data.match(/line (\d+)/);
        this.activeCallbacks.onStderr(ev.data, match ? Number(match[1]) : undefined);
      } else if (ev.type === 'input_request') {
        this.activeCallbacks.onStatusChange('waiting_input');
        this.activeCallbacks.onInputRequest(ev.data ?? '');
      } else if (ev.type === 'exit') {
        const codeExit = ev.exitCode ?? 0;
        this.activeCallbacks.onStatusChange(codeExit === 0 ? 'success' : 'error');
        this.activeCallbacks.onComplete({ exitCode: codeExit, durationMs: ev.durationMs ?? 0 });
        this.cleanupListener();
      } else if (ev.type === 'error') {
        this.activeCallbacks.onStderr(ev.data ?? 'CPython катасы');
        this.activeCallbacks.onStatusChange('error');
        this.activeCallbacks.onComplete({ exitCode: 1, durationMs: ev.durationMs ?? 0 });
        this.cleanupListener();
      }
    });

    const { runId } = await window.electronAPI.runPython({ code, timeoutMs });
    this.activeRunId = runId;
  }

  private cleanupListener(): void {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
    }
    this.activeRunId = null;
    this.activeCallbacks = null;
  }

  submitInput(value: string): void {
    if (this.activeRunId && window.electronAPI) {
      this.activeCallbacks?.onStatusChange('running');
      window.electronAPI.sendPythonInput({ runId: this.activeRunId, value });
    }
  }

  stop(): void {
    if (this.activeRunId && window.electronAPI) {
      void window.electronAPI.stopPython({ runId: this.activeRunId });
    }
    if (this.activeCallbacks) {
      this.activeCallbacks.onStatusChange('stopped');
      this.activeCallbacks.onComplete({ exitCode: 130, durationMs: 0, stopped: true });
    }
    this.cleanupListener();
  }

  async runBatchTest(code: string, stdinInput: string, timeoutMs: number): Promise<BatchRunResult> {
    if (!window.electronAPI || typeof window.electronAPI.runBatchTest !== 'function') {
      return {
        stdout: '',
        stderr: 'Electron автотекшерүү IPC байланышы табылган жок.',
        exitCode: 1,
        durationMs: 0,
        timedOut: false,
      };
    }
    return window.electronAPI.runBatchTest({ code, stdinInput, timeoutMs });
  }

  dispose(): void {
    this.stop();
  }
}

export function createPythonExecutionService(): PythonExecutionService {
  if (typeof window !== 'undefined' && window.electronAPI) {
    return new ElectronExecutionService();
  }
  return new PyodideExecutionService();
}
