import express from 'express';
import cors from 'cors';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { spawn, execFile, type ChildProcess } from 'node:child_process';
import { promisify } from 'node:util';
import * as pty from 'node-pty';
import { WebSocketServer, WebSocket } from 'ws';
import type { AppManifest, LoadedArtifact, RunResult } from '../src/types/appbench.ts';

const execFileAsync = promisify(execFile);

interface ShellProfile {
  id: string;
  name: string;
  command: string;
  args: string[];
}

async function commandExists(cmd: string): Promise<string | null> {
  if (path.isAbsolute(cmd)) {
    try {
      await fs.access(cmd);
      return cmd;
    } catch {
      return null;
    }
  }
  const finder = process.platform === 'win32' ? 'where.exe' : 'which';
  try {
    const { stdout } = await execFileAsync(finder, [cmd]);
    const first = stdout.split(/\r?\n/).map((s) => s.trim()).find(Boolean);
    return first || null;
  } catch {
    return null;
  }
}

let cachedProfiles: ShellProfile[] | null = null;

async function getAvailableShellProfiles(): Promise<ShellProfile[]> {
  if (cachedProfiles) return cachedProfiles;
  const found: ShellProfile[] = [];

  if (process.platform === 'win32') {
    const candidates: { id: string; name: string; cmds: string[]; args: string[] }[] = [
      { id: 'powershell', name: 'PowerShell', cmds: ['powershell.exe'], args: ['-NoLogo'] },
      { id: 'pwsh', name: 'PowerShell 7', cmds: ['pwsh.exe'], args: ['-NoLogo'] },
      { id: 'cmd', name: 'Command Prompt (cmd)', cmds: ['cmd.exe'], args: [] },
      {
        id: 'git-bash',
        name: 'Git Bash',
        cmds: [
          'C:\\Program Files\\Git\\bin\\bash.exe',
          'C:\\Program Files (x86)\\Git\\bin\\bash.exe',
          'C:\\Software\\Git\\bin\\bash.exe',
        ],
        args: ['--login', '-i'],
      },
      { id: 'wsl', name: 'WSL', cmds: ['wsl.exe'], args: [] },
    ];
    for (const c of candidates) {
      for (const cmdPath of c.cmds) {
        const resolved = await commandExists(cmdPath);
        if (resolved) {
          found.push({ id: c.id, name: c.name, command: resolved, args: c.args });
          break;
        }
      }
    }
  } else {
    const envShell = process.env.SHELL;
    const candidates: { id: string; name: string; cmd: string; args: string[] }[] = [
      ...(envShell ? [{ id: 'default', name: path.basename(envShell), cmd: envShell, args: ['-l'] }] : []),
      { id: 'bash', name: 'Bash', cmd: '/bin/bash', args: ['-l'] },
      { id: 'zsh', name: 'Zsh', cmd: '/bin/zsh', args: ['-l'] },
      { id: 'sh', name: 'sh', cmd: '/bin/sh', args: [] },
    ];
    const seenCmds = new Set<string>();
    for (const c of candidates) {
      if (seenCmds.has(c.cmd)) continue;
      const resolved = await commandExists(c.cmd);
      if (resolved) {
        seenCmds.add(c.cmd);
        found.push({ id: c.id, name: c.name, command: resolved, args: c.args });
      }
    }
  }

  if (found.length === 0) {
    found.push({
      id: 'fallback',
      name: process.platform === 'win32' ? 'cmd' : 'sh',
      command: process.platform === 'win32' ? 'cmd.exe' : '/bin/sh',
      args: [],
    });
  }
  cachedProfiles = found;
  return found;
}

const ROOT_DIR = process.cwd();
const APPS_DIR = path.join(ROOT_DIR, 'apps');
const RUNS_DIR = path.join(ROOT_DIR, '.runs');
const DOCS_DIR = path.join(ROOT_DIR, 'docs');
const DIST_DIR = path.join(ROOT_DIR, 'dist');
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

const outputClients = new Set<WebSocket>();
const activeRuns = new Map<string, { appId: string; cancelled: boolean; kill: () => void }>();

