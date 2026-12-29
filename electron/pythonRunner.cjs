const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const INPUT_START_MARKER = '\x1e__EDU_IN_START__\x1e';
const INPUT_END_MARKER = '\x1e__EDU_IN_END__\x1e';

function isGuiCode(code) {
  return /\b(?:import\s+(?:turtle|tkinter)\b|from\s+(?:turtle|tkinter)\s+import\b)/.test(code);
}

function usesInputCall(code) {
  return /\binput\s*\(/.test(code);
}

function killProcessTree(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      spawn('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
      });
    } else {
      child.kill('SIGTERM');
      setTimeout(() => {
        try {
          if (!child.killed) child.kill('SIGKILL');
        } catch {
          // Ignore already exited
        }
      }, 400);
    }
  } catch {
    // Ignore already exited
  }
}

function buildInputAwareLauncher(userScriptPath) {
  const escapedPath = JSON.stringify(userScriptPath);
  const startMarker = JSON.stringify(INPUT_START_MARKER);
  const endMarker = JSON.stringify(INPUT_END_MARKER);
  return `import builtins, sys
_orig_input = builtins.input
def _edu_input(prompt=""):
    sys.stdout.flush()
    p = "" if prompt is None else str(prompt)
    sys.stderr.write(${startMarker} + p + ${endMarker})
    sys.stderr.flush()
    line = sys.stdin.readline()
    if line == "":
        raise EOFError("EOF when reading a line")
    return line.rstrip("\\r\\n")
builtins.input = _edu_input
_edu_path = ${escapedPath}
with open(_edu_path, "r", encoding="utf-8") as _edu_f:
    _edu_src = _edu_f.read()
_edu_globals = {"__name__": "__main__", "__file__": _edu_path}
exec(compile(_edu_src, _edu_path, "exec"), _edu_globals)
`;
}

class PythonRunner {
  constructor() {
    this.processes = new Map();
  }

  resolvePythonBinary() {
    // 1. Packaged portable CPython runtime inside Electron resources
    const bundledWin = path.join(process.resourcesPath || '', 'runtime', 'python', 'python.exe');
    if (fs.existsSync(bundledWin)) return bundledWin;

    const localPortable = path.join(__dirname, '..', 'runtime', 'python', 'python.exe');
    if (fs.existsSync(localPortable)) return localPortable;

    // 2. Fallback to system Python when testing locally
    return process.platform === 'win32' ? 'python' : 'python3';
  }

  buildPythonEnv(pythonBin) {
    const env = {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
    };
    const tclDir = path.join(path.dirname(pythonBin), 'tcl', 'tcl8.6');
    const tkDir = path.join(path.dirname(pythonBin), 'tcl', 'tk8.6');
    if (fs.existsSync(tclDir)) env.TCL_LIBRARY = tclDir;
    if (fs.existsSync(tkDir)) env.TK_LIBRARY = tkDir;
    return env;
  }

  detectPythonVersion() {
    try {
      const bin = this.resolvePythonBinary();
      const out = execFileSync(bin, ['--version'], { encoding: 'utf8', timeout: 3000 }).trim();
      return out || 'CPython 3.x';
    } catch {
      return 'CPython (табылган жок)';
    }
  }

  startTimeout(runId, timeoutMs, onEvent) {
    const entry = this.processes.get(runId);
    if (!entry) return;
    if (entry.timeoutTimer) {
      clearTimeout(entry.timeoutTimer);
      entry.timeoutTimer = null;
    }
    if (!timeoutMs || timeoutMs <= 0 || entry.isGui) return;
    entry.timeoutTimer = setTimeout(() => {
      if (this.processes.has(runId)) {
        this.stop(runId);
        onEvent({
          runId,
          type: 'stderr',
          data: `\nАткаруу убактысы ашты (${Math.round(timeoutMs / 1000)} сек). Процесс токтотулду.`,
        });
      }
    }, timeoutMs);
  }

  pauseTimeout(runId) {
    const entry = this.processes.get(runId);
    if (entry && entry.timeoutTimer) {
      clearTimeout(entry.timeoutTimer);
      entry.timeoutTimer = null;
    }
  }

