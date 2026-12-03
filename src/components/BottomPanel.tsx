import React, { useEffect, useRef, useState } from 'react';
import { Trash2, X, Terminal as TerminalIcon } from 'lucide-react';

export interface LogEntry {
  stream: 'stdout' | 'stderr' | 'system';
  text: string;
}

interface BottomPanelProps {
  visible: boolean;
  activeTab: 'output' | 'terminal';
  onTabChange: (tab: 'output' | 'terminal') => void;
  onClose: () => void;
  logs: LogEntry[];
  onClearLogs: () => void;
}

export const BottomPanel: React.FC<BottomPanelProps> = ({
  visible,
  activeTab,
  onTabChange,
  onClose,
  logs,
  onClearLogs,
}) => {
  const outputRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const [termLines, setTermLines] = useState<string[]>([]);
  const [cmdInput, setCmdInput] = useState('');

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [logs]);

  useEffect(() => {
    if (termRef.current) {
      termRef.current.scrollTop = termRef.current.scrollHeight;
    }
  }, [termLines]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?channel=terminal`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.channel === 'terminal' && msg.type === 'data') {
          setTermLines((prev) => [...prev.slice(-400), msg.data]);
        }
      } catch {
        // ignore
      }
    };

    return () => {
      ws.close();
    };
  }, []);

  const sendCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cmdInput.trim() || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    setTermLines((prev) => [...prev, `> ${cmdInput}\n`]);
    wsRef.current.send(JSON.stringify({ type: 'input', data: `${cmdInput}\n` }));
    setCmdInput('');
  };

  if (!visible) return null;

  return (
    <div className="bottom-panel">
      <div className="bottom-panel-header">
        <div className="bottom-tabs">
          <button
            className={`bottom-tab ${activeTab === 'output' ? 'active' : ''}`}
            onClick={() => onTabChange('output')}
          >
            Output
          </button>
          <button
            className={`bottom-tab ${activeTab === 'terminal' ? 'active' : ''}`}
            onClick={() => onTabChange('terminal')}
          >
            Terminal
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {activeTab === 'output' ? (
            <button className="btn-ghost" title="Clear Output" onClick={onClearLogs}>
              <Trash2 size={13} />
            </button>
          ) : (
            <button className="btn-ghost" title="Clear Terminal" onClick={() => setTermLines([])}>
              <Trash2 size={13} />
            </button>
          )}
          <button className="btn-ghost" title="Close Panel" onClick={onClose}>
            <X size={14} />
          </button>
        </div>
      </div>

      {activeTab === 'output' ? (
        <div ref={outputRef} className="terminal-body">
          {logs.length === 0 ? (
            <span style={{ color: '#6e7681' }}>Analysis and postprocessing logs will stream here...</span>
          ) : (
            logs.map((entry, idx) => (
              <span
                key={idx}
                style={{
                  color:
                    entry.stream === 'stderr'
                      ? '#f14c4c'
                      : entry.stream === 'system'
                        ? '#4fc1ff'
                        : '#d4d4d4',
                }}
              >
                {entry.text}
              </span>
            ))
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
          <div ref={termRef} className="terminal-body">
            {termLines.join('')}
          </div>
          <form className="terminal-input-row" onSubmit={sendCommand}>
            <TerminalIcon size={13} color="#4ec9b0" />
            <input
              className="input-base"
              style={{ border: 'none', background: 'transparent', padding: '2px 4px', flex: 1 }}
              placeholder="Type a shell command (e.g., python --version, ls, dir) and press Enter..."
              value={cmdInput}
              onChange={(e) => setCmdInput(e.target.value)}
            />
          </form>
        </div>
      )}
    </div>
  );
};
