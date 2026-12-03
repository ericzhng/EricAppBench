import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Play,
  FastForward,
  Terminal as TerminalIcon,
  FolderTree,
  BookOpen,
  PlusSquare,
  X,
  Sliders,
  BarChart3,
  FileCode2,
  Cpu,
} from 'lucide-react';
import type { AppManifest, RunResult } from './types/appbench';
import { SidebarTree, type TabKind } from './components/SidebarTree';
import { PluginPanel } from './components/PluginPanel';
import { KnowledgePanel } from './components/KnowledgePanel';
import { ManifestEditorPanel } from './components/ManifestEditorPanel';
import { ResultsPanel } from './components/ResultsPanel';
import { BottomPanel, type LogEntry } from './components/BottomPanel';
import { AddAppModal } from './components/AddAppModal';

interface EditorTab {
  id: string;
  kind: TabKind;
  title: string;
  appId?: string;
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
  const [activeAppId, setActiveAppId] = useState<string | null>(null);
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  // paramsState[appId][pluginId][controlId] = value
  const [paramsState, setParamsState] = useState<Record<string, Record<string, Record<string, unknown>>>>({});
  const [knowledgeCache, setKnowledgeCache] = useState<Record<string, { title: string; content: string }>>({});
  const [resultsByApp, setResultsByApp] = useState<Record<string, RunResult>>({});

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [bottomVisible, setBottomVisible] = useState(true);
  const [bottomTab, setBottomTab] = useState<'output' | 'terminal'>('output');
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [runningAppId, setRunningAppId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const loadApps = useCallback(async () => {
    const res = await fetch('/api/apps');
    const data = (await res.json()) as { apps: AppManifest[] };
    const loaded = data.apps || [];
    setApps(loaded);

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
      if (first.plugins.length > 0) {
        const firstTab: EditorTab = {
          id: `plugin:${first.id}:${first.plugins[0].id}`,
          kind: 'plugin',
          title: `${first.name} · ${first.plugins[0].name}`,
          appId: first.id,
          pluginId: first.plugins[0].id,
        };
        setTabs([firstTab]);
        setActiveTabId(firstTab.id);
      }
    }
  }, [activeAppId]);

