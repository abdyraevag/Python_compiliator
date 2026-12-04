import { useEffect, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import type { EditorTab } from '../types/ide';

interface TabBarProps {
  tabs: EditorTab[];
  activeTabId: string;
  onSelectTab: (tabId: string) => void;
  onNewTab: () => void;
  onCloseTab: (tabId: string) => void;
  onRenameTab: (tabId: string, newTitle: string) => void;
}

export function TabBar({
  tabs,
  activeTabId,
  onSelectTab,
  onNewTab,
  onCloseTab,
  onRenameTab,
}: TabBarProps) {
  const [editingTabId, setEditingTabId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [contextMenu, setContextMenu] = useState<{ tabId: string; x: number; y: number } | null>(
    null
  );
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingTabId && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editingTabId]);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const commitRename = () => {
    if (editingTabId) {
      const trimmed = draftTitle.trim();
      if (trimmed.length > 0) {
        onRenameTab(editingTabId, trimmed);
      }
      setEditingTabId(null);
    }
  };

  return (
    <div className="h-9 flex items-center border-b border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-[#161B22] overflow-x-auto select-none">
      <div className="flex items-center h-full">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const isDirty = tab.code !== tab.savedCode;
          const isEditing = editingTabId === tab.id;

          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(tab.id)}
              onDoubleClick={() => {
                setEditingTabId(tab.id);
                setDraftTitle(tab.title);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                setContextMenu({ tabId: tab.id, x: e.clientX, y: e.clientY });
              }}
              className={`group h-full flex items-center gap-2 px-3 border-r border-slate-200 dark:border-slate-800 text-xs cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white dark:bg-[#0D1117] text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800/50'
              }`}
              title={tab.filePath ? `${tab.title} (${tab.filePath})` : tab.title}
            >
              {isEditing ? (
                <input
                  ref={inputRef}
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitRename();
                    if (e.key === 'Escape') setEditingTabId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-28 px-1 py-0.5 text-xs rounded border border-blue-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white outline-none"
                />
              ) : (
                <span className="max-w-[160px] truncate">
                  {tab.title}
                  {isDirty ? ' *' : ''}
                </span>
              )}

              <button
                type="button"
                aria-label={`${tab.title} вкладкасын жабуу`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tab.id);
                }}
                className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-100 transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onNewTab}
        title="Жаңы бош вкладка ачуу (+)"
        aria-label="Жаңы бош вкладка ачуу"
        className="h-full px-2.5 flex items-center justify-center text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-slate-800/60 transition-colors shrink-0"
      >
        <Plus className="w-4 h-4" />
      </button>

      {contextMenu && (
        <div
          style={{ top: contextMenu.y, left: contextMenu.x }}
          className="fixed w-44 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1C2128] shadow-lg z-50 text-xs"
        >
          <button
            type="button"
            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white"
            onClick={() => {
              const target = tabs.find((t) => t.id === contextMenu.tabId);
              if (target) {
                setEditingTabId(target.id);
                setDraftTitle(target.title);
              }
              setContextMenu(null);
            }}
          >
            Атын өзгөртүү
          </button>
          <button
            type="button"
            className="w-full px-3 py-1.5 text-left text-slate-700 dark:text-slate-200 hover:bg-blue-600 hover:text-white"
            onClick={() => {
              onCloseTab(contextMenu.tabId);
              setContextMenu(null);
            }}
          >
            Вкладканы жабуу
          </button>
        </div>
      )}
    </div>
  );
}
