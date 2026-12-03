import React, { useEffect, useState } from 'react';
import { Folder, FileText, ArrowUp, X } from 'lucide-react';

interface FsEntry {
  name: string;
  relPath: string;
  absPath: string;
  isDirectory: boolean;
}

interface FilePickerModalProps {
  open: boolean;
  appId: string;
  onClose: () => void;
  onSelect: (filePath: string) => void;
}

export const FilePickerModal: React.FC<FilePickerModalProps> = ({ open, appId, onClose, onSelect }) => {
  const [currentDir, setCurrentDir] = useState('.');
  const [parentDir, setParentDir] = useState<string | null>(null);
  const [entries, setEntries] = useState<FsEntry[]>([]);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadDir = async (dir?: string) => {
    try {
      setError(null);
      const params = new URLSearchParams();
      if (dir) params.set('dir', dir);
      else if (appId) params.set('appId', appId);
      const res = await fetch(`/api/fs/list?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to list directory');
      setCurrentDir(data.currentDir || '.');
      setParentDir(data.parentDir ?? null);
      setEntries(data.entries || []);
      setSelectedPath(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    if (open) {
      loadDir();
    }
  }, [open, appId]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-box" style={{ width: 540, maxWidth: '92vw' }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ margin: 0, color: 'var(--text-bright)', fontSize: 15 }}>Select File</h3>
          <button className="btn-ghost" onClick={onClose} title="Close">
            <X size={15} />
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <button
            className="btn"
            style={{ padding: '4px 8px' }}
            disabled={parentDir === null}
            onClick={() => parentDir !== null && loadDir(parentDir)}
            title="Parent directory"
          >
            <ArrowUp size={13} /> Up
          </button>
          <code style={{ fontSize: 12, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {currentDir}
          </code>
        </div>

        {error && <div style={{ color: 'var(--error)', fontSize: 12, marginBottom: 8 }}>{error}</div>}

        <div
          style={{
            border: '1px solid var(--border-color)',
            borderRadius: 4,
            background: 'var(--bg-panel)',
            height: 280,
            overflowY: 'auto',
          }}
        >
          {entries.length === 0 && (
            <div style={{ padding: 16, color: 'var(--text-muted)', fontSize: 12 }}>Empty directory.</div>
          )}
          {entries.map((entry) => {
            const isSelected = selectedPath === entry.absPath;
            return (
              <div
                key={entry.absPath}
                onClick={() => {
                  if (entry.isDirectory) {
                    loadDir(entry.relPath);
                  } else {
                    setSelectedPath(entry.absPath);
                  }
                }}
                onDoubleClick={() => {
                  if (!entry.isDirectory) {
                    onSelect(entry.absPath);
                    onClose();
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 10px',
                  cursor: 'pointer',
                  fontSize: 12.5,
                  background: isSelected ? 'var(--bg-selected)' : 'transparent',
                  color: isSelected ? 'var(--text-bright)' : 'var(--text-primary)',
                }}
              >
                {entry.isDirectory ? (
                  <Folder size={14} color="#dcb67a" />
                ) : (
                  <FileText size={14} color="var(--text-muted)" />
                )}
                <span>{entry.name}</span>
              </div>
            );
          })}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!selectedPath}
            onClick={() => {
              if (selectedPath) {
                onSelect(selectedPath);
                onClose();
              }
            }}
          >
            Select File
          </button>
        </div>
      </div>
    </div>
  );
};
