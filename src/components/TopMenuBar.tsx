import { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { RecentFile, ThemeMode } from '../types/ide';

interface TopMenuBarProps {
  theme: ThemeMode;
  showConsole: boolean;
  showTasksPanel: boolean;
  recentFiles: RecentFile[];
  onNewFile: () => void;
  onOpenFile: () => void;
  onOpenRecentFile: (file: RecentFile) => void;
  onSaveFile: () => void;
  onSaveAsFile: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onFindReplace: () => void;
  onToggleConsole: () => void;
  onToggleTasksPanel: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
  onOpenHelp: () => void;
  onDownloadPortable?: () => void;
}

type MenuKey = 'file' | 'edit' | 'view' | 'settings' | 'help' | null;

export function TopMenuBar({
  theme,
  showConsole,
  showTasksPanel,
  recentFiles,
  onNewFile,
  onOpenFile,
  onOpenRecentFile,
  onSaveFile,
  onSaveAsFile,
  onUndo,
  onRedo,
  onFindReplace,
  onToggleConsole,
  onToggleTasksPanel,
  onToggleTheme,
  onOpenSettings,
  onOpenHelp,
  onDownloadPortable,
}: TopMenuBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [showRecentSubmenu, setShowRecentSubmenu] = useState(false);
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
        setShowRecentSubmenu(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu(null);
        setShowRecentSubmenu(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const closeAll = () => {
    setOpenMenu(null);
    setShowRecentSubmenu(false);
  };

  const menuItemClass =
    'w-full flex items-center justify-between gap-6 px-3 py-1.5 text-left text-xs text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white transition-colors';

  const triggerClass = (key: MenuKey) =>
    `px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 flex items-center gap-1 ${
      openMenu === key
        ? 'bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <header
      ref={barRef}
      className="h-9 px-3 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#161B22] select-none z-30"
    >
      <div className="flex items-center gap-6">
        <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          Python EDU IDE
        </span>

        <nav className="flex items-center gap-1" aria-label="Негизги меню">
          {/* Файл */}
          <div className="relative">
            <button
              type="button"
              className={triggerClass('file')}
              onClick={() => setOpenMenu(openMenu === 'file' ? null : 'file')}
            >
              Файл
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {openMenu === 'file' && (
              <div className="absolute left-0 top-full mt-1 w-60 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2128] shadow-lg z-50">
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onNewFile();
                    closeAll();
                  }}
                >
                  <span>Жаңы файл</span>
                  <span className="font-mono text-[11px] opacity-60">Ctrl+N</span>
                </button>
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onOpenFile();
                    closeAll();
                  }}
                >
                  <span>Ачуу (.py)...</span>
                  <span className="font-mono text-[11px] opacity-60">Ctrl+O</span>
                </button>
                <div
                  className="relative"
                  onMouseEnter={() => setShowRecentSubmenu(true)}
                  onMouseLeave={() => setShowRecentSubmenu(false)}
                >
                  <button
                    type="button"
                    className={menuItemClass}
                    onClick={() => setShowRecentSubmenu((v) => !v)}
                  >
                    <span>Акыркы файлдар</span>
                    <span className="text-[11px] opacity-60">▸</span>
                  </button>
                  {showRecentSubmenu && (
                    <div className="absolute left-full top-0 ml-0.5 w-56 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2128] shadow-lg z-50">
                      {recentFiles.length === 0 ? (
                        <div className="px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                          Акыркы файлдар жок
                        </div>
                      ) : (
                        recentFiles.map((rf, idx) => (
                          <button
                            key={`${rf.name}-${idx}`}
                            type="button"
                            className={`${menuItemClass} truncate`}
                            onClick={() => {
                              onOpenRecentFile(rf);
                              closeAll();
                            }}
                          >
                            <span className="truncate">{rf.name}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>
                <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onSaveFile();
                    closeAll();
                  }}
                >
                  <span>Сактоо</span>
                  <span className="font-mono text-[11px] opacity-60">Ctrl+S</span>
                </button>
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onSaveAsFile();
                    closeAll();
                  }}
                >
                  <span>Башкача сактоо...</span>
                  <span className="font-mono text-[11px] opacity-60">Ctrl+Shift+S</span>
                </button>
                {onDownloadPortable && (
                  <>
                    <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                    <button
                      type="button"
                      className={menuItemClass}
                      onClick={() => {
                        onDownloadPortable();
                        closeAll();
                      }}
                    >
                      <span>Көчмө версия жүктөө (.html)</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Түзөтүү */}
          <div className="relative">
            <button
              type="button"
              className={triggerClass('edit')}
              onClick={() => setOpenMenu(openMenu === 'edit' ? null : 'edit')}
            >
              Түзөтүү
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {openMenu === 'edit' && (
              <div className="absolute left-0 top-full mt-1 w-56 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2128] shadow-lg z-50">
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onUndo();
                    closeAll();
                  }}
                >
                  <span>Артка кайтаруу</span>
                  <span className="font-mono text-[11px] opacity-60">Ctrl+Z</span>
                </button>
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onRedo();
                    closeAll();
                  }}
                >
                  <span>Кайталоо</span>
                  <span className="font-mono text-[11px] opacity-60">Ctrl+Y</span>
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onFindReplace();
                    closeAll();
                  }}
                >
                  <span>Издөө жана алмаштыруу</span>
                  <span className="font-mono text-[11px] opacity-60">Ctrl+F</span>
                </button>
              </div>
            )}
          </div>

          {/* Көрүнүш */}
          <div className="relative">
            <button
              type="button"
              className={triggerClass('view')}
              onClick={() => setOpenMenu(openMenu === 'view' ? null : 'view')}
            >
              Көрүнүш
              <ChevronDown className="w-3 h-3 opacity-60" />
            </button>
            {openMenu === 'view' && (
              <div className="absolute left-0 top-full mt-1 w-56 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2128] shadow-lg z-50">
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onToggleConsole();
                    closeAll();
                  }}
                >
                  <span>{showConsole ? 'Консолду жашыруу' : 'Консолду көрсөтүү'}</span>
                </button>
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onToggleTasksPanel();
                    closeAll();
                  }}
                >
                  <span>
                    {showTasksPanel ? 'Тапшырмалар панелин жашыруу' : 'Тапшырмалар панелин көрсөтүү'}
                  </span>
                </button>
                <div className="my-1 border-t border-slate-200 dark:border-slate-700" />
                <button
                  type="button"
                  className={menuItemClass}
                  onClick={() => {
                    onToggleTheme();
                    closeAll();
                  }}
                >
                  <span>{theme === 'dark' ? 'Ачык тема (Light)' : 'Караңгы тема (Dark)'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Орнотуулар */}
          <div className="relative">
            <button
              type="button"
              className={triggerClass('settings')}
              onClick={() => {
                closeAll();
                onOpenSettings();
              }}
            >
              Орнотуулар
            </button>
          </div>

          {/* Жардам */}
          <div className="relative">
            <button
              type="button"
              className={triggerClass('help')}
              onClick={() => {
                closeAll();
                onOpenHelp();
              }}
            >
              Жардам
            </button>
          </div>
        </nav>
      </div>
    </header>
  );
}
