interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  globals: {
    set: (key: string, value: unknown) => void;
    get: (key: string) => unknown;
    delete: (key: string) => void;
  };
  FS: {
    mkdirTree: (path: string) => void;
    readdir: (path: string) => string[];
  };
  version?: string;
}

type WorkerRequest =
  | { type: 'init' }
  | {
      type: 'run_interactive';
      runId: string;
      code: string;
      inputs: string[];
      suppressBeforeInputIndex: number;
    }
  | {
      type: 'run_batch_test';
      runId: string;
      code: string;
      stdinInput: string;
    };

let pyodide: PyodideInstance | null = null;
let initPromise: Promise<PyodideInstance> | null = null;

const PYODIDE_INDEX_URL = 'https://cdn.jsdelivr.net/pyodide/v0.27.4/full/';

async function ensurePyodide(): Promise<PyodideInstance> {
  if (pyodide) return pyodide;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    self.postMessage({ type: 'runtime_loading' });
    const pyodideModule = (await import(
      /* @vite-ignore */ `${PYODIDE_INDEX_URL}pyodide.mjs`
    )) as {
      loadPyodide: (options: { indexURL: string }) => Promise<PyodideInstance>;
    };

    const instance = await pyodideModule.loadPyodide({
      indexURL: PYODIDE_INDEX_URL,
    });

    try {
      instance.FS.mkdirTree('/workspace');
    } catch {
      // Ignore if already exists
    }

    await instance.runPythonAsync(`
import sys
import os
import builtins
import traceback
import importlib.abc

class _EduNeedInput(BaseException):
    def __init__(self, prompt=""):
        self.prompt = prompt

class _EduDesktopOnlyGuiFinder(importlib.abc.MetaPathFinder):
    def find_spec(self, fullname, path, target=None):
        top = fullname.split('.')[0]
        if top in ('turtle', 'tkinter', '_tkinter'):
            raise ImportError(
                f"Веб-прототипте (Pyodide) '{top}' графикалык модулу колдоолбойт. "
                "Бул модуль Windows Desktop версиясында (Electron + CPython Tcl/Tk) иштейт."
            )
        return None

if not any(isinstance(f, _EduDesktopOnlyGuiFinder) for f in sys.meta_path):
    sys.meta_path.insert(0, _EduDesktopOnlyGuiFinder())
`);

    pyodide = instance;
    self.postMessage({ type: 'runtime_ready', version: instance.version ?? '3.12' });
    return instance;
  })();

  try {
    return await initPromise;
  } catch (err) {
    initPromise = null;
    throw err;
  }
}