function killProcessTree(child: ChildProcess) {
  if (child.pid) {
    if (process.platform === 'win32') {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } else {
    child.kill();
  }
}

function broadcastOutput(payload: {
  type: 'log' | 'status' | 'clear';
  stream?: 'stdout' | 'stderr' | 'system';
  text?: string;
  runId?: string;
  appId?: string;
  result?: RunResult;
}) {
  const msg = JSON.stringify({ channel: 'output', ...payload });
  for (const client of outputClients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

wss.on('connection', (ws, req) => {
  const url = new URL(req.url || '/ws', `http://${req.headers.host || 'localhost'}`);
  const channel = url.searchParams.get('channel') || 'output';

  if (channel === 'output') {
    outputClients.add(ws);
    ws.on('close', () => outputClients.delete(ws));
    return;
  }

  if (channel === 'terminal') {
    const profileId = url.searchParams.get('profile') || '';
    const cols = Math.max(20, Number(url.searchParams.get('cols')) || 80);
    const rows = Math.max(5, Number(url.searchParams.get('rows')) || 24);

    getAvailableShellProfiles().then((profiles) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      const profile = profiles.find((p) => p.id === profileId) || profiles[0];

      const ptyProc = pty.spawn(profile.command, profile.args, {
        name: 'xterm-256color',
        cols,
        rows,
        cwd: ROOT_DIR,
        env: { ...process.env, TERM: 'xterm-256color' } as Record<string, string>,
      });

      const dataSub = ptyProc.onData((data: string) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ channel: 'terminal', type: 'data', data }));
        }
      });

      const exitSub = ptyProc.onExit(({ exitCode }) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(
            JSON.stringify({
              channel: 'terminal',
              type: 'data',
              data: `\r\n[${profile.name} exited with code ${exitCode}]\r\n`,
            })
          );
        }
      });

      ws.on('message', (raw) => {
        try {
          const parsed = JSON.parse(raw.toString());
          if (parsed.type === 'input' && typeof parsed.data === 'string') {
            ptyProc.write(parsed.data);
          } else if (parsed.type === 'resize' && typeof parsed.cols === 'number' && typeof parsed.rows === 'number') {
            ptyProc.resize(Math.max(20, parsed.cols), Math.max(5, parsed.rows));
          }
        } catch {
          ptyProc.write(raw.toString());
        }
      });

      ws.on('close', () => {
        dataSub.dispose();
        exitSub.dispose();
        try {
          ptyProc.kill();
        } catch {
          // already exited
        }
      });
    });
  }
});

async function discoverApps(): Promise<AppManifest[]> {
  await fs.mkdir(APPS_DIR, { recursive: true });
  const entries = await fs.readdir(APPS_DIR, { withFileTypes: true });
  const manifests: AppManifest[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const manifestPath = path.join(APPS_DIR, entry.name, 'appbench.json');
    try {
      const raw = await fs.readFile(manifestPath, 'utf-8');
      const parsed = JSON.parse(raw) as AppManifest;
      manifests.push(parsed);
    } catch {
      // Skip folders without a valid appbench.json
    }
  }
  return manifests.sort((a, b) => a.name.localeCompare(b.name));
}

