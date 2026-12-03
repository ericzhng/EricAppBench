import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { X, Sliders, BarChart3, FileCode2, BookOpen } from 'lucide-react';
import type { AppManifest, RunResult } from './types/appbench';
import { SidebarTree, type TabKind } from './components/SidebarTree';
import { PluginPanel } from './components/PluginPanel';
import { KnowledgePanel } from './components/KnowledgePanel';
import { ManifestEditorPanel } from './components/ManifestEditorPanel';
import { ResultsPanel } from './components/ResultsPanel';
import { BottomPanel, type LogEntry } from './components/BottomPanel';
import { SettingsModal, type PanelDockPosition } from './components/SettingsModal';
import { applyThemeToDocument, resolveTheme, type ThemeSetting } from './themes';

interface EditorTab {
  id: string;
  kind: TabKind;
  title: string;
  appId: string;
  pluginId?: string;
}

function buildInitialParams(apps: AppManifest[]): Record<string, Record<string, Record<string, unknown>>> {
  const state: Record<string, Record<string, Record<string, unknown>>> = {};
  for (const app of apps) {
    state[app.id] = {};
    for (const plugin of app.plugins) {
      state[app.id][plugin.id] = {};
      for (const ctrl of plugin.controls) {
        if (ctrl.type !== 'section' && ctrl.default !== undefined) {
          state[app.id][plugin.id][ctrl.id] = ctrl.default;
        }
      }
    }
  }
  return state;
}

