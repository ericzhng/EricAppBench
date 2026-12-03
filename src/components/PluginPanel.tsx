import React from 'react';
import { RotateCcw, Play } from 'lucide-react';
import type { AppManifest, AppPlugin, UIControl } from '../types/appbench';

interface PluginPanelProps {
  app: AppManifest;
  plugin: AppPlugin;
  values: Record<string, unknown>;
  onChange: (controlId: string, value: unknown) => void;
  onResetPlugin: () => void;
  onRunApp: () => void;
  isRunning: boolean;
}

export const PluginPanel: React.FC<PluginPanelProps> = ({
  app,
  plugin,
  values,
  onChange,
  onResetPlugin,
  onRunApp,
  isRunning,
}) => {
  const renderControl = (ctrl: UIControl) => {
    if (ctrl.type === 'section') {
      return (
        <div key={ctrl.id} className="control-section-divider">
          <div style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-bright)' }}>{ctrl.label}</div>
          {ctrl.description && <div className="control-help">{ctrl.description}</div>}
        </div>
      );
    }

    const rawVal = values[ctrl.id] ?? ctrl.default ?? '';

    return (
      <div key={ctrl.id} className="control-card">
        <div className="control-label-row">
          <label htmlFor={`ctrl-${plugin.id}-${ctrl.id}`}>{ctrl.label}</label>
          {ctrl.unit && <span className="control-unit">{ctrl.unit}</span>}
        </div>

        {ctrl.type === 'text' && (
          <input
            id={`ctrl-${plugin.id}-${ctrl.id}`}
            className="input-base"
            type="text"
            value={String(rawVal)}
            placeholder={ctrl.placeholder}
            onChange={(e) => onChange(ctrl.id, e.target.value)}
          />
        )}

        {ctrl.type === 'file' && (
          <input
            id={`ctrl-${plugin.id}-${ctrl.id}`}
            className="input-base"
            type="text"
            value={String(rawVal)}
            placeholder={ctrl.placeholder || '/path/to/file'}
            onChange={(e) => onChange(ctrl.id, e.target.value)}
          />
        )}

        {ctrl.type === 'textarea' && (
          <textarea
            id={`ctrl-${plugin.id}-${ctrl.id}`}
            className="input-base"
            rows={4}
            value={String(rawVal)}
            placeholder={ctrl.placeholder}
            onChange={(e) => onChange(ctrl.id, e.target.value)}
          />
        )}

        {ctrl.type === 'number' && (
          <input
            id={`ctrl-${plugin.id}-${ctrl.id}`}
            className="input-base"
            type="number"
            value={rawVal === '' ? '' : Number(rawVal)}
            min={ctrl.min}
            max={ctrl.max}
            step={ctrl.step ?? 'any'}
            onChange={(e) => onChange(ctrl.id, e.target.value === '' ? '' : Number(e.target.value))}
            onBlur={(e) => {
              if (e.target.value === '' || Number.isNaN(Number(e.target.value))) {
                onChange(ctrl.id, typeof ctrl.default === 'number' ? ctrl.default : 0);
              }
            }}
          />
        )}

        {ctrl.type === 'slider' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input
              id={`ctrl-${plugin.id}-${ctrl.id}`}
              type="range"
              style={{ flex: 1, accentColor: 'var(--accent)' }}
              value={Number(rawVal)}
              min={ctrl.min ?? 0}
              max={ctrl.max ?? 100}
              step={ctrl.step ?? 1}
              onChange={(e) => onChange(ctrl.id, Number(e.target.value))}
            />
            <span style={{ minWidth: 52, textAlign: 'right', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
              {String(rawVal)}
            </span>
          </div>
        )}

        {ctrl.type === 'select' && (
          <select
            id={`ctrl-${plugin.id}-${ctrl.id}`}
            className="input-base"
            value={String(rawVal)}
            onChange={(e) => {
              const matched = ctrl.options?.find((o) => String(o.value) === e.target.value);
              onChange(ctrl.id, matched ? matched.value : e.target.value);
            }}
          >
            {(ctrl.options || []).map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
        )}

        {ctrl.type === 'checkbox' && (
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', paddingTop: 2 }}>
            <input
              id={`ctrl-${plugin.id}-${ctrl.id}`}
              type="checkbox"
              checked={Boolean(rawVal)}
              onChange={(e) => onChange(ctrl.id, e.target.checked)}
              style={{ accentColor: 'var(--accent)', width: 15, height: 15 }}
            />
            <span style={{ fontSize: 12.5 }}>{Boolean(rawVal) ? 'Enabled' : 'Disabled'}</span>
          </label>
        )}

        {ctrl.type === 'color' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              id={`ctrl-${plugin.id}-${ctrl.id}`}
              type="color"
              value={String(rawVal || '#007acc')}
              onChange={(e) => onChange(ctrl.id, e.target.value)}
              style={{ width: 38, height: 28, border: 'none', background: 'transparent', cursor: 'pointer' }}
            />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12 }}>{String(rawVal)}</span>
          </div>
        )}

        {ctrl.description && <div className="control-help">{ctrl.description}</div>}
      </div>
    );
  };

  return (
    <div>
      <div className="panel-header">
        <div>
          <div style={{ fontSize: 11, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: 0.6 }}>
            {app.name} &rsaquo; Plugin Panel
          </div>
          <h2 className="panel-title">{plugin.name}</h2>
          {plugin.description && <p className="panel-subtitle">{plugin.description}</p>}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn" onClick={onResetPlugin} title="Reset plugin controls to defaults">
            <RotateCcw size={13} />
            Reset
          </button>
          <button className="btn btn-primary" onClick={onRunApp} disabled={isRunning}>
            <Play size={13} />
            {isRunning ? 'Running...' : 'Run & Postprocess'}
          </button>
        </div>
      </div>

      <div className="controls-grid">{plugin.controls.map(renderControl)}</div>
    </div>
  );
};
