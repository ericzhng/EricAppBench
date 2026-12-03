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
  profileId: string;
}

interface ShellProfile {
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
  profileId: string;
  active: boolean;
  theme: ThemePalette;
  panelSizeSignal: string;
}> = ({ profileId, active, theme, panelSizeSignal }) => {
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
      convertEol: false,
    });
    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    term.open(containerRef.current);
    fitAddon.fit();

    termRef.current = term;
    fitRef.current = fitAddon;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const params = new URLSearchParams({
      channel: 'terminal',
      cols: String(term.cols || 80),
      rows: String(term.rows || 24),
    });
    if (profileId) params.set('profile', profileId);

    const ws = new WebSocket(`${protocol}//${window.location.host}/ws?${params.toString()}`);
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

    const dataDisp = term.onData((data) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'input', data }));
      }
    });

    const resizeDisp = term.onResize(({ cols, rows }) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'resize', cols, rows }));
      }
    });

    const onWindowResize = () => fitAddon.fit();
    window.addEventListener('resize', onWindowResize);

    return () => {
      window.removeEventListener('resize', onWindowResize);
      dataDisp.dispose();
      resizeDisp.dispose();
      ws.close();
      term.dispose();
    };
  }, [profileId]);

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
  const [profiles, setProfiles] = useState<ShellProfile[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string>('');
  const [sessions, setSessions] = useState<TerminalSession[]>([{ id: 'term-1', name: 'PowerShell', profileId: '' }]);
  const [activeSessionId, setActiveSessionId] = useState('term-1');

  useEffect(() => {
    fetch('/api/terminal/profiles')
      .then((r) => (r.ok ? r.json() : { profiles: [], defaultProfileId: '' }))
      .then((data: { profiles?: ShellProfile[]; defaultProfileId?: string }) => {
        const list = data.profiles || [];
        setProfiles(list);
        const defId = data.defaultProfileId || list[0]?.id || '';
        setSelectedProfileId(defId);
        const defName = list.find((p) => p.id === defId)?.name || 'shell';
        setSessions((prev) =>
          prev.map((s) => (s.id === 'term-1' && !s.profileId ? { ...s, name: defName, profileId: defId } : s))
        );
      })
      .catch(() => {});
  }, []);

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

  const addTerminalSession = (profileOverride?: string) => {
    const pid = profileOverride || selectedProfileId;
    const pName = profiles.find((p) => p.id === pid)?.name || 'shell';
    const id = `term-${Date.now()}`;
    setSessions((prev) => [...prev, { id, name: pName, profileId: pid }]);
    setActiveSessionId(id);
    onTabChange('terminal');
  };

  const killTerminalSession = (id: string) => {
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      if (next.length === 0) {
        const pName = profiles.find((p) => p.id === selectedProfileId)?.name || 'shell';
        const fallback = { id: `term-${Date.now()}`, name: pName, profileId: selectedProfileId };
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
                {profiles.length > 0 && (
                  <select
                    className="input-base"
                    style={{ width: 145, padding: '2px 6px', fontSize: 11.5, marginRight: 4 }}
                    value={selectedProfileId}
                    onChange={(e) => setSelectedProfileId(e.target.value)}
                    title="Select shell profile for new terminals"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                )}
                <button className="btn-ghost" title="New Terminal" onClick={() => addTerminalSession()}>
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
                profileId={s.profileId}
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
