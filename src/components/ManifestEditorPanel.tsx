import React, { useState, useEffect } from 'react';
import { Save, PlusCircle } from 'lucide-react';
import type { AppManifest, ControlType } from '../types/appbench';

interface ManifestEditorPanelProps {
  app: AppManifest;
  onSave: (updated: AppManifest) => Promise<void>;
}

const CONTROL_TEMPLATES: Record<ControlType, Record<string, unknown>> = {
  number: { id: 'new_param', label: 'New Number', type: 'number', default: 1.0, min: 0, max: 100, step: 0.1 },
  slider: { id: 'new_slider', label: 'New Slider', type: 'slider', default: 50, min: 0, max: 100, step: 1 },
  select: {
    id: 'new_select',
    label: 'New Dropdown',
    type: 'select',
    default: 'option_a',
    options: [
      { label: 'Option A', value: 'option_a' },
      { label: 'Option B', value: 'option_b' },
    ],
  },
  checkbox: { id: 'new_toggle', label: 'Enable Feature', type: 'checkbox', default: true },
  text: { id: 'new_text', label: 'New Text', type: 'text', default: '' },
  textarea: { id: 'new_notes', label: 'Notes / Script', type: 'textarea', default: '' },
  color: { id: 'new_color', label: 'Plot Color', type: 'color', default: '#38bdf8' },
  file: { id: 'new_file', label: 'Input File', type: 'file', default: '' },
  section: { id: 'new_section', label: 'Section Header', type: 'section', description: 'Group description' },
};

export const ManifestEditorPanel: React.FC<ManifestEditorPanelProps> = ({ app, onSave }) => {
  const [text, setText] = useState(() => JSON.stringify(app, null, 2));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setText(JSON.stringify(app, null, 2));
    setError(null);
  }, [app]);

  const handleSave = async () => {
    try {
      const parsed = JSON.parse(text) as AppManifest;
      setError(null);
      setSaving(true);
      await onSave(parsed);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const handleInsertControl = (type: ControlType) => {
    try {
      const parsed = JSON.parse(text) as AppManifest;
      if (!parsed.plugins || parsed.plugins.length === 0) {
        parsed.plugins = [{ id: 'general', name: 'General Parameters', controls: [] }];
      }
      const uniqueSuffix = Math.floor(Math.random() * 900 + 100);
      const tpl = { ...CONTROL_TEMPLATES[type], id: `${type}_${uniqueSuffix}` };
      parsed.plugins[0].controls.push(tpl as never);
      setText(JSON.stringify(parsed, null, 2));
      setError(null);
    } catch (err) {
      setError(`Fix JSON syntax before inserting control: ${(err as Error).message}`);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="panel-header">
        <div>
          <div style={{ fontSize: 11, color: 'var(--code-fg)', textTransform: 'uppercase', letterSpacing: 0.6 }}>
            {app.name} &rsaquo; Configuration Rule (appbench.json)
          </div>
          <h2 className="panel-title">Manifest &amp; Custom UI Controls Editor</h2>
          <p className="panel-subtitle">
            Add or customize UI controls in any plugin&apos;s <code>controls</code> array, then click Save &amp; Reload.
          </p>
        </div>
        <button className="btn btn-primary" onClick={handleSave} disabled={saving}>
          <Save size={13} />
          {saving ? 'Saving...' : 'Save & Reload'}
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10, alignItems: 'center' }}>
        <span style={{ fontSize: 11.5, color: 'var(--text-muted)', marginRight: 4 }}>Quick Add Control to 1st Plugin:</span>
        {(['number', 'slider', 'select', 'checkbox', 'text', 'color', 'section'] as ControlType[]).map((t) => (
          <button key={t} className="btn" style={{ padding: '3px 8px', fontSize: 11 }} onClick={() => handleInsertControl(t)}>
            <PlusCircle size={12} /> {t}
          </button>
        ))}
      </div>

      {error && (
        <div
          style={{
            background: 'rgba(241, 76, 76, 0.12)',
            border: '1px solid var(--error)',
            color: 'var(--error)',
            padding: '8px 12px',
            borderRadius: 4,
            marginBottom: 10,
            fontSize: 12,
          }}
        >
          {error}
        </div>
      )}

      <textarea
        className="input-base"
        style={{
          flex: 1,
          minHeight: 340,
          fontFamily: 'var(--font-mono)',
          fontSize: 12.5,
          lineHeight: 1.5,
          resize: 'none',
          background: 'var(--bg-panel)',
        }}
        value={text}
        onChange={(e) => setText(e.target.value)}
        spellCheck={false}
      />
    </div>
  );
};
