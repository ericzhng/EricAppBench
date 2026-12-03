import React, { useState, useEffect, useMemo } from 'react';
import { Save, PlusCircle } from 'lucide-react';
import type { AppManifest, ControlType } from '../types/appbench';

const VALID_ICONS = new Set(['orbit', 'activity', 'cpu', 'terminal', 'sliders', 'box', 'rocket', 'wrench', 'flask', 'database']);
const VALID_CONTROL_TYPES = new Set(['text', 'textarea', 'number', 'slider', 'select', 'checkbox', 'color', 'file', 'section']);
const VALID_OUTPUT_TYPES = new Set(['chart', 'table', 'markdown', 'image', 'json']);

function validateManifestJson(rawText: string, expectedAppId: string): { parsed: AppManifest | null; errors: string[] } {
  let obj: unknown;
  try {
    obj = JSON.parse(rawText);
  } catch (err) {
    return { parsed: null, errors: [`JSON syntax error: ${(err as Error).message}`] };
  }

  const errors: string[] = [];
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { parsed: null, errors: ['Root manifest must be a JSON object.'] };
  }

  const m = obj as Record<string, unknown>;
  if (typeof m.id !== 'string' || !/^[a-z0-9-]+$/.test(m.id)) {
    errors.push('"id" must be a non-empty kebab-case string (a-z, 0-9, -).');
  } else if (m.id !== expectedAppId) {
    errors.push(`"id" ("${m.id}") must match the app folder name ("${expectedAppId}").`);
  }

  if (typeof m.name !== 'string' || !m.name.trim()) {
    errors.push('"name" is required and must be a non-empty string.');
  }
  if (m.icon !== undefined && (typeof m.icon !== 'string' || !VALID_ICONS.has(m.icon))) {
    errors.push(`"icon" must be one of: ${Array.from(VALID_ICONS).join(', ')}.`);
  }

  if (!Array.isArray(m.plugins)) {
    errors.push('"plugins" is required and must be an array.');
  } else {
    m.plugins.forEach((p, pIdx) => {
      if (!p || typeof p !== 'object') {
        errors.push(`plugins[${pIdx}] must be an object.`);
        return;
      }
      const pl = p as Record<string, unknown>;
      if (typeof pl.id !== 'string' || !pl.id.trim()) errors.push(`plugins[${pIdx}].id is required.`);
      if (typeof pl.name !== 'string' || !pl.name.trim()) errors.push(`plugins[${pIdx}].name is required.`);
      if (!Array.isArray(pl.controls)) {
        errors.push(`plugins[${pIdx}].controls must be an array.`);
      } else {
        pl.controls.forEach((c, cIdx) => {
          if (!c || typeof c !== 'object') {
            errors.push(`plugins[${pIdx}].controls[${cIdx}] must be an object.`);
            return;
          }
          const ctrl = c as Record<string, unknown>;
          if (typeof ctrl.id !== 'string' || !ctrl.id.trim()) errors.push(`plugins[${pIdx}].controls[${cIdx}].id is required.`);
          if (typeof ctrl.label !== 'string') errors.push(`plugins[${pIdx}].controls[${cIdx}].label is required.`);
          if (typeof ctrl.type !== 'string' || !VALID_CONTROL_TYPES.has(ctrl.type)) {
            errors.push(`plugins[${pIdx}].controls[${cIdx}].type "${String(ctrl.type)}" is invalid.`);
          }
          if (ctrl.type === 'select' && ctrl.options !== undefined && !Array.isArray(ctrl.options)) {
            errors.push(`plugins[${pIdx}].controls[${cIdx}].options must be an array.`);
          }
        });
      }
    });
  }

  if (!m.execution || typeof m.execution !== 'object' || Array.isArray(m.execution)) {
    errors.push('"execution" object is required.');
  } else {
    const ex = m.execution as Record<string, unknown>;
    if (typeof ex.command !== 'string' || !ex.command.trim()) {
      errors.push('"execution.command" is required.');
    }
    if (ex.args !== undefined && !Array.isArray(ex.args)) {
      errors.push('"execution.args" must be an array of strings.');
    }
    if (ex.timeoutSec !== undefined && (typeof ex.timeoutSec !== 'number' || ex.timeoutSec <= 0)) {
      errors.push('"execution.timeoutSec" must be a positive number.');
    }
  }

  if (m.postprocessing !== undefined) {
    if (!m.postprocessing || typeof m.postprocessing !== 'object' || Array.isArray(m.postprocessing)) {
      errors.push('"postprocessing" must be an object.');
    } else {
      const pp = m.postprocessing as Record<string, unknown>;
      if (pp.outputs !== undefined) {
        if (!Array.isArray(pp.outputs)) {
          errors.push('"postprocessing.outputs" must be an array.');
        } else {
          pp.outputs.forEach((o, oIdx) => {
            if (!o || typeof o !== 'object') {
              errors.push(`postprocessing.outputs[${oIdx}] must be an object.`);
              return;
            }
            const out = o as Record<string, unknown>;
            if (typeof out.type !== 'string' || !VALID_OUTPUT_TYPES.has(out.type)) {
              errors.push(`postprocessing.outputs[${oIdx}].type "${String(out.type)}" is invalid.`);
            }
            if (typeof out.title !== 'string' || !out.title.trim()) {
              errors.push(`postprocessing.outputs[${oIdx}].title is required.`);
            }
            if (typeof out.file !== 'string' || !out.file.trim()) {
              errors.push(`postprocessing.outputs[${oIdx}].file is required.`);
            }
          });
        }
      }
    }
  }

  return { parsed: errors.length === 0 ? (obj as AppManifest) : null, errors };
}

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
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const validation = useMemo(() => validateManifestJson(text, app.id), [text, app.id]);

  useEffect(() => {
    setText(JSON.stringify(app, null, 2));
    setSaveError(null);
  }, [app]);

  const handleSave = async () => {
    if (!validation.parsed) return;
    try {
      setSaveError(null);
      setSaving(true);
      await onSave(validation.parsed);
    } catch (err) {
      setSaveError((err as Error).message);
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
      setSaveError(null);
    } catch (err) {
      setSaveError(`Fix JSON syntax before inserting control: ${(err as Error).message}`);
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
        <button
          className="btn btn-primary"
          onClick={handleSave}
          disabled={saving || validation.errors.length > 0}
          title={validation.errors.length > 0 ? 'Fix validation errors before saving' : 'Save manifest and reload'}
        >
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

      {(saveError || validation.errors.length > 0) && (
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
          {saveError && <div>{saveError}</div>}
          {validation.errors.map((err, i) => (
            <div key={i}>&bull; {err}</div>
          ))}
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
