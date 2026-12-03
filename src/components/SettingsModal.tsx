import React from 'react';
import { THEMES, type ThemeSetting } from '../themes';

export type PanelDockPosition = 'bottom' | 'left' | 'right';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  themeSetting: ThemeSetting;
  onChangeTheme: (theme: ThemeSetting) => void;
  osPrefersDark: boolean;
  dockPosition: PanelDockPosition;
  onChangeDockPosition: (pos: PanelDockPosition) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  themeSetting,
  onChangeTheme,
  osPrefersDark,
  dockPosition,
  onChangeDockPosition,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <h3 style={{ margin: 0, color: 'var(--text-bright)' }}>
            <i className="codicon codicon-settings-gear" style={{ marginRight: 8, verticalAlign: 'middle' }} />
            AppBench Settings
          </h3>
          <button className="btn-ghost" onClick={onClose} title="Close">
            <i className="codicon codicon-close" />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 6, fontWeight: 600, color: 'var(--text-bright)' }}>
              Color Theme (VS Code)
            </label>
            <select
              className="input-base"
              value={themeSetting}
              onChange={(e) => onChangeTheme(e.target.value as ThemeSetting)}
            >
              <option value="system">
                Auto Detect OS System ({osPrefersDark ? 'Dark Modern' : 'Light Modern'})
              </option>
              {Object.values(THEMES).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
            <div className="control-help" style={{ marginTop: 4 }}>
              Defaults to matching your OS color scheme using VS Code&apos;s Dark Modern / Light Modern themes.
            </div>
          </div>

          <div>
            <label style={{ display: 'block', marginBottom: 6, fontWeight: 600, color: 'var(--text-bright)' }}>
              Panel Dock Position
            </label>
            <div style={{ display: 'flex', gap: 8 }}>
              {(['bottom', 'left', 'right'] as PanelDockPosition[]).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  className={`btn ${dockPosition === pos ? 'btn-primary' : ''}`}
                  onClick={() => onChangeDockPosition(pos)}
                  style={{ textTransform: 'capitalize' }}
                >
                  <i
                    className={`codicon codicon-layout-panel${pos === 'left' ? '-left' : pos === 'right' ? '-right' : ''}`}
                  />
                  {pos}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 18 }}>
          <button className="btn btn-primary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
