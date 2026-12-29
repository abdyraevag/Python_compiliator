import { Download, X } from 'lucide-react';
import type { AppSettings, RuntimeInfo } from '../types/ide';

interface UnsavedChangesModalProps {
  tabTitle: string;
  onSave: () => void;
  onDontSave: () => void;
  onCancel: () => void;
}

export function UnsavedChangesModal({
  tabTitle,
  onSave,
  onDontSave,
  onCancel,
}: UnsavedChangesModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="unsaved-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] p-5 shadow-xl space-y-4">
        <h3
          id="unsaved-modal-title"
          className="text-base font-semibold text-slate-900 dark:text-white"
        >
          Сакталбаган өзгөртүүлөр бар
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          «{tabTitle}» файлында сакталбаган өзгөртүүлөр бар. Жабуудан мурун сактайсызбы?
        </p>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded text-xs font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Жокко чыгаруу
          </button>
          <button
            type="button"
            onClick={onDontSave}
            className="px-3.5 py-2 rounded text-xs font-medium border border-red-300 dark:border-red-800 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            Сактабоо
          </button>
          <button
            type="button"
            onClick={onSave}
            className="px-3.5 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white"
          >
            Сактоо
          </button>
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  settings: AppSettings;
  onUpdate: (next: AppSettings) => void;
  onResetSession: () => void;
  onClose: () => void;
}

