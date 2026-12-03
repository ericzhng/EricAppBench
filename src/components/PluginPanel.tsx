import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Play, Square, ChevronDown, ChevronRight, FolderOpen, BookmarkPlus, Trash2 } from 'lucide-react';
import type { AppManifest, AppPlugin, UIControl } from '../types/appbench';
import { FilePickerModal } from './FilePickerModal';

interface SavedPreset {
  name: string;
  values: Record<string, unknown>;
}

interface PluginPanelProps {
  app: AppManifest;
  plugin: AppPlugin;
  values: Record<string, unknown>;
  onChange: (controlId: string, value: unknown) => void;
  onApplyPreset?: (presetValues: Record<string, unknown>) => void;
  onResetPlugin: () => void;
  onRunApp: () => void;
  onCancelApp: () => void;
  isRunning: boolean;
}

export const PluginPanel: React.FC<PluginPanelProps> = ({
  app,
  plugin,
  values,
  onChange,
  onApplyPreset,
  onResetPlugin,
  onRunApp,
  onCancelApp,
  isRunning,
}) => {
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [filePickerCtrlId, setFilePickerCtrlId] = useState<string | null>(null);

  const presetStorageKey = `appbench.presets.${app.id}.${plugin.id}`;
  const [presets, setPresets] = useState<SavedPreset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState('');
  const [newPresetName, setNewPresetName] = useState('');

  useEffect(() => {
    try {
      const raw = localStorage.getItem(presetStorageKey);
      setPresets(raw ? JSON.parse(raw) : []);
    } catch {
      setPresets([]);
    }
    setSelectedPreset('');
  }, [presetStorageKey]);

  const savePresets = (next: SavedPreset[]) => {
    setPresets(next);
    try {
      localStorage.setItem(presetStorageKey, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSavePreset = () => {
    const name = newPresetName.trim();
    if (!name) return;
    const filtered = presets.filter((p) => p.name !== name);
    savePresets([...filtered, { name, values: { ...values } }]);
    setSelectedPreset(name);
    setNewPresetName('');
  };

  const isControlVisible = (ctrl: UIControl): boolean => {
    if (!ctrl.visibleWhen) return true;
    const targetCtrl = plugin.controls.find((c) => c.id === ctrl.visibleWhen!.controlId);
    const targetVal = values[ctrl.visibleWhen.controlId] ?? targetCtrl?.default;
    return targetVal === ctrl.visibleWhen.equals;
  };

  const missingRequired = useMemo(() => {
    const missing = new Set<string>();
    for (const ctrl of plugin.controls) {
      if (ctrl.type === 'section' || !ctrl.required || !isControlVisible(ctrl)) continue;
      const val = values[ctrl.id] ?? ctrl.default;
      if (val === undefined || val === null || val === '') {
        missing.add(ctrl.id);
      }
    }
    return missing;
  }, [plugin.controls, values]);

  const toggleGroup = (groupName: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }));
  };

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
    const isMissing = missingRequired.has(ctrl.id);

    return (
      <div
        key={ctrl.id}
        className="control-card"
        style={isMissing ? { borderColor: 'var(--error)' } : undefined}
      >
        <div className="control-label-row">
          <label htmlFor={`ctrl-${plugin.id}-${ctrl.id}`}>
            {ctrl.label}
            {ctrl.required && <span style={{ color: 'var(--error)', marginLeft: 4 }}>*</span>}
          </label>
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
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              id={`ctrl-${plugin.id}-${ctrl.id}`}
              className="input-base"
              type="text"
              style={{ flex: 1 }}
              value={String(rawVal)}
              placeholder={ctrl.placeholder || '/path/to/file'}
              onChange={(e) => onChange(ctrl.id, e.target.value)}
            />
            <button
              type="button"
              className="btn"
              onClick={() => setFilePickerCtrlId(ctrl.id)}
              title="Browse workspace files"
            >
              <FolderOpen size={13} /> Browse
            </button>
          </div>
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

        {isMissing && (
          <div style={{ color: 'var(--error)', fontSize: 11, marginTop: 4 }}>This field is required.</div>
        )}
        {ctrl.description && <div className="control-help">{ctrl.description}</div>}
      </div>
    );
  };

  // Group visible controls while preserving order of first appearance
  const sections = useMemo(() => {
    const result: { group: string | null; controls: UIControl[] }[] = [];
    const groupMap = new Map<string, UIControl[]>();

    for (const ctrl of plugin.controls) {
      if (!isControlVisible(ctrl)) continue;
      const grp = ctrl.group?.trim() || null;
      if (!grp) {
        result.push({ group: null, controls: [ctrl] });
      } else {
        let arr = groupMap.get(grp);
        if (!arr) {
          arr = [];
          groupMap.set(grp, arr);
          result.push({ group: grp, controls: arr });
        }
        arr.push(ctrl);
      }
    }
    return result;
  }, [plugin.controls, values]);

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
          <button
            className="btn btn-primary"
            onClick={onRunApp}
            disabled={isRunning || missingRequired.size > 0}
            title={missingRequired.size > 0 ? 'Fill in all required fields before running' : 'Run analysis and postprocessing'}
          >
            <Play size={13} />
            {isRunning ? 'Running...' : 'Run & Postprocess'}
          </button>
          {isRunning && (
            <button
              className="btn"
              onClick={onCancelApp}
              style={{ borderColor: 'var(--error)', color: 'var(--error)' }}
              title="Stop running process"
            >
              <Square size={12} />
              Stop
            </button>
          )}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          marginBottom: 14,
          flexWrap: 'wrap',
          fontSize: 12,
        }}
      >
        <span style={{ color: 'var(--text-muted)' }}>Presets:</span>
        <select
          className="input-base"
          style={{ width: 180, padding: '3px 8px', fontSize: 12 }}
          value={selectedPreset}
          onChange={(e) => {
            const name = e.target.value;
            setSelectedPreset(name);
            const found = presets.find((p) => p.name === name);
            if (found && onApplyPreset) onApplyPreset(found.values);
          }}
        >
          <option value="">Load preset ({presets.length})...</option>
          {presets.map((p) => (
            <option key={p.name} value={p.name}>
              {p.name}
            </option>
          ))}
        </select>
        {selectedPreset && (
          <button
            type="button"
            className="btn-ghost"
            title="Delete selected preset"
            onClick={() => {
              savePresets(presets.filter((p) => p.name !== selectedPreset));
              setSelectedPreset('');
            }}
          >
            <Trash2 size={13} />
          </button>
        )}
        <input
          className="input-base"
          style={{ width: 160, padding: '3px 8px', fontSize: 12 }}
          placeholder="New preset name..."
          value={newPresetName}
          onChange={(e) => setNewPresetName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSavePreset();
            }
          }}
        />
        <button
          type="button"
          className="btn"
          style={{ padding: '3px 9px', fontSize: 11.5 }}
          disabled={!newPresetName.trim()}
          onClick={handleSavePreset}
        >
          <BookmarkPlus size={12} /> Save Preset
        </button>
      </div>

      <div className="controls-grid">
        {sections.map((sec, idx) => {
          if (!sec.group) {
            return sec.controls.map(renderControl);
          }
          const isCollapsed = !!collapsedGroups[sec.group];
          return (
            <React.Fragment key={`group-${sec.group}-${idx}`}>
              <div
                className="control-section-divider"
                style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6, userSelect: 'none' }}
                onClick={() => toggleGroup(sec.group!)}
              >
                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                <span style={{ fontWeight: 600, fontSize: 13.5, color: 'var(--text-bright)' }}>{sec.group}</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({sec.controls.length})</span>
              </div>
              {!isCollapsed && sec.controls.map(renderControl)}
            </React.Fragment>
          );
        })}
      </div>

      <FilePickerModal
        open={filePickerCtrlId !== null}
        appId={app.id}
        onClose={() => setFilePickerCtrlId(null)}
        onSelect={(selectedPath) => {
          if (filePickerCtrlId) {
            onChange(filePickerCtrlId, selectedPath);
          }
        }}
      />
    </div>
  );
};
