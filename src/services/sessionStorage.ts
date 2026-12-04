import type { AppSettings, EditorTab, RecentFile, SessionState } from '../types/ide';

const SETTINGS_KEY = 'python_edu_ide_settings_v1';
const SESSION_KEY = 'python_edu_ide_session_v1';
const RECENT_FILES_KEY = 'python_edu_ide_recent_files_v1';
const ACTIVE_LOCK_KEY = 'python_edu_ide_running_lock_v1';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  fontSize: 14,
  timeoutMs: 10000,
  autoSaveEnabled: true,
};

export function createInitialTab(number = 1, code?: string, title?: string, taskId?: string): EditorTab {
  const defaultCode =
    code ??
    `# Python EDU IDE — Программа ${number}\nprint("Салам, дүйнө!")\n`;
  return {
    id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    number,
    title: title ?? `Программа ${number}`,
    code: defaultCode,
    savedCode: defaultCode,
    filePath: null,
    cursor: { line: 1, col: 1 },
    taskId,
  };
}

export const SettingsStore = {
  load(): AppSettings {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw) as Partial<AppSettings>;
      return {
        theme: parsed.theme === 'light' ? 'light' : 'dark',
        fontSize:
          typeof parsed.fontSize === 'number' && parsed.fontSize >= 12 && parsed.fontSize <= 22
            ? parsed.fontSize
            : DEFAULT_SETTINGS.fontSize,
        timeoutMs:
          typeof parsed.timeoutMs === 'number' && parsed.timeoutMs >= 2000 && parsed.timeoutMs <= 60000
            ? parsed.timeoutMs
            : DEFAULT_SETTINGS.timeoutMs,
        autoSaveEnabled:
          typeof parsed.autoSaveEnabled === 'boolean'
            ? parsed.autoSaveEnabled
            : DEFAULT_SETTINGS.autoSaveEnabled,
      };
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  },

  save(settings: AppSettings): void {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // Ignore quota errors
    }
  },
};

export const SessionStore = {
  markSessionOpen(): boolean {
    try {
      const wasOpen = localStorage.getItem(ACTIVE_LOCK_KEY) === 'open';
      localStorage.setItem(ACTIVE_LOCK_KEY, 'open');
      return wasOpen;
    } catch {
      return false;
    }
  },

  markSessionClosedCleanly(): void {
    try {
      localStorage.removeItem(ACTIVE_LOCK_KEY);
    } catch {
      // Ignore
    }
  },

  load(): SessionState {
    const recoveredFromCrash = this.markSessionOpen();
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (!raw) {
        const firstTab = createInitialTab(1);
        return {
          tabs: [firstTab],
          activeTabId: firstTab.id,
          nextTabNumber: 2,
          completedTaskIds: [],
          consoleHeight: 220,
          tasksPanelWidth: 370,
          showConsole: true,
          showTasksPanel: true,
          lastSavedAt: Date.now(),
          recoveredFromCrash: false,
        };
      }

      const parsed = JSON.parse(raw) as Partial<SessionState>;
      const validTabs = Array.isArray(parsed.tabs) && parsed.tabs.length > 0 ? parsed.tabs : [createInitialTab(1)];
      const maxNumber = validTabs.reduce((max, t) => Math.max(max, typeof t.number === 'number' ? t.number : 0), 0);
      const nextTabNumber =
        typeof parsed.nextTabNumber === 'number' && parsed.nextTabNumber > maxNumber
          ? parsed.nextTabNumber
          : maxNumber + 1;

      const activeTabId =
        typeof parsed.activeTabId === 'string' && validTabs.some((t) => t.id === parsed.activeTabId)
          ? parsed.activeTabId
          : validTabs[0].id;

      return {
        tabs: validTabs,
        activeTabId,
        nextTabNumber,
        completedTaskIds: Array.isArray(parsed.completedTaskIds) ? parsed.completedTaskIds : [],
        consoleHeight: typeof parsed.consoleHeight === 'number' ? parsed.consoleHeight : 220,
        tasksPanelWidth: typeof parsed.tasksPanelWidth === 'number' ? parsed.tasksPanelWidth : 370,
        showConsole: typeof parsed.showConsole === 'boolean' ? parsed.showConsole : true,
        showTasksPanel: typeof parsed.showTasksPanel === 'boolean' ? parsed.showTasksPanel : true,
        lastSavedAt: typeof parsed.lastSavedAt === 'number' ? parsed.lastSavedAt : Date.now(),
        recoveredFromCrash: recoveredFromCrash && validTabs.some((t) => t.code !== t.savedCode),
      };
    } catch {
      const firstTab = createInitialTab(1);
      return {
        tabs: [firstTab],
        activeTabId: firstTab.id,
        nextTabNumber: 2,
        completedTaskIds: [],
        consoleHeight: 220,
        tasksPanelWidth: 370,
        showConsole: true,
        showTasksPanel: true,
        lastSavedAt: Date.now(),
        recoveredFromCrash: false,
      };
    }
  },

  save(state: Omit<SessionState, 'recoveredFromCrash'>): void {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  },

  clearAll(): void {
    try {
      localStorage.removeItem(SESSION_KEY);
      localStorage.removeItem(RECENT_FILES_KEY);
      localStorage.removeItem(ACTIVE_LOCK_KEY);
    } catch {
      // Ignore
    }
  },
};

export const RecentFilesStore = {
  load(): RecentFile[] {
    try {
      const raw = localStorage.getItem(RECENT_FILES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
    } catch {
      return [];
    }
  },

  add(file: RecentFile): RecentFile[] {
    const existing = this.load().filter((item) => item.name !== file.name || item.filePath !== file.filePath);
    const updated = [file, ...existing].slice(0, 10);
    try {
      localStorage.setItem(RECENT_FILES_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
    return updated;
  },
};