export function App() {
  const [apps, setApps] = useState<AppManifest[]>([]);
  const [openAppIds, setOpenAppIds] = useState<string[]>([]);
  const [activeAppId, setActiveAppId] = useState<string | null>(null);
  const [tabsByApp, setTabsByApp] = useState<Record<string, EditorTab[]>>({});
  const [activeTabByApp, setActiveTabByApp] = useState<Record<string, string | null>>({});

  const [paramsState, setParamsState] = useState<Record<string, Record<string, Record<string, unknown>>>>(() => {
    try {
      const saved = localStorage.getItem('appbench.params');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [knowledgeCache, setKnowledgeCache] = useState<Record<string, { title: string; content: string }>>({});
  const [resultsByApp, setResultsByApp] = useState<Record<string, RunResult>>({});

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [bottomVisible, setBottomVisible] = useState(true);
  const [bottomTab, setBottomTab] = useState<'output' | 'terminal'>('output');
  const [dockPosition, setDockPosition] = useState<PanelDockPosition>(() => {
    return (localStorage.getItem('appbench.dockPosition') as PanelDockPosition) || 'bottom';
  });

  const [themeSetting, setThemeSetting] = useState<ThemeSetting>(() => {
    return (localStorage.getItem('appbench.theme') as ThemeSetting) || 'system';
  });
  const [osPrefersDark, setOsPrefersDark] = useState<boolean>(() =>
    window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)').matches : true
  );

  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [runningAppId, setRunningAppId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [dragAppId, setDragAppId] = useState<string | null>(null);
  const [dragOverAppId, setDragOverAppId] = useState<string | null>(null);
  const [dragTabId, setDragTabId] = useState<string | null>(null);
  const [dragOverTabId, setDragOverTabId] = useState<string | null>(null);

  // Listen to OS color scheme changes
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setOsPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme = useMemo(() => resolveTheme(themeSetting, osPrefersDark), [themeSetting, osPrefersDark]);

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
    localStorage.setItem('appbench.theme', themeSetting);
  }, [resolvedTheme, themeSetting]);

  useEffect(() => {
    localStorage.setItem('appbench.dockPosition', dockPosition);
  }, [dockPosition]);

  useEffect(() => {
    try {
      localStorage.setItem('appbench.params', JSON.stringify(paramsState));
    } catch {
      // ignore storage quota errors
    }
  }, [paramsState]);

  const loadApps = useCallback(async () => {
    const res = await fetch('/api/apps');
    const data = (await res.json()) as { apps: AppManifest[] };
    const loaded = data.apps || [];
    setApps(loaded);
    setKnowledgeCache({});

    setParamsState((prev) => {
      const defaults = buildInitialParams(loaded);
      const merged: typeof defaults = {};
      for (const app of loaded) {
        merged[app.id] = {};
        for (const plugin of app.plugins) {
          merged[app.id][plugin.id] = {
            ...(defaults[app.id]?.[plugin.id] || {}),
            ...(prev[app.id]?.[plugin.id] || {}),
          };
        }
      }
      return merged;
    });

    if (loaded.length > 0 && !activeAppId) {
      const first = loaded[0];
      setActiveAppId(first.id);
      setOpenAppIds((prev) => (prev.includes(first.id) ? prev : [...prev, first.id]));
      if (first.plugins.length > 0) {
        const firstTab: EditorTab = {
          id: `plugin:${first.id}:${first.plugins[0].id}`,
          kind: 'plugin',
          title: first.plugins[0].name,
          appId: first.id,
          pluginId: first.plugins[0].id,
        };
        setTabsByApp((prev) => ({ ...prev, [first.id]: [firstTab] }));
        setActiveTabByApp((prev) => ({ ...prev, [first.id]: firstTab.id }));
      }
    }
  }, [activeAppId]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  const appsRef = React.useRef<AppManifest[]>([]);
  appsRef.current = apps;
  const pendingPostprocessRef = React.useRef<Record<string, boolean>>({});

  useEffect(() => {
    let disposed = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${protocol}//${window.location.host}/ws?channel=output`);
      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.channel === 'output' && msg.type === 'log') {
            setLogs((prev) => [...prev.slice(-800), { stream: msg.stream || 'stdout', text: msg.text || '' }]);
          } else if (msg.channel === 'output' && msg.type === 'status' && msg.result) {
            const result = msg.result as RunResult;
            setResultsByApp((prev) => ({ ...prev, [result.appId]: result }));
            setRunningAppId((curr) => (curr === result.appId ? null : curr));
            const shouldOpenResults = pendingPostprocessRef.current[result.runId];
            delete pendingPostprocessRef.current[result.runId];
            if (shouldOpenResults && result.artifacts && result.artifacts.length > 0) {
              const target = appsRef.current.find((a) => a.id === result.appId);
              if (target) {
                openTab({
                  id: `results:${target.id}`,
                  kind: 'results',
                  title: 'Results',
                  appId: target.id,
                });
              }
            }
          }
        } catch {
          // ignore
        }
      };
      ws.onclose = () => {
        if (!disposed) {
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  const openTab = useCallback((tab: EditorTab) => {
    setOpenAppIds((prev) => (prev.includes(tab.appId) ? prev : [...prev, tab.appId]));
    setActiveAppId(tab.appId);
    setTabsByApp((prev) => {
      const appTabs = prev[tab.appId] || [];
      if (appTabs.some((t) => t.id === tab.id)) return prev;
      return { ...prev, [tab.appId]: [...appTabs, tab] };
    });
    setActiveTabByApp((prev) => ({ ...prev, [tab.appId]: tab.id }));
  }, []);

  const closeTab = (appId: string, tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setTabsByApp((prev) => {
      const appTabs = prev[appId] || [];
      const next = appTabs.filter((t) => t.id !== tabId);
      setActiveTabByApp((prevActive) => {
        if (prevActive[appId] !== tabId) return prevActive;
        return { ...prevActive, [appId]: next.length > 0 ? next[next.length - 1].id : null };
      });
      return { ...prev, [appId]: next };
    });
  };

  const reorderList = <T,>(list: T[], fromIdx: number, toIdx: number): T[] => {
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return list;
    const next = [...list];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    return next;
  };

  const handleDropAppTab = (targetAppId: string) => {
    if (!dragAppId || dragAppId === targetAppId) return;
    setOpenAppIds((prev) => reorderList(prev, prev.indexOf(dragAppId), prev.indexOf(targetAppId)));
    setDragAppId(null);
    setDragOverAppId(null);
  };

  const handleDropInnerTab = (appId: string, targetTabId: string) => {
    if (!dragTabId || dragTabId === targetTabId) return;
    setTabsByApp((prev) => {
      const appTabs = prev[appId] || [];
      const fromIdx = appTabs.findIndex((t) => t.id === dragTabId);
      const toIdx = appTabs.findIndex((t) => t.id === targetTabId);
      return { ...prev, [appId]: reorderList(appTabs, fromIdx, toIdx) };
    });
    setDragTabId(null);
    setDragOverTabId(null);
  };

  const closeAppWorkspace = (appId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenAppIds((prev) => {
      const idx = prev.indexOf(appId);
      const next = prev.filter((id) => id !== appId);
      if (activeAppId === appId) {
        const fallback = next[idx] || next[idx - 1] || next[0] || null;
        setActiveAppId(fallback);
      }
      return next;
    });
  };

  const handleSelectApp = (app: AppManifest) => {
    setOpenAppIds((prev) => (prev.includes(app.id) ? prev : [...prev, app.id]));
    setActiveAppId(app.id);
    const existing = tabsByApp[app.id] || [];
    if (existing.length === 0) {
      if (app.plugins.length > 0) {
        const firstPlugin = app.plugins[0];
        openTab({
          id: `plugin:${app.id}:${firstPlugin.id}`,
          kind: 'plugin',
          title: firstPlugin.name,
          appId: app.id,
          pluginId: firstPlugin.id,
        });
      } else {
        handleSelectKnowledge(app);
      }
    }
  };

  const handleSelectPlugin = (app: AppManifest, pluginId: string) => {
    const plugin = app.plugins.find((p) => p.id === pluginId);
    if (!plugin) return;
    openTab({
      id: `plugin:${app.id}:${plugin.id}`,
      kind: 'plugin',
      title: plugin.name,
      appId: app.id,
      pluginId: plugin.id,
    });
  };

  const handleSelectKnowledge = async (app: AppManifest) => {
    openTab({
      id: `knowledge:${app.id}`,
      kind: 'knowledge',
      title: 'Knowledge',
      appId: app.id,
    });
    if (!knowledgeCache[app.id]) {
      const res = await fetch(`/api/apps/${app.id}/knowledge`);
      if (res.ok) {
        const data = await res.json();
        setKnowledgeCache((prev) => ({ ...prev, [app.id]: data }));
      }
    }
  };

  const handleSelectManifest = (app: AppManifest) => {
    openTab({
      id: `manifest:${app.id}`,
      kind: 'manifest',
      title: 'appbench.json',
      appId: app.id,
    });
  };

  const handleSelectResults = (app: AppManifest) => {
    openTab({
      id: `results:${app.id}`,
      kind: 'results',
      title: 'Results',
      appId: app.id,
    });
  };

  const handleParamChange = (appId: string, pluginId: string, controlId: string, value: unknown) => {
    setParamsState((prev) => ({
      ...prev,
      [appId]: {
        ...(prev[appId] || {}),
        [pluginId]: {
          ...(prev[appId]?.[pluginId] || {}),
          [controlId]: value,
        },
      },
    }));
  };

  const handleApplyPreset = (appId: string, pluginId: string, presetValues: Record<string, unknown>) => {
    setParamsState((prev) => ({
      ...prev,
      [appId]: {
        ...(prev[appId] || {}),
        [pluginId]: {
          ...(prev[appId]?.[pluginId] || {}),
          ...presetValues,
        },
      },
    }));
  };

  const handleResetPlugin = (app: AppManifest, pluginId: string) => {
    const plugin = app.plugins.find((p) => p.id === pluginId);
    if (!plugin) return;
    const defaults: Record<string, unknown> = {};
    for (const c of plugin.controls) {
      if (c.type !== 'section' && c.default !== undefined) {
        defaults[c.id] = c.default;
      }
    }
    setParamsState((prev) => ({
      ...prev,
      [app.id]: {
        ...(prev[app.id] || {}),
        [pluginId]: defaults,
      },
    }));
  };

  const handleRunApp = async (appId: string, runPostprocess: boolean) => {
    const targetApp = apps.find((a) => a.id === appId);
    if (!targetApp) return;

    setRunningAppId(appId);
    setBottomVisible(true);
    setBottomTab('output');

    const byPlugin = paramsState[appId] || {};
    const flat: Record<string, unknown> = {};
    for (const pVals of Object.values(byPlugin)) {
      Object.assign(flat, pVals);
    }

    try {
      const res = await fetch(`/api/apps/${appId}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params: flat, byPlugin, runPostprocess }),
      });
      if (!res.ok) {
        setRunningAppId(null);
        return;
      }
      const data = (await res.json()) as { runId?: string };
      if (data.runId) {
        pendingPostprocessRef.current[data.runId] = runPostprocess;
      }
    } catch {
      setRunningAppId(null);
    }
  };

  const handleLoadRun = async (appId: string, runId: string) => {
    const res = await fetch(`/api/apps/${appId}/runs/${encodeURIComponent(runId)}`);
    if (res.ok) {
      const result = (await res.json()) as RunResult;
      setResultsByApp((prev) => ({ ...prev, [appId]: result }));
    }
  };

  const handleCancelApp = async (appId: string) => {
    try {
      await fetch(`/api/apps/${appId}/cancel`, { method: 'POST' });
    } catch {
      // ignore
    }
  };

  const handleSaveManifest = async (appId: string, updated: AppManifest) => {
    const res = await fetch(`/api/apps/${appId}/manifest`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updated),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to save manifest');
    }
    await loadApps();
  };

  const activeApp = useMemo(() => apps.find((a) => a.id === activeAppId) || null, [apps, activeAppId]);
  const activeAppTabs = useMemo(() => (activeAppId ? tabsByApp[activeAppId] || [] : []), [tabsByApp, activeAppId]);
  const activeTabId = activeAppId ? activeTabByApp[activeAppId] || null : null;
  const activeTab = useMemo(
    () => activeAppTabs.find((t) => t.id === activeTabId) || null,
    [activeAppTabs, activeTabId]
  );

  const renderTabIcon = (kind: TabKind) => {
    switch (kind) {
      case 'plugin':
        return <Sliders size={13} color="#c586c0" />;
      case 'knowledge':
        return <BookOpen size={13} color="#dcdcaa" />;
      case 'results':
        return <BarChart3 size={13} color="#4ec9b0" />;
      case 'manifest':
        return <FileCode2 size={13} color="#ce9178" />;
    }
  };

  const panelNode = (
    <BottomPanel
      visible={bottomVisible}
      activeTab={bottomTab}
      onTabChange={setBottomTab}
      onClose={() => setBottomVisible(false)}
      logs={logs}
      onClearLogs={() => setLogs([])}
      dockPosition={dockPosition}
      onChangeDockPosition={setDockPosition}
      theme={resolvedTheme}
    />
  );

  return (
    <div className="vscode-shell">
      {/* Top Title Bar */}
      <header className="titlebar">
        <div className="titlebar-left">
          <i className="codicon codicon-rocket" style={{ color: 'var(--accent)', fontSize: 16 }} />
          <span>AppBench</span>
          <span className="titlebar-badge">Engineering &amp; Analysis Hub</span>
        </div>
      </header>

      {/* Main VS Code Workbench */}
      <div className="workbench-body">
        <nav className="activity-bar">
          <div className="activity-group">
            <button
              className={`activity-btn ${sidebarOpen ? 'active' : ''}`}
              title="Toggle Tools Explorer"
              onClick={() => setSidebarOpen((v) => !v)}
            >
              <i className="codicon codicon-files" />
            </button>
          </div>

          <div className="activity-group">
            <button
              className="activity-btn"
              title="Settings & Color Theme"
              onClick={() => setSettingsOpen(true)}
            >
              <i className="codicon codicon-settings-gear" />
            </button>
          </div>
        </nav>

        {sidebarOpen && (
          <SidebarTree
            apps={apps}
            activeAppId={activeAppId}
            selectedTabId={activeTabId}
            onSelectApp={handleSelectApp}
            onSelectPlugin={handleSelectPlugin}
            onSelectKnowledge={handleSelectKnowledge}
            onSelectManifest={handleSelectManifest}
            onSelectResults={handleSelectResults}
          />
        )}

        <div className="main-area-wrapper">
          {dockPosition === 'left' && panelNode}

          <main className="main-column">
            {/* Big App Switcher Tabs */}
            {openAppIds.length > 0 && (
              <div className="app-switcher-bar">
                {openAppIds.map((appId) => {
                  const appObj = apps.find((a) => a.id === appId);
                  if (!appObj) return null;
                  const isActive = appId === activeAppId;
                  return (
                    <div
                      key={appId}
                      draggable
                      onDragStart={(e) => {
                        setDragAppId(appId);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', appId);
                      }}
                      onDragOver={(e) => {
                        if (!dragAppId) return;
                        e.preventDefault();
                        if (dragOverAppId !== appId) setDragOverAppId(appId);
                      }}
                      onDragLeave={() => {
                        if (dragOverAppId === appId) setDragOverAppId(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropAppTab(appId);
                      }}
                      onDragEnd={() => {
                        setDragAppId(null);
                        setDragOverAppId(null);
                      }}
                      className={`app-switcher-tab ${isActive ? 'active' : ''} ${dragAppId === appId ? 'dragging' : ''} ${dragOverAppId === appId && dragAppId !== appId ? 'drag-over' : ''}`}
                      onClick={() => setActiveAppId(appId)}
                    >
                      <span className="app-switcher-title">{appObj.name}</span>
                      {appObj.execution?.language && (
                        <span className="app-switcher-lang">{appObj.execution.language}</span>
                      )}
                      <button
                        className="tab-close"
                        title={`Close ${appObj.name}`}
                        onClick={(e) => closeAppWorkspace(appId, e)}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Inner Tabs for Active App */}
            {activeApp && (
              <div className="tabs-bar">
                {activeAppTabs.map((tab) => (
                  <div
                    key={tab.id}
                    draggable
                    onDragStart={(e) => {
                      setDragTabId(tab.id);
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', tab.id);
                    }}
                    onDragOver={(e) => {
                      if (!dragTabId) return;
                      e.preventDefault();
                      if (dragOverTabId !== tab.id) setDragOverTabId(tab.id);
                    }}
                    onDragLeave={() => {
                      if (dragOverTabId === tab.id) setDragOverTabId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropInnerTab(activeApp.id, tab.id);
                    }}
                    onDragEnd={() => {
                      setDragTabId(null);
                      setDragOverTabId(null);
                    }}
                    className={`editor-tab ${activeTabId === tab.id ? 'active' : ''} ${dragTabId === tab.id ? 'dragging' : ''} ${dragOverTabId === tab.id && dragTabId !== tab.id ? 'drag-over' : ''}`}
                    onClick={() => setActiveTabByApp((prev) => ({ ...prev, [activeApp.id]: tab.id }))}
                  >
                    {renderTabIcon(tab.kind)}
                    <span>{tab.title}</span>
                    <button className="tab-close" onClick={(e) => closeTab(activeApp.id, tab.id, e)}>
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Middle Active Panel */}
            <div className="editor-content">
              {(!activeApp || !activeTab) && (
                <div style={{ maxWidth: 680, marginTop: 32 }}>
                  <h1 style={{ color: 'var(--text-bright)', marginBottom: 8 }}>Welcome to AppBench</h1>
                  <p style={{ color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    Select a tool or plugin from the left Explorer tree to open its workspace, configure parameters,
                    read its Knowledge Page, customize UI controls in <code>appbench.json</code>, or run analysis and
                    postprocessing.
                  </p>
                </div>
              )}

              {activeTab?.kind === 'knowledge' && activeTab.appId && (() => {
                const app = apps.find((a) => a.id === activeTab.appId);
                const kb = knowledgeCache[activeTab.appId];
                return (
                  <KnowledgePanel
                    title={kb?.title || `${app?.name || activeTab.appId} Knowledge`}
                    subtitle={`${app?.name || ''} · Knowledge Page`}
                    markdown={kb?.content || 'Loading...'}
                  />
                );
              })()}

              {activeTab?.kind === 'plugin' && activeTab.appId && activeTab.pluginId && (() => {
                const app = apps.find((a) => a.id === activeTab.appId);
                const plugin = app?.plugins.find((p) => p.id === activeTab.pluginId);
                if (!app || !plugin) return <div>Plugin not found.</div>;
                return (
                  <PluginPanel
                    app={app}
                    plugin={plugin}
                    values={paramsState[app.id]?.[plugin.id] || {}}
                    onChange={(ctrlId, val) => handleParamChange(app.id, plugin.id, ctrlId, val)}
                    onApplyPreset={(presetVals) => handleApplyPreset(app.id, plugin.id, presetVals)}
                    onResetPlugin={() => handleResetPlugin(app, plugin.id)}
                    onRunApp={() => handleRunApp(app.id, true)}
                    onCancelApp={() => handleCancelApp(app.id)}
                    isRunning={runningAppId === app.id}
                  />
                );
              })()}

              {activeTab?.kind === 'manifest' && activeTab.appId && (() => {
                const app = apps.find((a) => a.id === activeTab.appId);
                if (!app) return <div>App not found.</div>;
                return <ManifestEditorPanel app={app} onSave={(u) => handleSaveManifest(app.id, u)} />;
              })()}

              {activeTab?.kind === 'results' && activeTab.appId && (() => {
                const app = apps.find((a) => a.id === activeTab.appId);
                if (!app) return <div>App not found.</div>;
                return (
                  <ResultsPanel
                    app={app}
                    result={resultsByApp[app.id] || null}
                    onSelectRun={(runId) => handleLoadRun(app.id, runId)}
                  />
                );
              })()}
            </div>

            {dockPosition === 'bottom' && panelNode}
          </main>

          {dockPosition === 'right' && panelNode}
        </div>
      </div>

      {/* Bottom VS Code Status Bar */}
      <footer className="statusbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, height: '100%' }}>
          <span className="statusbar-item">
            <i className="codicon codicon-remote" /> AppBench Hub
          </span>
          {activeApp && <span className="statusbar-item">Active: {activeApp.name}</span>}
          {runningAppId && (
            <span className="statusbar-item">
              <i className="codicon codicon-sync codicon-modifier-spin" /> Running {runningAppId}...
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: '100%' }}>
          <span
            className="statusbar-item"
            title="Change Color Theme"
            onClick={() => setSettingsOpen(true)}
          >
            <i className="codicon codicon-color-mode" />
            {themeSetting === 'system' ? `Auto (${resolvedTheme.label.split(' (')[0]})` : resolvedTheme.label}
          </span>
          <span
            className="statusbar-item"
            title="Toggle Output / Terminal Panel"
            onClick={() => setBottomVisible((v) => !v)}
          >
            <i className="codicon codicon-terminal" />
            {bottomVisible ? 'Hide Panel' : 'Show Panel'}
          </span>
        </div>
      </footer>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        themeSetting={themeSetting}
        onChangeTheme={setThemeSetting}
        osPrefersDark={osPrefersDark}
        dockPosition={dockPosition}
        onChangeDockPosition={(pos) => {
          setDockPosition(pos);
          setBottomVisible(true);
        }}
      />
    </div>
  );
}

export default App;
