import React, { useState } from 'react';
import type { AppManifest } from '../types/appbench';

interface AddAppModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (manifest: AppManifest) => Promise<void>;
}

const PRESETS: Record<string, { language: string; command: string; args: string[] }> = {
  python: {
    language: 'python',
    command: 'python',
    args: ['run.py', '--config', '{{configFile}}', '--output', '{{outputDir}}'],
  },
  cpp: {
    language: 'cpp',
    command: './build/solver',
    args: ['{{configFile}}', '{{outputDir}}'],
  },
  matlab: {
    language: 'matlab',
    command: 'matlab',
    args: ['-batch', "run_analysis('{{configFile}}', '{{outputDir}}')"],
  },
  cli: {
    language: 'cli',
    command: 'echo',
    args: ['Running with config {{configFile}}'],
  },
};

export const AddAppModal: React.FC<AddAppModalProps> = ({ open, onClose, onCreate }) => {
  const [id, setId] = useState('my-new-tool');
  const [name, setName] = useState('My New Tool');
  const [category, setCategory] = useState('Engineering');
  const [preset, setPreset] = useState<'python' | 'cpp' | 'matlab' | 'cli'>('python');
  const [description, setDescription] = useState('Custom analysis tool integrated into AppBench.');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = id.trim().toLowerCase().replace(/[^a-z0-9-]/g, '-');
    if (!cleanId) {
      setError('App ID is required.');
      return;
    }
    const p = PRESETS[preset];
    const manifest: AppManifest = {
      $schema: '../../schemas/appbench.schema.json',
      id: cleanId,
      name: name.trim() || cleanId,
      version: '1.0.0',
      category,
      description,
      icon: preset === 'cpp' ? 'cpu' : preset === 'matlab' ? 'activity' : 'wrench',
      knowledge: {
        title: `${name.trim() || cleanId} Knowledge Page`,
        file: 'README.md',
      },
      plugins: [
        {
          id: 'parameters',
          name: 'Input Parameters',
          description: 'Configure parameters for this tool',
          controls: [
            { id: 'sample_param', label: 'Sample Parameter', type: 'number', default: 10, min: 0, max: 1000 },
            { id: 'enable_verbose', label: 'Verbose Logging', type: 'checkbox', default: true },
          ],
        },
      ],
      execution: {
        language: p.language,
        command: p.command,
        args: p.args,
        workingDir: '.',
        timeoutSec: 120,
      },
    };

    try {
      setSubmitting(true);
      setError(null);
      await onCreate(manifest);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" onClick={(e) => e.stopPropagation()}>
        <h3 style={{ margin: '0 0 6px', color: 'var(--text-bright)' }}>Add New Tool / App to Hub</h3>
        <p style={{ margin: '0 0 14px', fontSize: 12, color: 'var(--text-muted)' }}>
          Creates <code>apps/&lt;id&gt;/appbench.json</code> and registers it in the left tree.
        </p>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>App ID (folder name, kebab-case)</label>
            <input className="input-base" value={id} onChange={(e) => setId(e.target.value)} required />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Display Name</label>
            <input className="input-base" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Backend Language Preset</label>
              <select
                className="input-base"
                value={preset}
                onChange={(e) => setPreset(e.target.value as 'python' | 'cpp' | 'matlab' | 'cli')}
              >
                <option value="python">Python</option>
                <option value="cpp">C++ Compiled Binary</option>
                <option value="matlab">MATLAB (-batch)</option>
                <option value="cli">Generic CLI / Shell</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Category</label>
              <input className="input-base" value={category} onChange={(e) => setCategory(e.target.value)} />
            </div>
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontSize: 12 }}>Description</label>
            <input className="input-base" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          {error && <div style={{ color: 'var(--error)', fontSize: 12 }}>{error}</div>}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 6 }}>
            <button type="button" className="btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create App'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
