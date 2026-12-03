import React, { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { ThemePalette } from '../themes';
import type { PanelDockPosition } from './SettingsModal';

export interface LogEntry {
  stream: 'stdout' | 'stderr' | 'system';
  text: string;
}

interface TerminalSession {
  id: string;
  name: string;
}

interface BottomPanelProps {
  visible: boolean;
  activeTab: 'output' | 'terminal';
  onTabChange: (tab: 'output' | 'terminal') => void;
  onClose: () => void;
  logs: LogEntry[];
  onClearLogs: () => void;
  dockPosition: PanelDockPosition;
  onChangeDockPosition: (pos: PanelDockPosition) => void;
  theme: ThemePalette;
}

const XtermInstance: React.FC<{
  sessionId: string;
  active: boolean;
  theme: ThemePalette;
  panelSizeSignal: string;
}> = ({ active, theme, panelSizeSignal }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "'Cascadia Code', 'Fira Code', Consolas, 'Courier New', monospace",
      theme: theme.xterm,
      convertEol: true,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    termRef.current = term;
    fitRef.current = fitAddon;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws?channel=terminal`);
    wsRef.current = ws;

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.channel === 'terminal' && msg.type === 'data') {
          term.write(msg.data);
        }
      } catch {
        // ignore
      }
    };

    // Line-buffered interactive shell bridge with command history & Ctrl+C
    let currentLine = '';
    const history: string[] = [];
    let historyIdx = -1;

    const replaceCurrentLine = (nextLine: string) => {
      const clearSeq = '\b \b'.repeat(currentLine.length);
      term.write(clearSeq + nextLine);
      currentLine = nextLine;
    };

    term.onData((data) => {
      if (ws.readyState !== WebSocket.OPEN) return;

      if (data === '\r') {
        term.write('\r\n');
        if (currentLine.trim()) {
          history.unshift(currentLine);
          historyIdx = -1;
        }
        ws.send(JSON.stringify({ type: 'input', data: `${currentLine}\n` }));
        currentLine = '';
      } else if (data === '\u007f' || data === '\b') {
        if (currentLine.length > 0) {
          currentLine = currentLine.slice(0, -1);
          term.write('\b \b');
        }
      } else if (data === '\u0003') {
        // Ctrl+C
        term.write('^C\r\n');
        currentLine = '';
        ws.send(JSON.stringify({ type: 'input', data: '\u0003' }));
      } else if (data === '\u001b[A') {
        // Up arrow
        if (history.length > 0 && historyIdx + 1 < history.length) {
          historyIdx += 1;
          replaceCurrentLine(history[historyIdx]);
        }
      } else if (data === '\u001b[B') {
        // Down arrow
        if (historyIdx > 0) {
          historyIdx -= 1;
          replaceCurrentLine(history[historyIdx]);
        } else if (historyIdx === 0) {
          historyIdx = -1;
          replaceCurrentLine('');
        }
      } else if (data >= ' ' || data === '\t') {
        currentLine += data;
        term.write(data);
      }
    });

    const onWindowResize = () => fitAddon.fit();
    window.addEventListener('resize', onWindowResize);

    return () => {
      window.removeEventListener('resize', onWindowResize);
      ws.close();
      term.dispose();
    };
  }, []);

  // Update xterm theme live when user switches VS Code theme
  useEffect(() => {
    if (termRef.current) {
      termRef.current.options.theme = theme.xterm;
    }
  }, [theme]);

  // Refit whenever panel resizes, docks, or becomes active
  useEffect(() => {
    if (active && fitRef.current) {
      const id = requestAnimationFrame(() => {
        fitRef.current?.fit();
      });
      return () => cancelAnimationFrame(id);
    }
  }, [active, panelSizeSignal]);

  return (
    <div
      ref={containerRef}
      className="terminal-xterm-host"
      style={{ display: active ? 'block' : 'none' }}
    />
  );
};

export const BottomPanel: React.FC<BottomPanelProps> = ({
  visible,
  activeTab,
  onTabChange,
  onClose,
  logs,
  onClearLogs,
  dockPosition,
  onChangeDockPosition,
  theme,
}) => {
  const outputRef = useRef<HTMLDivElement>(null);
  const [sessions, setSessions] = useState<TerminalSession[]>([{ id: 'term-1', name: 'shell' }]);
  const [activeSessionId, setActiveSessionId] = useState('term-1');

  const [panelHeight, setPanelHeight] = useState(250);
  const [panelWidth, setPanelWidth] = useState(380);
  const [maximized, setMaximized] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (outputRef.current) {
      outputRef.current.scrollTop = outputRef.current.scrollHeight;
    }
  }, [logs]);

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    const startX = e.clientX;
    const startY = e.clientY;
    const startH = panelHeight;
    const startW = panelWidth;

    const onMouseMove = (moveEvent: MouseEvent) => {
      if (dockPosition === 'bottom') {
        const delta = startY - moveEvent.clientY;
        setPanelHeight(Math.max(130, Math.min(window.innerHeight - 160, startH + delta)));
      } else if (dockPosition === 'right') {
        const delta = startX - moveEvent.clientX;
        setPanelWidth(Math.max(240, Math.min(window.innerWidth - 320, startW + delta)));
      } else if (dockPosition === 'left') {
        const delta = moveEvent.clientX - startX;
        setPanelWidth(Math.max(240, Math.min(window.innerWidth - 320, startW + delta)));
      }
    };

    const onMouseUp = () => {
      setDragging(false);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const addTerminalSession = () => {
    const id = `term-${Date.now()}`;
    setSessions((prev) => [...prev, { id, name: `shell ${prev.length + 1}` }]);
    setActiveSessionId(id);
    onTabChange('terminal');
  };

  const killTerminalSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (next.length === 0) {
        const fallback = { id: `term-${Date.now()}`, name: 'shell' };
        setActiveSessionId(fallback.id);
        return [fallback];
      }
      if (activeSessionId === id) {
        setActiveSessionId(next[next.length - 1].id);
      }
      return next;
    });
  };

  if (!visible) return null;

  const panelStyle: React.CSSProperties =
    dockPosition === 'bottom'
      ? { height: maximized ? '65vh' : panelHeight, width: '100%' }
      : { width: maximized ? '55vw' : panelWidth, height: '100%' };

  const sizeSignal = `${dockPosition}-${panelHeight}-${panelWidth}-${maximized}`;

  return (
    <>
      {dockPosition === 'bottom' && (
        <div
          className={`dock-resizer-horizontal ${dragging ? 'dragging' : ''}`}
          onMouseDown={startResize}
          title="Drag to resize panel"
        />
      )}
      {dockPosition === 'right' && (
        <div
          className={`dock-resizer-vertical ${dragging ? 'dragging' : ''}`}
          onMouseDown={startResize}
          title="Drag to resize panel"
        />
      )}

      <div className="bottom-panel" style={panelStyle}>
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

          <div className="panel-actions">
            {activeTab === 'terminal' ? (
              <>
                <button className="btn-ghost" title="New Terminal" onClick={addTerminalSession}>
                  <i className="codicon codicon-add" />
                </button>
                <button
                  className="btn-ghost"
                  title="Kill Terminal"
                  onClick={() => killTerminalSession(activeSessionId)}
                >
                  <i className="codicon codicon-trash" />
                </button>
              </>
            ) : (
              <button className="btn-ghost" title="Clear Output" onClick={onClearLogs}>
                <i className="codicon codicon-clear-all" />
              </button>
            )}

            <button
              className="btn-ghost"
              title="Dock Panel Left"
              onClick={() => onChangeDockPosition('left')}
              style={{ color: dockPosition === 'left' ? 'var(--accent)' : undefined }}
            >
              <i className="codicon codicon-layout-panel-left" />
            </button>
            <button
              className="btn-ghost"
              title="Dock Panel Bottom"
              onClick={() => onChangeDockPosition('bottom')}
              style={{ color: dockPosition === 'bottom' ? 'var(--accent)' : undefined }}
            >
              <i className="codicon codicon-layout-panel" />
            </button>
            <button
              className="btn-ghost"
              title="Dock Panel Right"
              onClick={() => onChangeDockPosition('right')}
              style={{ color: dockPosition === 'right' ? 'var(--accent)' : undefined }}
            >
              <i className="codicon codicon-layout-panel-right" />
            </button>

            <button
              className="btn-ghost"
              title={maximized ? 'Restore Panel Size' : 'Maximize Panel Size'}
              onClick={() => setMaximized((m) => !m)}
            >
              <i className={`codicon ${maximized ? 'codicon-chevron-down' : 'codicon-chevron-up'}`} />
            </button>
            <button className="btn-ghost" title="Close Panel" onClick={onClose}>
              <i className="codicon codicon-close" />
            </button>
          </div>
        </div>

        {activeTab === 'output' ? (
          <div ref={outputRef} className="output-body">
            {logs.length === 0 ? (
              <span style={{ color: 'var(--text-muted)' }}>
                Analysis and postprocessing logs will stream here...
              </span>
            ) : (
              logs.map((entry, idx) => (
                <span
                  key={idx}
                  style={{
                    color:
                      entry.stream === 'stderr'
                        ? '#f14c4c'
                        : entry.stream === 'system'
                          ? 'var(--accent)'
                          : 'var(--text-primary)',
                  }}
                >
                  {entry.text}
                </span>
              ))
            )}
          </div>
        ) : (
          <div className="terminal-workspace">
            {sessions.map((s) => (
              <XtermInstance
                key={s.id}
                sessionId={s.id}
                active={s.id === activeSessionId}
                theme={theme}
                panelSizeSignal={sizeSignal}
              />
            ))}
            {sessions.length > 1 && (
              <div className="terminal-list-sidebar">
                {sessions.map((s) => (
                  <div
                    key={s.id}
                    className={`terminal-instance-item ${s.id === activeSessionId ? 'active' : ''}`}
                    onClick={() => setActiveSessionId(s.id)}
                  >
                    <span>
                      <i className="codicon codicon-terminal" style={{ marginRight: 6, fontSize: 12 }} />
                      {s.name}
                    </span>
                    <button
                      className="btn-ghost"
                      style={{ padding: 2 }}
                      onClick={(e) => {
                        e.stopPropagation();
                        killTerminalSession(s.id);
                      }}
                    >
                      <i className="codicon codicon-trash" style={{ fontSize: 11 }} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {dockPosition === 'left' && (
        <div
          className={`dock-resizer-vertical ${dragging ? 'dragging' : ''}`}
          onMouseDown={startResize}
          title="Drag to resize panel"
        />
      )}
    </>
  );
};
