import type { FileOperationResult, FileService } from '../types/ide';

class WebFileService implements FileService {
  isDesktopAvailable(): boolean {
    return false;
  }

  async openFile(): Promise<FileOperationResult> {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.py,.txt';
      input.style.display = 'none';

      let settled = false;
      const cleanup = () => {
        if (input.parentNode) {
          input.parentNode.removeChild(input);
        }
      };

      input.addEventListener('change', async () => {
        if (settled) return;
        settled = true;
        const file = input.files?.[0];
        cleanup();
        if (!file) {
          resolve({ canceled: true, filePath: null, fileName: '' });
          return;
        }
        try {
          const content = await file.text();
          resolve({
            canceled: false,
            filePath: file.name,
            fileName: file.name,
            content,
          });
        } catch {
          resolve({ canceled: true, filePath: null, fileName: '' });
        }
      });

      window.addEventListener(
        'focus',
        () => {
          setTimeout(() => {
            if (!settled && (!input.files || input.files.length === 0)) {
              settled = true;
              cleanup();
              resolve({ canceled: true, filePath: null, fileName: '' });
            }
          }, 350);
        },
        { once: true }
      );

      document.body.appendChild(input);
      input.click();
    });
  }

  private triggerDownload(fileName: string, content: string): string {
    const normalizedName = fileName.toLowerCase().endsWith('.py') ? fileName : `${fileName}.py`;
    const blob = new Blob([content], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = normalizedName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return normalizedName;
  }

  async saveFile(filePath: string | null, fileName: string, content: string): Promise<FileOperationResult> {
    const targetName = filePath || fileName;
    const savedName = this.triggerDownload(targetName, content);
    return {
      canceled: false,
      filePath: savedName,
      fileName: savedName,
      content,
    };
  }

  async saveFileAs(defaultName: string, content: string): Promise<FileOperationResult> {
    const savedName = this.triggerDownload(defaultName, content);
    return {
      canceled: false,
      filePath: savedName,
      fileName: savedName,
      content,
    };
  }
}

class ElectronFileService implements FileService {
  isDesktopAvailable(): boolean {
    return Boolean(window.electronAPI);
  }

  async openFile(): Promise<FileOperationResult> {
    if (!window.electronAPI) {
      return { canceled: true, filePath: null, fileName: '' };
    }
    return window.electronAPI.openFile();
  }

  async saveFile(filePath: string | null, fileName: string, content: string): Promise<FileOperationResult> {
    if (!window.electronAPI) {
      return { canceled: true, filePath: null, fileName: '' };
    }
    return window.electronAPI.saveFile({ filePath, fileName, content });
  }

  async saveFileAs(defaultName: string, content: string): Promise<FileOperationResult> {
    if (!window.electronAPI) {
      return { canceled: true, filePath: null, fileName: '' };
    }
    return window.electronAPI.saveFileAs({ defaultName, content });
  }
}

export function createFileService(): FileService {
  if (typeof window !== 'undefined' && window.electronAPI) {
    return new ElectronFileService();
  }
  return new WebFileService();
}

export const fileService = createFileService();
