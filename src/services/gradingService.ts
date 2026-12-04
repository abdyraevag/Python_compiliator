import type {
  PythonExecutionService,
  TaskItem,
  TaskSuiteResult,
  TaskTestResult,
} from '../types/ide';

/**
 * Normalizes stdout for fair educational comparison:
 * - Converts CRLF -> LF
 * - Trims trailing spaces/tabs on every line
 * - Removes trailing empty lines
 */
export function normalizeTestOutput(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '');
}

export class AutoGradingService {
  async gradeTask(
    task: TaskItem,
    code: string,
    executionService: PythonExecutionService,
    timeoutPerTestMs = 5000
  ): Promise<TaskSuiteResult> {
    if (task.requiresDesktopGui && executionService.getRuntimeInfo().environment === 'web-pyodide') {
      return {
        taskId: task.id,
        passedCount: 0,
        totalCount: 0,
        allPassed: false,
        errorMessage:
          'Бул тапшырма Turtle/Tkinter графикалык терезесин талап кылат. Веб-прототипте графикалык автотекшерүү жеткиликсиз — кодду Windows Desktop (CPython) версиясында текшериңиз.',
        results: [],
        ranAt: Date.now(),
      };
    }

    if (!task.tests || task.tests.length === 0) {
      return {
        taskId: task.id,
        passedCount: 0,
        totalCount: 0,
        allPassed: false,
        errorMessage: 'Бул тапшырма үчүн автотесттер берилген эмес.',
        results: [],
        ranAt: Date.now(),
      };
    }

    const results: TaskTestResult[] = [];
    let passedCount = 0;

    for (let i = 0; i < task.tests.length; i += 1) {
      const testCase = task.tests[i];
      const runRes = await executionService.runBatchTest(code, testCase.input, timeoutPerTestMs);

      const normalizedActual = normalizeTestOutput(runRes.stdout);
      const normalizedExpected = normalizeTestOutput(testCase.expected);

      const passed =
        runRes.exitCode === 0 &&
        !runRes.timedOut &&
        normalizedActual === normalizedExpected;

      if (passed) {
        passedCount += 1;
      }

      results.push({
        index: i + 1,
        input: testCase.input,
        expected: normalizedExpected,
        actual: normalizedActual,
        stderr: runRes.stderr.trim(),
        passed,
        timedOut: runRes.timedOut,
        durationMs: runRes.durationMs,
      });
    }

    return {
      taskId: task.id,
      passedCount,
      totalCount: task.tests.length,
      allPassed: passedCount === task.tests.length && task.tests.length > 0,
      results,
      ranAt: Date.now(),
    };
  }
}

export const autoGradingService = new AutoGradingService();