  useEffect(() => {
    loadApps();
  }, [loadApps]);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws?channel=output`);
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.channel === 'output' && msg.type === 'log') {
          setLogs((prev) => [...prev.slice(-800), { stream: msg.stream || 'stdout', text: msg.text || '' }]);
        }
      } catch {
        // ignore
      }
    };
    return () => ws.close();
  }, []);

  const openTab = useCallback((tab: EditorTab) => {
    setTabs((prev) => (prev.some((t) => t.id === tab.id) ? prev : [...prev, tab]));
    setActiveTabId(tab.id);
    if (tab.appId) setActiveAppId(tab.appId);
  }, []);

  const closeTab = (tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setTabs((prev) => {
      const next = prev.filter((t) => t.id !== tabId);
      if (activeTabId === tabId) {
        setActiveTabId(next.length > 0 ? next[next.length - 1].id : null);
      }
      return next;
    });
  };

  const handleSelectPlugin = (app: AppManifest, pluginId: string) => {
    const plugin = app.plugins.find((p) => p.id === pluginId);
    if (!plugin) return;
    openTab({
      id: `plugin:${app.id}:${plugin.id}`,
      kind: 'plugin',
      title: `${app.name} · ${plugin.name}`,
      appId: app.id,
      pluginId: plugin.id,
    });
  };

  const handleSelectKnowledge = async (app: AppManifest) => {
    openTab({
      id: `knowledge:${app.id}`,
      kind: 'knowledge',
      title: `${app.name} · Knowledge`,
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

  const handleOpenHubGuide = async () => {
    openTab({
      id: 'hub-guide',
      kind: 'hub-guide',
      title: 'Hub Guide · Adding Tools',
    });
    if (!knowledgeCache['__hub__']) {
      const res = await fetch('/api/docs/adding-tools');
      if (res.ok) {
        const data = await res.json();
        setKnowledgeCache((prev) => ({ ...prev, __hub__: data }));
      }
    }
  };

  const handleSelectManifest = (app: AppManifest) => {
    openTab({
      id: `manifest:${app.id}`,
      kind: 'manifest',
      title: `${app.id}/appbench.json`,
      appId: app.id,
    });
  };

  const handleSelectResults = (app: AppManifest) => {
    openTab({
      id: `results:${app.id}`,
      kind: 'results',
      title: `${app.name} · Results`,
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
      const result = (await res.json()) as RunResult;
      setResultsByApp((prev) => ({ ...prev, [appId]: result }));
      if (runPostprocess && result.artifacts && result.artifacts.length > 0) {
        handleSelectResults(targetApp);
      }
    } finally {
      setRunningAppId(null);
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

  const handleCreateApp = async (manifest: AppManifest) => {
    const res = await fetch('/api/apps', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(manifest),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to create app');
    }
    await loadApps();
    setActiveAppId(manifest.id);
    if (manifest.plugins[0]) {
      handleSelectPlugin(manifest, manifest.plugins[0].id);
    }
  };

  const activeApp = useMemo(() => apps.find((a) => a.id === activeAppId) || apps[0] || null, [apps, activeAppId]);
  const activeTab = useMemo(() => tabs.find((t) => t.id === activeTabId) || null, [tabs, activeTabId]);

  const renderTabIcon = (kind: TabKind) => {
    switch (kind) {
      case 'plugin':
        return <Sliders size={13} color="#c586c0" />;
      case 'knowledge':
      case 'hub-guide':
        return <BookOpen size={13} color="#dcdcaa" />;
      case 'results':
        return <BarChart3 size={13} color="#4ec9b0" />;
      case 'manifest':
        return <FileCode2 size={13} color="#ce9178" />;
    }
  };

  return (
    <div className="vscode-shell">
      {/* Top Title / Run Toolbar */}
      <header className="titlebar">
        <div className="titlebar-left">
          <Cpu size={17} color="#4fc1ff" />
          <span>AppBench</span>
          <span className="titlebar-badge">Engineering &amp; Analysis Hub</span>
        </div>

        <div className="titlebar-actions">
          {apps.length > 0 && (
            <select
              className="input-base"
              style={{ width: 200, padding: '3px 8px', fontSize: 12 }}
              value={activeApp?.id || ''}
              onChange={(e) => setActiveAppId(e.target.value)}
            >
              {apps.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name} ({a.execution?.language || 'cli'})
                </option>
              ))}
            </select>
          )}

          <button
            className="btn"
            disabled={!activeApp || runningAppId !== null}
            onClick={() => activeApp && handleRunApp(activeApp.id, false)}
            title="Run analysis only"
          >
            <Play size={13} />
            Run Analysis
          </button>

          <button
            className="btn btn-success"
            disabled={!activeApp || runningAppId !== null}
            onClick={() => activeApp && handleRunApp(activeApp.id, true)}
            title="Run analysis followed by postprocessing"
          >
            <FastForward size={13} />
            {runningAppId ? 'Running...' : 'Run & Postprocess'}
          </button>
        </div>
      </header>

      {/* Main VS Code Workbench */}
      <div className="workbench-body">
        <nav className="activity-bar">
          <button
            className={`activity-btn ${sidebarOpen ? 'active' : ''}`}
            title="Toggle Tools Explorer"
            onClick={() => setSidebarOpen((v) => !v)}
          >
            <FolderTree size={20} />
          </button>
          <button className="activity-btn" title="Hub Guide: Adding Tools" onClick={handleOpenHubGuide}>
            <BookOpen size={20} />
          </button>
          <button className="activity-btn" title="Add New Tool / App" onClick={() => setAddModalOpen(true)}>
            <PlusSquare size={20} />
          </button>
          <button
            className={`activity-btn ${bottomVisible && bottomTab === 'terminal' ? 'active' : ''}`}
            title="Toggle Terminal"
            onClick={() => {
              if (bottomVisible && bottomTab === 'terminal') {
                setBottomVisible(false);
              } else {
                setBottomVisible(true);
                setBottomTab('terminal');
              }
            }}
          >
            <TerminalIcon size={20} />
          </button>
        </nav>

        {sidebarOpen && (
          <SidebarTree
            apps={apps}
            selectedTabId={activeTabId}
            onSelectPlugin={handleSelectPlugin}
            onSelectKnowledge={handleSelectKnowledge}
            onSelectManifest={handleSelectManifest}
            onSelectResults={handleSelectResults}
            onOpenHubGuide={handleOpenHubGuide}
            onOpenAddApp={() => setAddModalOpen(true)}
            onRefresh={loadApps}
          />
        )}

        <main className="main-column">
          {/* Middle Editor Tabs */}
          <div className="tabs-bar">
            {tabs.map((tab) => (
              <div
                key={tab.id}
                className={`editor-tab ${activeTabId === tab.id ? 'active' : ''}`}
                onClick={() => {
                  setActiveTabId(tab.id);
                  if (tab.appId) setActiveAppId(tab.appId);
                }}
              >
                {renderTabIcon(tab.kind)}
                <span>{tab.title}</span>
                <button className="tab-close" onClick={(e) => closeTab(tab.id, e)}>
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>

          {/* Middle Active Panel */}
          <div className="editor-content">
            {!activeTab && (
              <div style={{ maxWidth: 680, marginTop: 32 }}>
                <h1 style={{ color: '#ffffff', marginBottom: 8 }}>Welcome to AppBench</h1>
                <p style={{ color: '#8b949e', lineHeight: 1.6 }}>
                  Select a tool or plugin from the left Explorer tree to configure parameters, read its Knowledge Page,
                  customize UI controls in <code>appbench.json</code>, or run analysis and postprocessing.
                </p>
                <div style={{ display: 'flex', gap: 10, marginTop: 18 }}>
                  <button className="btn btn-primary" onClick={handleOpenHubGuide}>
                    <BookOpen size={14} /> Read Adding Tools Guide
                  </button>
                  <button className="btn" onClick={() => setAddModalOpen(true)}>
                    <PlusSquare size={14} /> Add New Tool / App
                  </button>
                </div>
              </div>
            )}

            {activeTab?.kind === 'hub-guide' && (
              <KnowledgePanel
                title={knowledgeCache['__hub__']?.title || 'Hub Guide: Adding Tools & Custom Controls'}
                subtitle="AppBench Documentation"
                markdown={knowledgeCache['__hub__']?.content || 'Loading documentation...'}
              />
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
                  onResetPlugin={() => handleResetPlugin(app, plugin.id)}
                  onRunApp={() => handleRunApp(app.id, true)}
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
              return <ResultsPanel app={app} result={resultsByApp[app.id] || null} />;
            })()}
          </div>

          <BottomPanel
            visible={bottomVisible}
            activeTab={bottomTab}
            onTabChange={setBottomTab}
            onClose={() => setBottomVisible(false)}
            logs={logs}
            onClearLogs={() => setLogs([])}
          />
        </main>
      </div>

      {/* Bottom VS Code Status Bar */}
      <footer className="statusbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span>AppBench Hub</span>
          {activeApp && <span>Active: {activeApp.name}</span>}
          {runningAppId && <span>Running {runningAppId}...</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span
            style={{ cursor: 'pointer' }}
            onClick={() => {
              setBottomVisible((v) => !v);
            }}
          >
            {bottomVisible ? 'Hide Panel' : 'Show Output / Terminal'}
          </span>
        </div>
      </footer>

      <AddAppModal open={addModalOpen} onClose={() => setAddModalOpen(false)} onCreate={handleCreateApp} />
    </div>
  );
}

export default App;