function resolveWithin(baseDir: string, targetPath: string): string {
  const resolved = path.resolve(baseDir, targetPath);
  const rel = path.relative(baseDir, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path escapes allowed directory: ${targetPath}`);
  }
  return resolved;
}

async function getAppManifest(appId: string): Promise<{ manifest: AppManifest; appDir: string }> {
  const safeId = path.basename(appId);
  const appDir = path.join(APPS_DIR, safeId);
  const manifestPath = path.join(appDir, 'appbench.json');
  const raw = await fs.readFile(manifestPath, 'utf-8');
  return { manifest: JSON.parse(raw) as AppManifest, appDir };
}

function resolveTemplate(
  template: string,
  vars: {
    configFile: string;
    outputDir: string;
    appDir: string;
    params: Record<string, unknown>;
  }
): string {
  return template
    .replaceAll('{{configFile}}', vars.configFile)
    .replaceAll('{{outputDir}}', vars.outputDir)
    .replaceAll('{{appDir}}', vars.appDir)
    .replace(/\{\{params\.([a-zA-Z0-9_-]+)\}\}/g, (_, key) => {
      const val = vars.params[key];
      return val !== undefined && val !== null ? String(val) : '';
    });
}

function runCommandProcess(
  command: string,
  args: string[],
  cwd: string,
  env: Record<string, string> | undefined,
  timeoutSec: number,
  runId: string,
  appId: string
): Promise<{ exitCode: number | null }> {
  return new Promise((resolve, reject) => {
    broadcastOutput({
      type: 'log',
      stream: 'system',
      text: `$ ${command} ${args.join(' ')}\n`,
      runId,
      appId,
    });

    const useWinShell = process.platform === 'win32' && /\.(cmd|bat)$/i.test(command);
    const child = spawn(command, args, {
      cwd,
      env: { ...process.env, ...env },
      shell: useWinShell,
    });

    const existingEntry = activeRuns.get(runId);
    if (existingEntry) {
      existingEntry.kill = () => killProcessTree(child);
    }

    const timer = setTimeout(() => {
      killProcessTree(child);
      broadcastOutput({
        type: 'log',
        stream: 'stderr',
        text: `\n[Timeout after ${timeoutSec}s — process terminated]\n`,
        runId,
        appId,
      });
    }, timeoutSec * 1000);

    child.stdout.on('data', (chunk: Buffer) => {
      broadcastOutput({ type: 'log', stream: 'stdout', text: chunk.toString(), runId, appId });
    });

    child.stderr.on('data', (chunk: Buffer) => {
      broadcastOutput({ type: 'log', stream: 'stderr', text: chunk.toString(), runId, appId });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ exitCode: code });
    });
  });
}

async function loadPostprocessArtifacts(
  manifest: AppManifest,
  outputDir: string
): Promise<LoadedArtifact[]> {
  const outputs = manifest.postprocessing?.outputs || [];
  const artifacts: LoadedArtifact[] = [];

  for (const out of outputs) {
    try {
      const filePath = resolveWithin(outputDir, out.file);
      if (out.type === 'image') {
        const buf = await fs.readFile(filePath);
        const ext = path.extname(out.file).toLowerCase().replace('.', '') || 'png';
        const mime = ext === 'svg' ? 'image/svg+xml' : `image/${ext}`;
        artifacts.push({
          type: 'image',
          title: out.title,
          file: out.file,
          data: `data:${mime};base64,${buf.toString('base64')}`,
        });
      } else if (out.type === 'markdown') {
        const text = await fs.readFile(filePath, 'utf-8');
        artifacts.push({ type: 'markdown', title: out.title, file: out.file, data: text });
      } else {
        const raw = await fs.readFile(filePath, 'utf-8');
        artifacts.push({
          type: out.type,
          title: out.title,
          file: out.file,
          data: JSON.parse(raw),
        });
      }
    } catch {
      // Artifact not generated or unreadable; skip gracefully
    }
  }
  return artifacts;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, platform: process.platform });
});

app.get('/api/terminal/profiles', async (_req, res) => {
  try {
    const profiles = await getAvailableShellProfiles();
    res.json({ profiles, defaultProfileId: profiles[0]?.id || '' });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/fs/list', async (req, res) => {
  try {
    const rawDir = typeof req.query.dir === 'string' ? req.query.dir : '';
    const appId = typeof req.query.appId === 'string' ? path.basename(req.query.appId) : '';
    const defaultDir = appId ? path.join('apps', appId) : '.';
    const targetDir = resolveWithin(ROOT_DIR, rawDir || defaultDir);

    const dirents = await fs.readdir(targetDir, { withFileTypes: true });
    const entries = dirents
      .filter((d) => d.name !== 'node_modules' && d.name !== '.git')
      .map((d) => {
        const absPath = path.join(targetDir, d.name);
        return {
          name: d.name,
          relPath: path.relative(ROOT_DIR, absPath).replaceAll('\\', '/'),
          absPath,
          isDirectory: d.isDirectory(),
        };
      })
      .sort((a, b) => {
        if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
        return a.name.localeCompare(b.name);
      });

    const relCurrent = path.relative(ROOT_DIR, targetDir).replaceAll('\\', '/') || '.';
    const parentAbs = path.dirname(targetDir);
    const parentRel =
      targetDir === ROOT_DIR ? null : path.relative(ROOT_DIR, parentAbs).replaceAll('\\', '/') || '.';

    res.json({ currentDir: relCurrent, parentDir: parentRel, entries });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.get('/api/apps', async (_req, res) => {
  try {
    const apps = await discoverApps();
    res.json({ apps });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/docs/adding-tools', async (_req, res) => {
  try {
    const content = await fs.readFile(path.join(DOCS_DIR, 'ADDING_TOOLS.md'), 'utf-8');
    res.json({ title: 'Hub Guide: Adding Tools & Custom Controls', content });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

app.get('/api/apps/:id/knowledge', async (req, res) => {
  try {
    const { manifest, appDir } = await getAppManifest(req.params.id);
    let content = manifest.knowledge?.content || '';
    if (manifest.knowledge?.file) {
      const kbPath = resolveWithin(appDir, manifest.knowledge.file);
      content = await fs.readFile(kbPath, 'utf-8');
    }
    res.json({
      title: manifest.knowledge?.title || `${manifest.name} Knowledge`,
      content: content || `# ${manifest.name}\n\n${manifest.description || 'No documentation provided.'}`,
    });
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

