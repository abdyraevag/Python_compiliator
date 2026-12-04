import type {
  BatchRunResult,
  ExecutionCallbacks,
  PythonExecutionService,
  RuntimeInfo,
} from '../types/ide';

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

class PyodideExecutionService implements PythonExecutionService {
  private worker: Worker | null = null;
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

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL('../workers/pyodideWorker.ts', import.meta.url), {
      type: 'module',
    });

    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      this.handleWorkerMessage(event.data);
    };

    worker.onerror = (err) => {
      if (this.activeCallbacks && this.activeRunId) {
        this.clearTimeoutTimer();
        this.activeCallbacks.onStderr(`Worker катасы: ${err.message || 'Белгисиз ката'}`);
        this.activeCallbacks.onStatusChange('error');
        this.activeCallbacks.onComplete({
          exitCode: 1,
          durationMs: Math.round(performance.now() - this.runStartedAt),
        });
        this.resetInteractiveState();
      }
    };

    this.worker = worker;
    return worker;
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
      this.terminateAndRespawn();
      cb.onStderr(
        `\nАткаруу убактысы ашты (${Math.round(timeoutMs / 1000)} сек). Чексиз цикл болушу мүмкүн — процесс токтотулду.`
      );
      cb.onStatusChange('stopped');
      cb.onComplete({ exitCode: 124, durationMs, stopped: true });
      this.resetInteractiveState();
    }, timeoutMs);
  }

  private terminateAndRespawn(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.ensureWorker();
  }

  getRuntimeInfo(): RuntimeInfo {
    return {
      environment: 'web-pyodide',
      pythonVersion: this.pythonVersion,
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

    const worker = this.ensureWorker();
    const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

    this.activeRunId = runId;
    this.activeCode = code;
    this.activeTimeoutMs = timeoutMs;
    this.activeInputs = [];
    this.activeCallbacks = callbacks;
    this.runStartedAt = performance.now();

    callbacks.onStatusChange('running');
    this.startTimeoutGuard(runId, timeoutMs);

    worker.postMessage({
      type: 'run_interactive',
      runId,
      code,
      inputs: [],
      suppressBeforeInputIndex: 0,
    });
  }

  submitInput(value: string): void {
    if (!this.activeRunId || !this.activeCallbacks) return;
    const worker = this.ensureWorker();
    const suppressBefore = this.activeInputs.length + 1;
    this.activeInputs = [...this.activeInputs, value];

    const newRunId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    this.activeRunId = newRunId;
    this.activeCallbacks.onStatusChange('running');
    this.startTimeoutGuard(newRunId, this.activeTimeoutMs);

    worker.postMessage({
      type: 'run_interactive',
      runId: newRunId,
      code: this.activeCode,
      inputs: this.activeInputs,
      suppressBeforeInputIndex: suppressBefore,
    });
  }

  stop(): void {
    this.clearTimeoutTimer();
    const cb = this.activeCallbacks;
    const durationMs = this.runStartedAt ? Math.round(performance.now() - this.runStartedAt) : 0;
    this.resetInteractiveState();
    this.terminateAndRespawn();

    if (cb) {
      cb.onStatusChange('stopped');
      cb.onComplete({ exitCode: 130, durationMs, stopped: true });
    }
  }

  async runBatchTest(code: string, stdinInput: string, timeoutMs: number): Promise<BatchRunResult> {
    const worker = this.ensureWorker();
    const runId = `test-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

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
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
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

  async runBatchTest(_code: string, _stdinInput: string, _timeoutMs: number): Promise<BatchRunResult> {
    return {
      stdout: '',
      stderr: 'Desktop batch test runner Electron main процесси аркылуу иштейт.',
      exitCode: 1,
      durationMs: 0,
      timedOut: false,
    };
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
