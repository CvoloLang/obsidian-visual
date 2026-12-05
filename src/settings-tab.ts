import { PluginSettingTab, getLanguage, type App, type Plugin } from 'obsidian';
import { defaultSettings, validStyleFolder, type VisualSettings } from './settings.ts';

/** Obsidian 1.13+ renders, validates and persists declarative controls. */
export class VisualSettingsTab extends PluginSettingTab {
  constructor(app: App, plugin: Plugin & { settings: VisualSettings }) {
    super(app, plugin);
  }

  getSettingDefinitions() {
    const ru = getLanguage() === 'ru';
    const apply = ru ? ' Применяется при повторном открытии заметки.' : ' Applies when the note is reopened.';
    return [
      {
        name: ru ? 'Размер схемы' : 'Diagram size',
        desc: (ru ? 'Начальный режим отображения; можно изменить в меню схемы.' : 'Initial display mode; override it in the diagram menu.') + apply,
        control: {
          type: 'dropdown' as const, key: 'size', defaultValue: defaultSettings.size,
          options: {
            auto: ru ? 'Автоматически' : 'Automatic',
            fit: ru ? 'По ширине' : 'Fit to width',
            native: ru ? 'Исходный размер' : 'Original size'
          }
        }
      },
      {
        name: ru ? 'Подсветка синтаксиса' : 'Syntax highlighting',
        desc: (ru ? 'Локальная подсветка встроенного и связанного кода.' : 'Offline highlighting of embedded and linked code.') + apply,
        control: { type: 'toggle' as const, key: 'highlightCode', defaultValue: defaultSettings.highlightCode }
      },
      {
        name: ru ? 'Кнопка редактирования' : 'Edit Markdown button',
        desc: (ru ? 'Показывать кнопку в Live Preview.' : 'Show the shortcut in Live Preview.') + apply,
        control: { type: 'toggle' as const, key: 'showEditButton', defaultValue: defaultSettings.showEditButton }
      },
      {
        name: ru ? 'Папка библиотек стилей' : 'Style library folder',
        desc: (ru ? 'Путь внутри хранилища, например Visuals/Styles. Пустое значение отключает пользовательские библиотеки.' :
          'Vault-relative folder, for example Visuals/Styles. Leave empty to disable custom libraries.') + apply,
        control: {
          type: 'text' as const, key: 'styleFolder', defaultValue: defaultSettings.styleFolder, placeholder: 'Visuals/Styles',
          validate: (value: string) => validStyleFolder(value) ? undefined :
            (ru ? 'Укажите относительный путь к видимой папке без точек и переходов вверх.' : 'Use a visible vault-relative folder without traversal.')
        }
      }
    ];
  }
}
