const { spawn, execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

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

  detectPythonVersion() {
    try {
      const bin = this.resolvePythonBinary();
      const out = execFileSync(bin, ['--version'], { encoding: 'utf8', timeout: 3000 }).trim();
      return out || 'CPython 3.x';
    } catch {
      return 'CPython (табылган жок)';
    }
  }

  run(code, options, onEvent) {
    const runId = `py-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const tmpFile = path.join(os.tmpdir(), `edu_${runId}.py`);
    fs.writeFileSync(tmpFile, code, 'utf8');

    const pythonBin = this.resolvePythonBinary();
    const start = Date.now();

    const env = {
      ...process.env,
      PYTHONIOENCODING: 'utf-8',
      PYTHONUTF8: '1',
    };

    // Configure Tcl/Tk library paths when bundled with portable CPython
    const tclDir = path.join(path.dirname(pythonBin), 'tcl', 'tcl8.6');
    const tkDir = path.join(path.dirname(pythonBin), 'tcl', 'tk8.6');
    if (fs.existsSync(tclDir)) env.TCL_LIBRARY = tclDir;
    if (fs.existsSync(tkDir)) env.TK_LIBRARY = tkDir;

    const child = spawn(pythonBin, ['-u', tmpFile], {
      cwd: options.workingDir,
      env,
      shell: false,
      windowsHide: false,
    });

    const timeoutTimer = setTimeout(() => {
      if (this.processes.has(runId)) {
        this.stop(runId);
        onEvent({
          runId,
          type: 'stderr',
          data: `\nАткаруу убактысы ашты (${Math.round(options.timeoutMs / 1000)} сек). Процесс токтотулду.`,
        });
      }
    }, options.timeoutMs);

    this.processes.set(runId, { child, tmpFile, timeoutTimer });

    child.stdout.on('data', (chunk) => {
      onEvent({ runId, type: 'stdout', data: chunk.toString('utf8') });
    });

    child.stderr.on('data', (chunk) => {
      onEvent({ runId, type: 'stderr', data: chunk.toString('utf8') });
    });

    child.on('error', (err) => {
      this.cleanup(runId);
      onEvent({ runId, type: 'error', data: err.message, durationMs: Date.now() - start });
    });

    child.on('close', (exitCode) => {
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

  sendInput(runId, value) {
    const entry = this.processes.get(runId);
    if (entry && entry.child.stdin && !entry.child.stdin.destroyed) {
      entry.child.stdin.write(`${value}\n`, 'utf8');
    }
  }

  stop(runId) {
    const entry = this.processes.get(runId);
    if (!entry) return;
    clearTimeout(entry.timeoutTimer);
    try {
      entry.child.kill('SIGTERM');
      setTimeout(() => {
        if (!entry.child.killed) entry.child.kill('SIGKILL');
      }, 500);
    } catch {
      // Ignore already exited
    }
    this.cleanup(runId);
  }

  stopAll() {
    for (const runId of this.processes.keys()) {
      this.stop(runId);
    }
  }

  cleanup(runId) {
    const entry = this.processes.get(runId);
    if (!entry) return;
    clearTimeout(entry.timeoutTimer);
    try {
      if (fs.existsSync(entry.tmpFile)) fs.unlinkSync(entry.tmpFile);
    } catch {
      // Ignore
    }
    this.processes.delete(runId);
  }
}

module.exports = { PythonRunner };
