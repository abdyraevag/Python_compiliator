import bundledTasks from '../data/tasks.json';
import type { TaskItem, TaskLevel } from '../types/ide';

const CUSTOM_TASKS_KEY = 'python_edu_ide_custom_tasks_v1';

export const TOPIC_ORDER: string[] = [
  'Киришүү',
  'Өзгөрмөлөр',
  'Арифметика',
  'Input/Output',
  'Шарттар',
  'Циклдер',
  'Саптар',
  'Тизмелер',
  'Сөздүктөр',
  'Функциялар',
  'Файлдар',
  'Модулдар',
  'Turtle',
  'Tkinter',
];

const VALID_LEVELS: TaskLevel[] = ['easy', 'medium', 'hard'];

function isValidTaskItem(raw: unknown): raw is TaskItem {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.topic === 'string' &&
    obj.topic.trim().length > 0 &&
    typeof obj.title === 'string' &&
    obj.title.trim().length > 0 &&
    typeof obj.level === 'string' &&
    VALID_LEVELS.includes(obj.level as TaskLevel) &&
    typeof obj.description === 'string' &&
    Array.isArray(obj.examples) &&
    Array.isArray(obj.hints) &&
    Array.isArray(obj.tests)
  );
}

export class JsonTaskRepository {
  private customTasks: TaskItem[] = [];

  constructor() {
    this.loadCustomTasks();
  }

  private loadCustomTasks(): void {
    try {
      const raw = localStorage.getItem(CUSTOM_TASKS_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        this.customTasks = parsed.filter(isValidTaskItem);
      }
    } catch {
      this.customTasks = [];
    }
  }

  private saveCustomTasks(): void {
    try {
      localStorage.setItem(CUSTOM_TASKS_KEY, JSON.stringify(this.customTasks));
    } catch {
      // Ignore storage quota errors cleanly
    }
  }

  async getAllTasks(): Promise<TaskItem[]> {
    let baseTasks: TaskItem[] = (bundledTasks as TaskItem[]).map((t) => ({
      ...t,
      starterCode: t.starterCode ?? '',
    }));

    if (window.electronAPI?.readTaskData) {
      try {
        const desktopTasks = await window.electronAPI.readTaskData();
        if (Array.isArray(desktopTasks) && desktopTasks.length > 0) {
          baseTasks = desktopTasks.filter(isValidTaskItem);
        }
      } catch {
        // Fallback to bundled JSON if desktop task folder is empty
      }
    }

    const merged = new Map<string, TaskItem>();
    for (const task of baseTasks) {
      merged.set(task.id, task);
    }
    for (const custom of this.customTasks) {
      merged.set(custom.id, custom);
    }
    return Array.from(merged.values());
  }

  getTopics(tasks: TaskItem[]): string[] {
    const present = new Set(tasks.map((t) => t.topic));
    const ordered = TOPIC_ORDER.filter((topic) => present.has(topic));
    for (const topic of present) {
      if (!ordered.includes(topic)) {
        ordered.push(topic);
      }
    }
    return ordered;
  }

  importFromJsonString(jsonText: string): { added: number; errors: string[] } {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { added: 0, errors: ['JSON форматы туура эмес.'] };
    }

    const list = Array.isArray(parsed) ? parsed : [parsed];
    const valid: TaskItem[] = [];
    const errors: string[] = [];

    list.forEach((item, index) => {
      if (isValidTaskItem(item)) {
        valid.push({
          ...item,
          starterCode: typeof item.starterCode === 'string' ? item.starterCode : '',
        });
      } else {
        errors.push(`Элемент #${index + 1} талаптарга жооп бербейт (id, topic, title, level, description, examples, hints, tests милдеттүү).`);
      }
    });

    if (valid.length > 0) {
      const existing = new Map(this.customTasks.map((t) => [t.id, t]));
      for (const task of valid) {
        existing.set(task.id, task);
      }
      this.customTasks = Array.from(existing.values());
      this.saveCustomTasks();
    }

    return { added: valid.length, errors };
  }

  exportToJsonString(tasks: TaskItem[]): string {
    return JSON.stringify(tasks, null, 2);
  }

  isCustomTask(taskId: string): boolean {
    return this.customTasks.some((t) => t.id === taskId);
  }

  addCustomTask(input: Omit<TaskItem, 'id'> & { id?: string }): {
    task?: TaskItem;
    errors: string[];
  } {
    const title = input.title.trim();
    const topic = input.topic.trim() || 'Өздүк тапшырмалар';
    const description = input.description.trim();

    if (!title) {
      return { errors: ['Тапшырманын аталышын жазыңыз.'] };
    }
    if (!description) {
      return { errors: ['Тапшырманын шартын жазыңыз.'] };
    }

    const generatedId =
      input.id && input.id.trim().length > 0
        ? input.id.trim()
        : `custom-${Date.now().toString(36)}`;

    const newTask: TaskItem = {
      id: generatedId,
      topic,
      title,
      level: VALID_LEVELS.includes(input.level) ? input.level : 'easy',
      description,
      starterCode: input.starterCode ?? '',
      examples: Array.isArray(input.examples) ? input.examples : [],
      hints: Array.isArray(input.hints) ? input.hints.filter((h) => h.trim().length > 0) : [],
      tests: Array.isArray(input.tests) ? input.tests : [],
      requiresDesktopGui: Boolean(input.requiresDesktopGui),
    };

    const existing = new Map(this.customTasks.map((t) => [t.id, t]));
    existing.set(newTask.id, newTask);
    this.customTasks = Array.from(existing.values());
    this.saveCustomTasks();

    return { task: newTask, errors: [] };
  }

  deleteCustomTask(taskId: string): boolean {
    const before = this.customTasks.length;
    this.customTasks = this.customTasks.filter((t) => t.id !== taskId);
    if (this.customTasks.length !== before) {
      this.saveCustomTasks();
      return true;
    }
    return false;
  }

  clearCustomTasks(): void {
    this.customTasks = [];
    try {
      localStorage.removeItem(CUSTOM_TASKS_KEY);
    } catch {
      // Ignore
    }
  }
}

export const taskRepository = new JsonTaskRepository();