function extractLineNumber(tracebackText: string): number | undefined {
  const matches = [...tracebackText.matchAll(/File "<exec>", line (\d+)/g)];
  if (matches.length > 0) {
    const last = matches[matches.length - 1];
    const parsed = Number(last[1]);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data;

  if (msg.type === 'init') {
    try {
      await ensurePyodide();
    } catch (err) {
      self.postMessage({
        type: 'init_error',
        message:
          err instanceof Error
            ? `Python чөйрөсүн жүктөө мүмкүн болгон жок: ${err.message}`
            : 'Python чөйрөсүн жүктөө мүмкүн болгон жок.',
      });
    }
    return;
  }

  if (msg.type === 'run_interactive') {
    const start = performance.now();
    try {
      const py = await ensurePyodide();

      let pendingInputPrompt: string | null = null;

      py.globals.set('__edu_code', msg.code);
      py.globals.set('__edu_inputs', msg.inputs);
      py.globals.set('__edu_suppress_before', msg.suppressBeforeInputIndex);
      py.globals.set('__edu_emit_stdout', (text: string) => {
        self.postMessage({ type: 'stdout', runId: msg.runId, text });
      });
      py.globals.set('__edu_request_input', (promptText: string) => {
        pendingInputPrompt = promptText;
      });

      const runnerResult = await py.runPythonAsync(`
import sys, os, builtins, traceback

class _EduStream:
    def __init__(self, state, emit_fn):
        self.state = state
        self.emit_fn = emit_fn
    def write(self, text):
        if text and self.state['input_idx'] >= self.state['suppress_before']:
            self.emit_fn(str(text))
        return len(text)
    def flush(self):
        pass

def _run_user_code():
    os.makedirs('/workspace', exist_ok=True)
    os.chdir('/workspace')
    inputs_list = list(__edu_inputs)
    state = {'input_idx': 0, 'suppress_before': int(__edu_suppress_before)}

    old_stdout = sys.stdout
    old_stderr = sys.stderr
    old_input = builtins.input

    stdout_stream = _EduStream(state, __edu_emit_stdout)
    stderr_buffer = []

    class _ErrCapture:
        def write(self, text):
            stderr_buffer.append(str(text))
            return len(text)
        def flush(self):
            pass

    def _custom_input(prompt=""):
        idx = state['input_idx']
        if idx < len(inputs_list):
            state['input_idx'] = idx + 1
            return str(inputs_list[idx])
        __edu_request_input("" if prompt is None else str(prompt))
        raise _EduNeedInput("" if prompt is None else str(prompt))

    sys.stdout = stdout_stream
    sys.stderr = _ErrCapture()
    builtins.input = _custom_input

    status = 'ok'
    err_text = ''
    try:
        compiled = compile(__edu_code, '<exec>', 'exec')
        user_ns = {'__name__': '__main__'}
        exec(compiled, user_ns)
    except _EduNeedInput:
        status = 'waiting_input'
    except BaseException as exc:
        status = 'error'
        if isinstance(exc, SyntaxError):
            err_text = ''.join(traceback.format_exception_only(type(exc), exc))
            if exc.lineno is not None:
                err_text = f'  File "<exec>", line {exc.lineno}\\n' + err_text
        else:
            tb_lines = traceback.format_exception(type(exc), exc, exc.__traceback__)
            filtered = [line for line in tb_lines if '_run_user_code' not in line]
            err_text = ''.join(filtered)
    finally:
        sys.stdout = old_stdout
        sys.stderr = old_stderr
        builtins.input = old_input

    return {'status': status, 'stderr': err_text + ''.join(stderr_buffer)}

_res = _run_user_code()
(_res['status'], _res['stderr'])
`);

      const [status, stderrText] = (runnerResult as { toJs?: () => [string, string] }).toJs
        ? (runnerResult as { toJs: () => [string, string] }).toJs()
        : (runnerResult as [string, string]);

      const durationMs = Math.round(performance.now() - start);

      if (status === 'waiting_input') {
        self.postMessage({
          type: 'input_request',
          runId: msg.runId,
          prompt: pendingInputPrompt ?? '',
        });
      } else if (status === 'error') {
        const line = extractLineNumber(stderrText);
        self.postMessage({
          type: 'stderr',
          runId: msg.runId,
          text: stderrText,
          line,
        });
        self.postMessage({
          type: 'complete',
          runId: msg.runId,
          exitCode: 1,
          durationMs,
        });
      } else {
        self.postMessage({
          type: 'complete',
          runId: msg.runId,
          exitCode: 0,
          durationMs,
        });
      }
    } catch (err) {
      self.postMessage({
        type: 'stderr',
        runId: msg.runId,
        text: err instanceof Error ? err.message : 'Белгисиз аткаруу катасы.',
      });
      self.postMessage({
        type: 'complete',
        runId: msg.runId,
        exitCode: 1,
        durationMs: Math.round(performance.now() - start),
      });
    }
    return;
  }

  if (msg.type === 'run_batch_test') {
    const start = performance.now();
    try {
      const py = await ensurePyodide();
      const inputLines =
        msg.stdinInput === '' ? [] : msg.stdinInput.replace(/\r\n/g, '\n').split('\n');

      py.globals.set('__edu_batch_code', msg.code);
      py.globals.set('__edu_batch_inputs', inputLines);
      py.globals.set('__edu_batch_id', msg.runId.replace(/[^a-zA-Z0-9_-]/g, ''));

      const res = await py.runPythonAsync(`
import sys, os, shutil, builtins, traceback

def _run_batch():
    test_dir = f'/tmp_test_{__edu_batch_id}'
    os.makedirs(test_dir, exist_ok=True)
    os.chdir(test_dir)

    inputs_list = list(__edu_batch_inputs)
    state = {'idx': 0}
    out_buf = []
    err_buf = []

    class _Buf:
        def __init__(self, target):
            self.target = target
        def write(self, text):
            self.target.append(str(text))
            return len(text)
        def flush(self):
            pass

    def _batch_input(prompt=""):
        if state['idx'] < len(inputs_list):
            val = inputs_list[state['idx']]
            state['idx'] += 1
            return str(val)
        raise EOFError("Киргизүү маалыматтары түгөндү (EOFError)")

    old_stdout = sys.stdout
    old_stderr = sys.stderr
    old_input = builtins.input

    sys.stdout = _Buf(out_buf)
    sys.stderr = _Buf(err_buf)
    builtins.input = _batch_input

    exit_code = 0
    try:
        compiled = compile(__edu_batch_code, '<exec>', 'exec')
        exec(compiled, {'__name__': '__main__'})
    except BaseException as exc:
        exit_code = 1
        tb_lines = traceback.format_exception(type(exc), exc, exc.__traceback__)
        filtered = [line for line in tb_lines if '_run_batch' not in line]
        err_buf.append(''.join(filtered))
    finally:
        sys.stdout = old_stdout
        sys.stderr = old_stderr
        builtins.input = old_input
        os.chdir('/workspace')
        shutil.rmtree(test_dir, ignore_errors=True)

    return (''.join(out_buf), ''.join(err_buf), exit_code)

_run_batch()
`);

      const [stdout, stderr, exitCode] = (res as { toJs?: () => [string, string, number] }).toJs
        ? (res as { toJs: () => [string, string, number] }).toJs()
        : (res as [string, string, number]);

      self.postMessage({
        type: 'batch_result',
        runId: msg.runId,
        stdout,
        stderr,
        exitCode,
        durationMs: Math.round(performance.now() - start),
      });
    } catch (err) {
      self.postMessage({
        type: 'batch_result',
        runId: msg.runId,
        stdout: '',
        stderr: err instanceof Error ? err.message : 'Тест аткарууда ката кетти.',
        exitCode: 1,
        durationMs: Math.round(performance.now() - start),
      });
    }
  }
};
