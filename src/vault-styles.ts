import { TFile, normalizePath, type Vault } from 'obsidian';
import { validStyleFolder } from './settings.ts';

/** Read only a named JSON/TOML file in the user-selected vault folder.
 * The size check happens before cachedRead; parser limits apply afterward. */
export async function readVaultLibrary(vault: Vault, folder: string, key: string): Promise<string | undefined> {
  if (!folder || !validStyleFolder(folder)) return undefined;
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,63}\.(json|toml)$/.test(key)) throw new Error('Diagram: invalid style library name');
  const file = vault.getAbstractFileByPath(normalizePath(folder + '/' + key));
  if (!(file instanceof TFile)) return undefined;
  if (file.stat.size > 128000) throw new Error('Diagram: style library exceeds 128,000 bytes');
  return vault.cachedRead(file);
}
