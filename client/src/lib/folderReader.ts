export interface CollectedFile {
  file: File;
  relativePath: string;
}

const IGNORED_SYSTEM_FILES = new Set(['.ds_store', 'thumbs.db', 'desktop.ini']);

function shouldIgnore(name: string): boolean {
  const lower = name.toLowerCase();
  return lower.startsWith('~$') || IGNORED_SYSTEM_FILES.has(lower);
}

/**
 * Normalizes FileList from <input type="file"> or <input webkitdirectory>.
 */
export function collectFromFileList(fileList: FileList | File[]): CollectedFile[] {
  const items: CollectedFile[] = [];
  for (const file of Array.from(fileList)) {
    if (shouldIgnore(file.name)) continue;
    const webkitPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
    items.push({
      file,
      relativePath: webkitPath && webkitPath.length > 0 ? webkitPath : file.name,
    });
  }
  return items;
}

function readEntryFile(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

function readAllDirectoryEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => {
    const all: FileSystemEntry[] = [];
    const readBatch = () => {
      reader.readEntries((entries) => {
        if (entries.length === 0) {
          resolve(all);
        } else {
          all.push(...entries);
          readBatch();
        }
      }, reject);
    };
    readBatch();
  });
}

async function walkEntry(entry: FileSystemEntry, parentPath: string, out: CollectedFile[]): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    if (shouldIgnore(fileEntry.name)) return;
    const file = await readEntryFile(fileEntry);
    const relativePath = parentPath ? `${parentPath}/${file.name}` : file.name;
    out.push({ file, relativePath });
  } else if (entry.isDirectory) {
    const dirEntry = entry as FileSystemDirectoryEntry;
    const nextParent = parentPath ? `${parentPath}/${dirEntry.name}` : dirEntry.name;
    const reader = dirEntry.createReader();
    const children = await readAllDirectoryEntries(reader);
    for (const child of children) {
      await walkEntry(child, nextParent, out);
    }
  }
}

/**
 * Recursively extracts files and nested folders from drag-and-drop DataTransfer.
 */
export async function collectFromDataTransfer(dataTransfer: DataTransfer): Promise<CollectedFile[]> {
  const items = Array.from(dataTransfer.items || []);
  const entries = items
    .map((item) => item.webkitGetAsEntry?.())
    .filter((entry): entry is FileSystemEntry => Boolean(entry));

  if (entries.length > 0) {
    const out: CollectedFile[] = [];
    for (const entry of entries) {
      await walkEntry(entry, '', out);
    }
    return out;
  }

  return collectFromFileList(dataTransfer.files);
}
