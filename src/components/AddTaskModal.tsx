import { useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import type { TaskItem, TaskLevel, TaskTestCase } from '../types/ide';

interface AddTaskModalProps {
  topics: string[];
  onAddManualTask: (task: Omit<TaskItem, 'id'> & { id?: string }) => {
    task?: TaskItem;
    errors: string[];
  };
  onPasteJsonTasks: (jsonText: string) => { added: number; errors: string[] };
  onClose: () => void;
}

const SAMPLE_JSON = `{
  "topic": "Циклдер",
  "title": "Жуп сандардын суммасы",
  "level": "easy",
  "description": "1ден Nге чейинки жуп сандардын суммасын тап.",
  "starterCode": "n = int(input())\\n",
  "examples": [{ "input": "6", "output": "12" }],
  "hints": ["range(2, n + 1, 2) колдонуңуз."],
  "tests": [
    { "input": "6", "expected": "12" },
    { "input": "5", "expected": "6" }
  ]
}`;

export function AddTaskModal({
  topics,
  onAddManualTask,
  onPasteJsonTasks,
  onClose,
}: AddTaskModalProps) {
  const [mode, setMode] = useState<'form' | 'json'>('form');

  // Form fields
  const [title, setTitle] = useState('');
  const [topic, setTopic] = useState(topics[0] ?? 'Киришүү');
  const [customTopic, setCustomTopic] = useState('');
  const [useCustomTopic, setUseCustomTopic] = useState(false);
  const [level, setLevel] = useState<TaskLevel>('easy');
  const [description, setDescription] = useState('');
  const [starterCode, setStarterCode] = useState('');
  const [hint, setHint] = useState('');
  const [tests, setTests] = useState<TaskTestCase[]>([{ input: '', expected: '' }]);
  const [useFirstTestAsExample, setUseFirstTestAsExample] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  // JSON paste field
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const handleAddTestRow = () => {
    setTests((prev) => [...prev, { input: '', expected: '' }]);
  };

  const handleUpdateTest = (index: number, field: 'input' | 'expected', value: string) => {
    setTests((prev) => prev.map((t, i) => (i === index ? { ...t, [field]: value } : t)));
  };

  const handleRemoveTest = (index: number) => {
    setTests((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmitForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const resolvedTopic = useCustomTopic ? customTopic.trim() : topic.trim();
    if (!resolvedTopic) {
      setFormError('Теманы тандаңыз же жаңы теманын атын жазыңыз.');
      return;
    }

    const validTests = tests.filter(
      (t) => t.input.trim().length > 0 || t.expected.trim().length > 0
    );

    const examples =
      useFirstTestAsExample && validTests.length > 0
        ? [{ input: validTests[0].input, output: validTests[0].expected }]
        : [];

    const res = onAddManualTask({
      topic: resolvedTopic,
      title,
      level,
      description,
      starterCode,
      examples,
      hints: hint.trim() ? [hint.trim()] : [],
      tests: validTests,
    });

    if (res.errors.length > 0) {
      setFormError(res.errors[0]);
      return;
    }
    onClose();
  };

  const handleSubmitJson = (e: React.FormEvent) => {
    e.preventDefault();
    setJsonError(null);

    const trimmed = jsonText.trim();
    if (!trimmed) {
      setJsonError('JSON текстти жазыңыз же чаптаңыз (Ctrl+V).');
      return;
    }

    // If user pasted JSON without an "id", normalize before passing
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : [parsed];
      const normalized = list.map((item: Record<string, unknown>, idx: number) => ({
        examples: [],
        hints: [],
        tests: [],
        starterCode: '',
        ...item,
        id:
          typeof item.id === 'string' && item.id.trim().length > 0
            ? item.id
            : `custom-${Date.now().toString(36)}-${idx + 1}`,
      }));
      const res = onPasteJsonTasks(JSON.stringify(normalized));
      if (res.added > 0) {
        onClose();
      } else {
        setJsonError(res.errors[0] ?? 'JSON талаптарга жооп бербейт.');
      }
    } catch {
      setJsonError(
        'JSON форматы туура эмес. Жөнөкөй текст чаптагыңыз келсе, «Форма аркылуу» бөлүмүн колдонуңуз.'
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-task-modal-title"
    >
      <div className="w-full max-w-xl rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] shadow-xl flex flex-col max-h-[88vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <h3
            id="add-task-modal-title"
            className="text-sm font-semibold text-slate-900 dark:text-white"
          >
            Жаңы тапшырма кошуу
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Жабуу"
            className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch */}
        <div className="px-5 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 p-0.5 rounded bg-slate-100 dark:bg-[#0D1117] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMode('form')}
              className={`py-1.5 px-3 rounded text-xs font-medium transition-colors ${
                mode === 'form'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Форма аркылуу жазуу / чаптоо
            </button>
            <button
              type="button"
              onClick={() => setMode('json')}
              className={`py-1.5 px-3 rounded text-xs font-medium transition-colors ${
                mode === 'json'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              JSON текст чаптоо (Copy-Paste)
            </button>
          </div>
        </div>

        {mode === 'form' ? (
          <form onSubmit={handleSubmitForm} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-3.5 text-xs">
              {formError && (
                <div className="p-2.5 rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Тапшырманын аталышы *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Мисалы: Үч сандын суммасы"
                  className="w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-medium text-slate-700 dark:text-slate-200">
                      Темасы *
                    </label>
                    <button
                      type="button"
                      onClick={() => setUseCustomTopic((v) => !v)}
                      className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {useCustomTopic ? 'Тизмеден тандоо' : '+ Жаңы тема'}
                    </button>
                  </div>
                  {useCustomTopic ? (
                    <input
                      type="text"
                      value={customTopic}
                      onChange={(e) => setCustomTopic(e.target.value)}
                      placeholder="Теманын атын жазыңыз"
                      className="w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                    />
                  ) : (
                    <select
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                    >
                      {topics.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div>
                  <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                    Деңгээли *
                  </label>
                  <select
                    value={level}
                    onChange={(e) => setLevel(e.target.value as TaskLevel)}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  >
                    <option value="easy">Жеңил</option>
                    <option value="medium">Орточо</option>
                    <option value="hard">Татаал</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Тапшырманын шарты * (текстти түз жазып же чаптасаңыз болот)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Тапшырманын толук шартын жазыңыз же Ctrl+V менен чаптаңыз..."
                  className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 resize-y"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Баштапкы код (милдеттүү эмес)
                </label>
                <textarea
                  rows={3}
                  value={starterCode}
                  onChange={(e) => setStarterCode(e.target.value)}
                  placeholder="# Окуучуга даяр үлгү код..."
                  className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono outline-none focus:border-blue-500 resize-y"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 dark:text-slate-200 mb-1">
                  Кеңеш (милдеттүү эмес)
                </label>
                <input
                  type="text"
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="Мисалы: for циклин колдонуп көрүңүз."
                  className="w-full px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                />
              </div>

              {/* Tests section */}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    Автотесттер (милдеттүү эмес)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddTestRow}
                    className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline font-medium"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Тест кошуу</span>
                  </button>
                </div>

                {tests.map((test, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[1fr_1fr_auto] gap-2 items-start"
                  >
                    <textarea
                      rows={2}
                      value={test.input}
                      onChange={(e) => handleUpdateTest(idx, 'input', e.target.value)}
                      placeholder={`Киргизүү #${idx + 1} (ар бир сап жаңы input)`}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-[11px] outline-none focus:border-blue-500 resize-y"
                    />
                    <textarea
                      rows={2}
                      value={test.expected}
                      onChange={(e) => handleUpdateTest(idx, 'expected', e.target.value)}
                      placeholder={`Күтүлгөн натыйжа #${idx + 1}`}
                      className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-[11px] outline-none focus:border-blue-500 resize-y"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveTest(idx)}
                      aria-label="Тестти өчүрүү"
                      className="p-1.5 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useFirstTestAsExample}
                    onChange={(e) => setUseFirstTestAsExample(e.target.checked)}
                    className="accent-blue-600"
                  />
                  <span>Биринчи тестти карточкада мисал катары көрсөтүү</span>
                </label>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161B22] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Жокко чыгаруу
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white"
              >
                Тапшырманы сактоо
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSubmitJson} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-3 text-xs">
              {jsonError && (
                <div className="p-2.5 rounded border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
                  {jsonError}
                </div>
              )}

              <div className="flex items-center justify-between">
                <span className="text-slate-600 dark:text-slate-300">
                  Бир же бир нече тапшырманын JSON текстин чаптаңыз:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setJsonText(SAMPLE_JSON);
                    setJsonError(null);
                  }}
                  className="text-blue-600 dark:text-blue-400 hover:underline font-medium"
                >
                  Үлгүнү коюу
                </button>
              </div>

              <textarea
                rows={12}
                value={jsonText}
                onChange={(e) => setJsonText(e.target.value)}
                placeholder={SAMPLE_JSON}
                className="w-full px-3 py-2 rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono text-[12px] outline-none focus:border-blue-500 resize-y"
              />
            </div>

            <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#161B22] flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-1.5 rounded text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Жокко чыгаруу
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white"
              >
                JSON'дон кошуу
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