app.put('/api/apps/:id/manifest', async (req, res) => {
  try {
    const safeId = path.basename(req.params.id);
    const appDir = path.join(APPS_DIR, safeId);
    const manifest = req.body as AppManifest;
    if (!manifest || !manifest.id || !manifest.name || !manifest.execution || !Array.isArray(manifest.plugins)) {
      res.status(400).json({ error: 'Invalid appbench.json: id, name, plugins, and execution are required.' });
      return;
    }
    if (manifest.id !== safeId) {
      res.status(400).json({ error: `Manifest id "${manifest.id}" must match app folder "${safeId}".` });
      return;
    }
    await fs.writeFile(path.join(appDir, 'appbench.json'), JSON.stringify(manifest, null, 2), 'utf-8');
    res.json({ ok: true, manifest });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/apps', async (req, res) => {
  try {
    const manifest = req.body as AppManifest;
    if (!manifest?.id || !/^[a-z0-9-]+$/.test(manifest.id)) {
      res.status(400).json({ error: 'App id must be lowercase kebab-case (a-z, 0-9, -).' });
      return;
    }
    const appDir = path.join(APPS_DIR, manifest.id);
    const manifestPath = path.join(appDir, 'appbench.json');
    try {
      await fs.access(manifestPath);
      res.status(409).json({ error: `App "${manifest.id}" already exists.` });
      return;
    } catch {
      // Does not exist yet; proceed
    }
    await fs.mkdir(appDir, { recursive: true });
    await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf-8');
    if (manifest.knowledge?.file) {
      const kbPath = resolveWithin(appDir, manifest.knowledge.file);
      try {
        await fs.access(kbPath);
      } catch {
        await fs.writeFile(
          kbPath,
          `# ${manifest.name}\n\n${manifest.description || 'Add your tool documentation here.'}\n`,
          'utf-8'
        );
      }
    }
    res.status(201).json({ ok: true, manifest });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/apps/:id/runs', async (req, res) => {
  try {
    const safeId = path.basename(req.params.id);
    await fs.mkdir(RUNS_DIR, { recursive: true });
    const entries = await fs.readdir(RUNS_DIR, { withFileTypes: true });
    const prefix = `${safeId}-`;
    const runs = entries
      .filter((e) => e.isDirectory() && e.name.startsWith(prefix))
      .map((e) => {
        const ts = Number(e.name.slice(prefix.length));
        return { runId: e.name, timestamp: Number.isFinite(ts) ? ts : 0 };
      })
      .sort((a, b) => b.timestamp - a.timestamp);
    res.json({ runs });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.get('/api/apps/:id/runs/:runId', async (req, res) => {
  try {
    const { manifest } = await getAppManifest(req.params.id);
    const safeRunId = path.basename(req.params.runId);
    const runDir = resolveWithin(RUNS_DIR, safeRunId);
    const outputDir = path.join(runDir, 'output');
    const artifacts = await loadPostprocessArtifacts(manifest, outputDir);
    const result: RunResult = {
      runId: safeRunId,
      appId: manifest.id,
      status: 'success',
      exitCode: 0,
      durationMs: 0,
      outputDir,
      artifacts,
    };
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
  }
});

app.post('/api/apps/:id/cancel', (req, res) => {
  const safeId = path.basename(req.params.id);
  let cancelledAny = false;
  for (const [runId, entry] of activeRuns.entries()) {
    if (entry.appId === safeId && !entry.cancelled) {
      entry.cancelled = true;
      entry.kill();
      cancelledAny = true;
      broadcastOutput({
        type: 'log',
        stream: 'stderr',
        text: `\n[Run ${runId} cancelled by user]\n`,
        runId,
        appId: safeId,
      });
    }
  }
  res.json({ ok: true, cancelled: cancelledAny });
});

app.post('/api/apps/:id/run', async (req, res) => {
  const startedAt = Date.now();
  const safeAppId = path.basename(req.params.id);
  const runId = `${safeAppId}-${Date.now()}`;
  const runState = { appId: safeAppId, cancelled: false, kill: () => {} };

  let manifest: AppManifest;
  let appDir: string;
  try {
    const loaded = await getAppManifest(safeAppId);
    manifest = loaded.manifest;
    appDir = loaded.appDir;
  } catch (err) {
    res.status(404).json({ error: (err as Error).message });
    return;
  }

  const { params = {}, byPlugin = {}, runPostprocess = true } = req.body as {
    params?: Record<string, unknown>;
    byPlugin?: Record<string, Record<string, unknown>>;
    runPostprocess?: boolean;
  };

  activeRuns.set(runId, runState);
  res.status(202).json({ runId, appId: manifest.id, status: 'running' });

  // Execute asynchronously and broadcast final RunResult over WebSocket
  (async () => {
    try {
      const runDir = path.join(RUNS_DIR, runId);
      const outputDir = path.join(runDir, 'output');
      await fs.mkdir(outputDir, { recursive: true });

      const configFile = path.join(runDir, 'params.json');
      await fs.writeFile(
        configFile,
        JSON.stringify({ ...params, _byPlugin: byPlugin }, null, 2),
        'utf-8'
      );

      const cwd = resolveWithin(appDir, manifest.execution.workingDir || '.');
      const resolvedArgs = (manifest.execution.args || []).map((a) =>
        resolveTemplate(a, { configFile, outputDir, appDir, params })
      );

      broadcastOutput({
        type: 'log',
        stream: 'system',
        text: `\n=== [${manifest.name}] Starting Analysis (${runId}) ===\n`,
        runId,
        appId: manifest.id,
      });

      const execResult = await runCommandProcess(
        manifest.execution.command,
        resolvedArgs,
        cwd,
        manifest.execution.env,
        manifest.execution.timeoutSec || 300,
        runId,
        manifest.id
      );

      let finalExit = execResult.exitCode;

      if (finalExit === 0 && !runState.cancelled && runPostprocess && manifest.postprocessing?.command) {
        broadcastOutput({
          type: 'log',
          stream: 'system',
          text: `\n--- [${manifest.name}] Running Postprocessing ---\n`,
          runId,
          appId: manifest.id,
        });
        const postArgs = (manifest.postprocessing.args || []).map((a) =>
          resolveTemplate(a, { configFile, outputDir, appDir, params })
        );
        const postResult = await runCommandProcess(
          manifest.postprocessing.command,
          postArgs,
          cwd,
          manifest.execution.env,
          manifest.execution.timeoutSec || 300,
          runId,
          manifest.id
        );
        finalExit = postResult.exitCode;
      }

      const artifacts = await loadPostprocessArtifacts(manifest, outputDir);
      const durationMs = Date.now() - startedAt;

      broadcastOutput({
        type: 'log',
        stream: 'system',
        text: `=== [${manifest.name}] Finished with code ${finalExit} (${durationMs}ms) ===\n`,
        runId,
        appId: manifest.id,
      });

      const result: RunResult = {
        runId,
        appId: manifest.id,
        status: finalExit === 0 && !runState.cancelled ? 'success' : 'error',
        exitCode: finalExit,
        durationMs,
        outputDir,
        artifacts,
      };
      broadcastOutput({
        type: 'status',
        runId,
        appId: manifest.id,
        result,
      });
    } catch (err) {
      const durationMs = Date.now() - startedAt;
      broadcastOutput({
        type: 'log',
        stream: 'stderr',
        text: `\n[Runner Error] ${(err as Error).message}\n`,
        runId,
        appId: manifest.id,
      });
      broadcastOutput({
        type: 'status',
        runId,
        appId: manifest.id,
        result: {
          runId,
          appId: manifest.id,
          status: 'error',
          exitCode: 1,
          durationMs,
          outputDir: '',
          artifacts: [],
        },
      });
    } finally {
      activeRuns.delete(runId);
    }
  })();
});

// Serve built frontend in production / desktop mode
try {
  await fs.access(DIST_DIR);
  app.use(express.static(DIST_DIR));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
} catch {
  // Dev mode uses Vite dev server
}

server.listen(PORT, () => {
  console.log(`AppBench server listening on http://localhost:${PORT}`);
});
