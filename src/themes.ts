export type ThemeSetting = 'system' | 'dark-modern' | 'light-modern' | 'dark-plus' | 'light-plus';
export type ResolvedThemeId = 'dark-modern' | 'light-modern' | 'dark-plus' | 'light-plus';

export interface ThemePalette {
  id: ResolvedThemeId;
  label: string;
  isDark: boolean;
  vars: Record<string, string>;
  xterm: {
    background: string;
    foreground: string;
    cursor: string;
    selectionBackground: string;
    black: string;
    red: string;
    green: string;
    yellow: string;
    blue: string;
    magenta: string;
    cyan: string;
    white: string;
  };
}

export const THEMES: Record<ResolvedThemeId, ThemePalette> = {
  'dark-modern': {
    id: 'dark-modern',
    label: 'Dark Modern (VS Code Default)',
    isDark: true,
    vars: {
      '--bg-titlebar': '#181818',
      '--bg-activity': '#181818',
      '--bg-sidebar': '#181818',
      '--bg-editor': '#1f1f1f',
      '--bg-tab-inactive': '#181818',
      '--bg-tab-active': '#1f1f1f',
      '--bg-panel': '#181818',
      '--bg-terminal': '#181818',
      '--bg-card': '#252526',
      '--bg-input': '#313131',
      '--bg-hover': '#2a2d2e',
      '--bg-selected': '#04395e',
      '--bg-statusbar': '#181818',
      '--fg-statusbar': '#cccccc',
      '--border-color': '#2b2b2b',
      '--border-subtle': '#2b2b2b',
      '--text-primary': '#cccccc',
      '--text-bright': '#ffffff',
      '--text-muted': '#8b949e',
      '--accent': '#0078d4',
      '--accent-hover': '#1c8ae0',
      '--activity-fg': '#858585',
      '--activity-active-fg': '#ffffff',
      '--code-bg': '#2d2d2d',
      '--code-fg': '#ce9178',
    },
    xterm: {
      background: '#181818',
      foreground: '#cccccc',
      cursor: '#ffffff',
      selectionBackground: '#264f78',
      black: '#000000',
      red: '#cd3131',
      green: '#0dbc79',
      yellow: '#e5e510',
      blue: '#2472c8',
      magenta: '#bc3fbc',
      cyan: '#11a8cd',
      white: '#e5e5e5',
    },
  },
  'light-modern': {
    id: 'light-modern',
    label: 'Light Modern (VS Code Default)',
    isDark: false,
    vars: {
      '--bg-titlebar': '#f8f8f8',
      '--bg-activity': '#f8f8f8',
      '--bg-sidebar': '#f8f8f8',
      '--bg-editor': '#ffffff',
      '--bg-tab-inactive': '#f8f8f8',
      '--bg-tab-active': '#ffffff',
      '--bg-panel': '#f8f8f8',
      '--bg-terminal': '#f8f8f8',
      '--bg-card': '#f3f3f3',
      '--bg-input': '#ffffff',
      '--bg-hover': '#e8e8e8',
      '--bg-selected': '#d6ebff',
      '--bg-statusbar': '#f8f8f8',
      '--fg-statusbar': '#3b3b3b',
      '--border-color': '#e5e5e5',
      '--border-subtle': '#e5e5e5',
      '--text-primary': '#3b3b3b',
      '--text-bright': '#1f1f1f',
      '--text-muted': '#6e7681',
      '--accent': '#005fb8',
      '--accent-hover': '#004e98',
      '--activity-fg': '#616161',
      '--activity-active-fg': '#005fb8',
      '--code-bg': '#ececec',
      '--code-fg': '#a31515',
    },
    xterm: {
      background: '#f8f8f8',
      foreground: '#3b3b3b',
      cursor: '#1f1f1f',
      selectionBackground: '#add6ff',
      black: '#000000',
      red: '#cd3131',
      green: '#00bc00',
      yellow: '#949800',
      blue: '#0451a5',
      magenta: '#bc05bc',
      cyan: '#0598bc',
      white: '#555555',
    },
  },
  'dark-plus': {
    id: 'dark-plus',
    label: 'Dark+ (Classic)',
    isDark: true,
    vars: {
      '--bg-titlebar': '#323233',
      '--bg-activity': '#333333',
      '--bg-sidebar': '#252526',
      '--bg-editor': '#1e1e1e',
      '--bg-tab-inactive': '#2d2d2d',
      '--bg-tab-active': '#1e1e1e',
      '--bg-panel': '#1e1e1e',
      '--bg-terminal': '#1e1e1e',
      '--bg-card': '#252526',
      '--bg-input': '#3c3c3c',
      '--bg-hover': '#2a2d2e',
      '--bg-selected': '#094771',
      '--bg-statusbar': '#007acc',
      '--fg-statusbar': '#ffffff',
      '--border-color': '#3c3c3c',
      '--border-subtle': '#2b2b2b',
      '--text-primary': '#cccccc',
      '--text-bright': '#ffffff',
      '--text-muted': '#8b949e',
      '--accent': '#007acc',
      '--accent-hover': '#1a8ad4',
      '--activity-fg': '#858585',
      '--activity-active-fg': '#ffffff',
      '--code-bg': '#2d2d2d',
      '--code-fg': '#ce9178',
    },
    xterm: {
      background: '#1e1e1e',
      foreground: '#cccccc',
      cursor: '#ffffff',
      selectionBackground: '#264f78',
      black: '#000000',
      red: '#cd3131',
      green: '#0dbc79',
      yellow: '#e5e510',
      blue: '#2472c8',
      magenta: '#bc3fbc',
      cyan: '#11a8cd',
      white: '#e5e5e5',
    },
  },
  'light-plus': {
    id: 'light-plus',
    label: 'Light+ (Classic)',
    isDark: false,
    vars: {
      '--bg-titlebar': '#dddddd',
      '--bg-activity': '#2c2c2c',
      '--bg-sidebar': '#f3f3f3',
      '--bg-editor': '#ffffff',
      '--bg-tab-inactive': '#ececec',
      '--bg-tab-active': '#ffffff',
      '--bg-panel': '#ffffff',
      '--bg-terminal': '#ffffff',
      '--bg-card': '#f3f3f3',
      '--bg-input': '#ffffff',
      '--bg-hover': '#e8e8e8',
      '--bg-selected': '#0060c0',
      '--bg-statusbar': '#007acc',
      '--fg-statusbar': '#ffffff',
      '--border-color': '#cecece',
      '--border-subtle': '#e5e5e5',
      '--text-primary': '#333333',
      '--text-bright': '#000000',
      '--text-muted': '#6e7681',
      '--accent': '#007acc',
      '--accent-hover': '#0062a3',
      '--activity-fg': '#a0a0a0',
      '--activity-active-fg': '#ffffff',
      '--code-bg': '#ececec',
      '--code-fg': '#a31515',
    },
    xterm: {
      background: '#ffffff',
      foreground: '#333333',
      cursor: '#000000',
      selectionBackground: '#add6ff',
      black: '#000000',
      red: '#cd3131',
      green: '#00bc00',
      yellow: '#949800',
      blue: '#0451a5',
      magenta: '#bc05bc',
      cyan: '#0598bc',
      white: '#555555',
    },
  },
};

export function resolveTheme(setting: ThemeSetting, osPrefersDark: boolean): ThemePalette {
  if (setting === 'system') {
    return osPrefersDark ? THEMES['dark-modern'] : THEMES['light-modern'];
  }
  return THEMES[setting] || THEMES['dark-modern'];
}

export function applyThemeToDocument(palette: ThemePalette) {
  const root = document.documentElement;
  for (const [key, val] of Object.entries(palette.vars)) {
    root.style.setProperty(key, val);
  }
  root.setAttribute('data-theme', palette.id);
}