  run(code, options, onEvent) {
    const runId = `py-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tmpFile = path.join(os.tmpdir(), `edu_${runId}.py`);
    fs.writeFileSync(tmpFile, code, 'utf8');

    const gui = isGuiCode(code);
    const wrapInput = !gui && usesInputCall(code);
    const extraFiles = [];
    let targetScript = tmpFile;

    if (wrapInput) {
      const wrapperFile = path.join(os.tmpdir(), `edu_wrap_${runId}.py`);
      fs.writeFileSync(wrapperFile, buildInputAwareLauncher(tmpFile), 'utf8');
      extraFiles.push(wrapperFile);
      targetScript = wrapperFile;
    }

    const pythonBin = this.resolvePythonBinary();
    const start = Date.now();
    const env = this.buildPythonEnv(pythonBin);
    const timeoutMs =
      typeof options.timeoutMs === 'number' && options.timeoutMs > 0 ? options.timeoutMs : 10000;

    const child = spawn(pythonBin, ['-u', targetScript], {
      cwd: options.workingDir,
      env,
      shell: false,
      windowsHide: false,
    });

    this.processes.set(runId, {
      child,
      tmpFile,
      extraFiles,
      timeoutTimer: null,
      timeoutMs,
      isGui: gui,
      onEvent,
      stderrBuffer: '',
    });

    // Skip auto-kill timeout for Turtle/Tkinter GUI windows
    if (!gui) {
      this.startTimeout(runId, timeoutMs, onEvent);
    }

    child.stdout.on('data', (chunk) => {
      onEvent({ runId, type: 'stdout', data: chunk.toString('utf8') });
    });

    child.stderr.on('data', (chunk) => {
      const entry = this.processes.get(runId);
      const raw = chunk.toString('utf8');
      if (!wrapInput || !entry) {
        onEvent({ runId, type: 'stderr', data: raw });
        return;
      }

      // Parse out input_request markers while preserving normal stderr text
      entry.stderrBuffer += raw;
      while (entry.stderrBuffer.length > 0) {
        const startIdx = entry.stderrBuffer.indexOf(INPUT_START_MARKER);
        if (startIdx === -1) {
          // Hold back a potential partial marker prefix at the end of the chunk
          const partialIdx = entry.stderrBuffer.lastIndexOf('\x1e');
          if (partialIdx !== -1 && INPUT_START_MARKER.startsWith(entry.stderrBuffer.slice(partialIdx))) {
            const safe = entry.stderrBuffer.slice(0, partialIdx);
            if (safe) onEvent({ runId, type: 'stderr', data: safe });
            entry.stderrBuffer = entry.stderrBuffer.slice(partialIdx);
            break;
          }
          onEvent({ runId, type: 'stderr', data: entry.stderrBuffer });
          entry.stderrBuffer = '';
          break;
        }

        if (startIdx > 0) {
          onEvent({ runId, type: 'stderr', data: entry.stderrBuffer.slice(0, startIdx) });
        }
        const afterStart = startIdx + INPUT_START_MARKER.length;
        const endIdx = entry.stderrBuffer.indexOf(INPUT_END_MARKER, afterStart);
        if (endIdx === -1) {
          // Wait for remaining prompt bytes
          entry.stderrBuffer = entry.stderrBuffer.slice(startIdx);
          break;
        }
        const prompt = entry.stderrBuffer.slice(afterStart, endIdx);
        entry.stderrBuffer = entry.stderrBuffer.slice(endIdx + INPUT_END_MARKER.length);
        // Pause auto-kill timer while waiting for the student to type input
        this.pauseTimeout(runId);
        onEvent({ runId, type: 'input_request', data: prompt });
      }
    });

    child.on('error', (err) => {
      this.cleanup(runId);
      onEvent({ runId, type: 'error', data: err.message, durationMs: Date.now() - start });
    });

    child.on('close', (exitCode) => {
      const entry = this.processes.get(runId);
      if (entry && entry.stderrBuffer) {
        const leftover = entry.stderrBuffer;
        entry.stderrBuffer = '';
        if (leftover && !leftover.includes(INPUT_START_MARKER)) {
          onEvent({ runId, type: 'stderr', data: leftover });
        }
      }
      this.cleanup(runId);
      onEvent({
        runId,
        type: 'exit',
        exitCode: exitCode ?? 0,
        durationMs: Date.now() - start,
      });
    });

    return runId;
  }

  runBatch(code, stdinInput, timeoutMs) {
    return new Promise((resolve) => {
      const runId = `batch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const tmpFile = path.join(os.tmpdir(), `edu_${runId}.py`);
      const workDir = fs.mkdtempSync(path.join(os.tmpdir(), `edu_wd_${runId}_`));
      fs.writeFileSync(tmpFile, code, 'utf8');

      const pythonBin = this.resolvePythonBinary();
      const env = this.buildPythonEnv(pythonBin);
      const start = Date.now();
      const limitMs = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : 10000;

      const stdoutChunks = [];
      const stderrChunks = [];
      let settled = false;
      let timedOut = false;

      const cleanupTemp = () => {
        try {
          if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
        } catch {
          // Ignore
        }
        try {
          if (fs.existsSync(workDir)) fs.rmSync(workDir, { recursive: true, force: true });
        } catch {
          // Ignore
        }
      };

      const finish = (result) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        cleanupTemp();
        resolve(result);
      };

