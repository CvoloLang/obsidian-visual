export type DiagramSize = 'auto' | 'fit' | 'native';

export type VisualSettings = {
  size: DiagramSize;
  highlightCode: boolean;
  showEditButton: boolean;
  styleFolder: string;
};

export const defaultSettings: Readonly<VisualSettings> = {
  size: 'auto',
  highlightCode: true,
  showEditButton: true,
  styleFolder: ''
};

/** A nonempty path must be a visible, vault-relative folder. */
export function validStyleFolder(value: string): boolean {
  if (!value) return true;
  return value.length <= 240 && value.split('/').every(part =>
    part.length > 0 && part === part.trim() && !part.startsWith('.') &&
    !/[\\:*?"<>|\u0000-\u001f]/.test(part));
}

/** Stored plugin data can originate from earlier versions or manual edits. */
export function readSettings(value: unknown): VisualSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { ...defaultSettings };
  const input = value as Record<string, unknown>;
  return {
    size: input.size === 'fit' || input.size === 'native' ? input.size : defaultSettings.size,
    highlightCode: typeof input.highlightCode === 'boolean' ? input.highlightCode : defaultSettings.highlightCode,
    showEditButton: typeof input.showEditButton === 'boolean' ? input.showEditButton : defaultSettings.showEditButton,
    styleFolder: typeof input.styleFolder === 'string' && validStyleFolder(input.styleFolder) ? input.styleFolder : ''
  };
}
