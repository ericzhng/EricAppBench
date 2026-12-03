import React, { useState } from 'react';
import {
  ChevronRight,
  ChevronDown,
  BookOpen,
  Sliders,
  FileCode2,
  BarChart3,
  Box,
  Orbit,
  Activity,
  Cpu,
  Terminal as TerminalIcon,
  Rocket,
  Wrench,
  FlaskConical,
  Database,
} from 'lucide-react';
import type { AppManifest } from '../types/appbench';

export type TabKind = 'plugin' | 'knowledge' | 'manifest' | 'results';

export interface ActiveSelection {
  tabId: string;
}

interface SidebarTreeProps {
  apps: AppManifest[];
  activeAppId: string | null;
  selectedTabId: string | null;
  onSelectApp: (app: AppManifest) => void;
  onSelectPlugin: (app: AppManifest, pluginId: string) => void;
  onSelectKnowledge: (app: AppManifest) => void;
  onSelectManifest: (app: AppManifest) => void;
  onSelectResults: (app: AppManifest) => void;
}

function renderAppIcon(icon?: string) {
  const props = { size: 15, color: '#4fc1ff' };
  switch (icon) {
    case 'orbit':
      return <Orbit {...props} />;
    case 'activity':
      return <Activity {...props} />;
    case 'cpu':
      return <Cpu {...props} />;
    case 'terminal':
      return <TerminalIcon {...props} />;
    case 'sliders':
      return <Sliders {...props} />;
    case 'rocket':
      return <Rocket {...props} />;
    case 'wrench':
      return <Wrench {...props} />;
    case 'flask':
      return <FlaskConical {...props} />;
    case 'database':
      return <Database {...props} />;
    default:
      return <Box {...props} />;
  }
}

export const SidebarTree: React.FC<SidebarTreeProps> = ({
  apps,
  activeAppId,
  selectedTabId,
  onSelectApp,
  onSelectPlugin,
  onSelectKnowledge,
  onSelectManifest,
  onSelectResults,
}) => {
  const [expandedApps, setExpandedApps] = useState<Record<string, boolean>>({});

  const toggleApp = (appId: string) => {
    setExpandedApps((prev) => ({ ...prev, [appId]: !(prev[appId] ?? true) }));
  };

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <span>Tools &amp; Apps Explorer</span>
      </div>

      <div className="sidebar-tree">
        <div className="tree-section-label">Registered Apps ({apps.length})</div>
        {apps.map((app) => {
          const isOpen = expandedApps[app.id] ?? true;
          const isActiveApp = activeAppId === app.id;
          return (
            <div key={app.id}>
              <div
                className={`tree-app-row ${isActiveApp ? 'active' : ''}`}
                onClick={() => {
                  if (!isOpen) setExpandedApps((prev) => ({ ...prev, [app.id]: true }));
                  onSelectApp(app);
                }}
              >
                <span
                  style={{ display: 'inline-flex', alignItems: 'center' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleApp(app.id);
                  }}
                >
                  {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                </span>
                {renderAppIcon(app.icon)}
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {app.name}
                </span>
                {app.execution?.language && (
                  <span style={{ fontSize: 10, color: 'var(--text-muted)', fontWeight: 400 }}>
                    {app.execution.language}
                  </span>
                )}
              </div>

              {isOpen && (
                <div>
                  <div
                    className={`tree-node-row ${selectedTabId === `knowledge:${app.id}` ? 'selected' : ''}`}
                    onClick={() => onSelectKnowledge(app)}
                  >
                    <BookOpen size={14} color="#dcdcaa" />
                    <span>Knowledge Page</span>
                  </div>

                  {app.plugins.map((plugin) => {
                    const tabId = `plugin:${app.id}:${plugin.id}`;
                    return (
                      <div
                        key={plugin.id}
                        className={`tree-node-row ${selectedTabId === tabId ? 'selected' : ''}`}
                        onClick={() => onSelectPlugin(app, plugin.id)}
                      >
                        <Sliders size={14} color="#c586c0" />
                        <span>{plugin.name}</span>
                      </div>
                    );
                  })}

                  <div
                    className={`tree-node-row ${selectedTabId === `results:${app.id}` ? 'selected' : ''}`}
                    onClick={() => onSelectResults(app)}
                  >
                    <BarChart3 size={14} color="#4ec9b0" />
                    <span>Postprocessing Results</span>
                  </div>

                  <div
                    className={`tree-node-row ${selectedTabId === `manifest:${app.id}` ? 'selected' : ''}`}
                    onClick={() => onSelectManifest(app)}
                  >
                    <FileCode2 size={14} color="#ce9178" />
                    <span>appbench.json</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
};