export function SettingsModal({
  settings,
  onUpdate,
  onResetSession,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-md rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3
            id="settings-modal-title"
            className="text-sm font-semibold text-slate-900 dark:text-white"
          >
            IDE Орнотуулары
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

        <div className="p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <label className="font-medium text-slate-700 dark:text-slate-200">
              Интерфейс темасы
            </label>
            <div className="flex items-center gap-1 p-0.5 rounded border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0D1117]">
              <button
                type="button"
                onClick={() => onUpdate({ ...settings, theme: 'dark' })}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  settings.theme === 'dark'
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Караңгы (Dark)
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ ...settings, theme: 'light' })}
                className={`px-3 py-1 rounded text-xs font-medium ${
                  settings.theme === 'light'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Ачык (Light)
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <label
              htmlFor="font-size-select"
              className="font-medium text-slate-700 dark:text-slate-200"
            >
              Коддун шрифт өлчөмү
            </label>
            <select
              id="font-size-select"
              value={settings.fontSize}
              onChange={(e) => onUpdate({ ...settings, fontSize: Number(e.target.value) })}
              className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono"
            >
              {[12, 13, 14, 15, 16, 18, 20].map((sz) => (
                <option key={sz} value={sz}>
                  {sz} px
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="timeout-select"
                className="font-medium text-slate-700 dark:text-slate-200"
              >
                Аткаруу чеги (Timeout)
              </label>
              <select
                id="timeout-select"
                value={settings.timeoutMs}
                onChange={(e) => onUpdate({ ...settings, timeoutMs: Number(e.target.value) })}
                className="px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1117] text-slate-900 dark:text-slate-100 font-mono"
              >
                <option value={5000}>5 секунд</option>
                <option value={10000}>10 секунд</option>
                <option value={20000}>20 секунд</option>
                <option value={30000}>30 секунд</option>
                <option value={45000}>45 секунд</option>
                <option value={60000}>60 секунд</option>
              </select>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              input() күткөн учурда жана Turtle/Tkinter терезелеринде таймер автоматтык токтотулбайт.
            </p>
          </div>

          <div className="flex items-center justify-between">
            <span className="font-medium text-slate-700 dark:text-slate-200">
              Сессияны автосактоо
            </span>
            <input
              type="checkbox"
              checked={settings.autoSaveEnabled}
              onChange={(e) => onUpdate({ ...settings, autoSaveEnabled: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-slate-500 dark:text-slate-400">
              Жергиликтүү сессия жана прогресс
            </span>
            <button
              type="button"
              onClick={onResetSession}
              className="px-2.5 py-1.5 rounded border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 font-medium"
            >
              Сессияны тазалоо
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

interface HelpRuntimeModalProps {
  runtimeInfo: RuntimeInfo;
  onDownloadPortable?: () => void;
  onClose: () => void;
}

export function HelpRuntimeModal({
  runtimeInfo,
  onDownloadPortable,
  onClose,
}: HelpRuntimeModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
    >
      <div className="w-full max-w-lg rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161B22] shadow-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3
            id="help-modal-title"
            className="text-sm font-semibold text-slate-900 dark:text-white"
          >
            Жардам жана чөйрө жөнүндө маалымат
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

        <div className="p-5 space-y-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed max-h-[75vh] overflow-y-auto">
          <div>
            <h4 className="font-semibold text-slate-900 dark:text-white mb-1.5">
              Ыкчам баскычтар (Hotkeys)
            </h4>
            <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 font-mono text-[11px]">
              <div>F5 / Ctrl+Enter</div>
              <div className="font-sans">Кодду иштетүү</div>
              <div>Ctrl+N</div>
              <div className="font-sans">Жаңы вкладка</div>
              <div>Ctrl+O</div>
              <div className="font-sans">.py файл ачуу</div>
              <div>Ctrl+S / Ctrl+Shift+S</div>
              <div className="font-sans">Сактоо / Башкача сактоо</div>
              <div>Ctrl+F / Ctrl+H</div>
              <div className="font-sans">Издөө жана алмаштыруу</div>
              <div>Ctrl+Z / Ctrl+Y</div>
              <div className="font-sans">Артка кайтаруу / Кайталоо</div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <h4 className="font-semibold text-slate-900 dark:text-white">
              Аткаруу чөйрөсүнүн чектөөлөрү
            </h4>
            {runtimeInfo.environment === 'web-pyodide' ? (
              <div className="space-y-2.5">
                <p>
                  Азыркы учурда сиз <strong>веб/көчмө (Pyodide WebAssembly)</strong> режиминде
                  иштеп жатасыз. Бул режимде стандарттык Python, <code className="font-mono">print()</code>,{' '}
                  <code className="font-mono">input()</code>, циклдер, тизмелер, сөздүктөр,
                  функциялар, файлдар (виртуалдык ФС) жана автотесттер толук иштейт. Бирок{' '}
                  <strong>Turtle</strong> жана <strong>Tkinter</strong> графикалык терезелери
                  браузерде колдоолбойт — алар Windows Desktop (CPython Tcl/Tk) версиясында гана
                  иштейт.
                </p>
                <p>
                  <strong>Орнотуусуз локалдуу иштетүү (көчмө версия):</strong>{' '}
                  <code className="font-mono">Python_EDU_IDE_Portable.html</code> файлын жүктөп
                  алып, Windows&apos;та эки жолу бассаңыз жетиштүү — эч кандай программа орнотуунун
                  кереги жок, түздөн-түз браузерде ачылат (Python чөйрөсүн биринчи жолу жүктөө
                  үчүн гана интернет керек).
                </p>
                {onDownloadPortable && (
                  <button
                    type="button"
                    onClick={onDownloadPortable}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Көчмө версияны жүктөө (Python_EDU_IDE_Portable.html)</span>
                  </button>
                )}
              </div>
            ) : (
              <p>
                Desktop режими активдүү ({runtimeInfo.pythonVersion}). Жергиликтүү CPython
                процесси, файл системасы, Turtle жана Tkinter терезелери колдоого алынган.
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <h4 className="font-semibold text-slate-900 dark:text-white">Коопсуздук эскертүүсү</h4>
            <p>
              Python кодун өзүнчө процессте иштетүү толук изоляция (sandbox) эмес. Компьютерде
              файлдар менен иштөөчү программаларды иштетүүдө сак болуңуз. Мектеп компьютерлеринде
              стандарттык колдонуучу укуктары жана чектелген жумушчу папка сунушталат.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