      const child = spawn(pythonBin, ['-u', tmpFile], {
        cwd: workDir,
        env,
        shell: false,
        windowsHide: true,
      });

      const timer = setTimeout(() => {
        timedOut = true;
        killProcessTree(child);
        finish({
          stdout: Buffer.concat(stdoutChunks).toString('utf8'),
          stderr:
            Buffer.concat(stderrChunks).toString('utf8') +
            `\nТест убактысы ашты (${Math.round(limitMs / 1000)} сек).`,
          exitCode: 124,
          durationMs: Date.now() - start,
          timedOut: true,
        });
      }, limitMs);

      child.stdout.on('data', (chunk) => stdoutChunks.push(chunk));
      child.stderr.on('data', (chunk) => stderrChunks.push(chunk));

      child.on('error', (err) => {
        finish({
          stdout: Buffer.concat(stdoutChunks).toString('utf8'),
          stderr: err.message || 'CPython процессин ишке киргизүү мүмкүн болгон жок.',
          exitCode: 1,
          durationMs: Date.now() - start,
          timedOut: false,
        });
      });

      child.on('close', (exitCode) => {
        if (timedOut) return;
        finish({
          stdout: Buffer.concat(stdoutChunks).toString('utf8'),
          stderr: Buffer.concat(stderrChunks).toString('utf8'),
          exitCode: exitCode ?? 0,
          durationMs: Date.now() - start,
          timedOut: false,
        });
      });

      try {
        if (child.stdin) {
          child.stdin.on('error', () => {
            // Ignore EPIPE if Python exits before consuming stdin
          });
          if (stdinInput !== undefined && stdinInput !== '') {
            const normalized = String(stdinInput).replace(/\r\n/g, '\n');
            child.stdin.write(normalized.endsWith('\n') ? normalized : `${normalized}\n`, 'utf8');
          }
          child.stdin.end();
        }
      } catch {
        // Ignore write errors
      }
    });
  }

  sendInput(runId, value) {
    const entry = this.processes.get(runId);
    if (entry && entry.child.stdin && !entry.child.stdin.destroyed) {
      entry.child.stdin.write(`${value}\n`, 'utf8');
      // Resume/reset execution timeout after the student submits input
      this.startTimeout(runId, entry.timeoutMs, entry.onEvent);
    }
  }

  stop(runId) {
    const entry = this.processes.get(runId);
    if (!entry) return;
    if (entry.timeoutTimer) clearTimeout(entry.timeoutTimer);
    killProcessTree(entry.child);
    this.cleanup(runId);
  }

  stopAll() {
    for (const runId of Array.from(this.processes.keys())) {
      this.stop(runId);
    }
  }

  cleanup(runId) {
    const entry = this.processes.get(runId);
    if (!entry) return;
    if (entry.timeoutTimer) clearTimeout(entry.timeoutTimer);
    const toRemove = [entry.tmpFile, ...(entry.extraFiles || [])];
    for (const f of toRemove) {
      try {
        if (f && fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // Ignore
      }
    }
    this.processes.delete(runId);
  }
}

module.exports = { PythonRunner };
