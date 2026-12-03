import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { renderSafeMarkdown } from '../utils/markdown';
import type {
  AppManifest,
  ChartArtifactData,
  LoadedArtifact,
  RunResult,
  TableArtifactData,
} from '../types/appbench';

interface RunHistoryItem {
  runId: string;
  timestamp: number;
}

interface ResultsPanelProps {
  app: AppManifest;
  result: RunResult | null;
  onSelectRun?: (runId: string) => void;
}

const DEFAULT_COLORS = ['#38bdf8', '#4ec9b0', '#f59e0b', '#c586c0', '#f14c4c'];

function formatTick(val: number, span: number): string {
  if (!Number.isFinite(val)) return '0';
  const absSpan = Math.abs(span);
  if (absSpan > 0 && absSpan < 0.01) return val.toExponential(2);
  if (absSpan < 1) return val.toFixed(3);
  if (absSpan < 10) return val.toFixed(2);
  if (Math.abs(val) >= 100000) return val.toExponential(2);
  return val.toFixed(1);
}

function downloadCsv(filename: string, rows: (string | number | boolean)[][]) {
  const escapeCell = (val: string | number | boolean) => {
    const s = String(val ?? '');
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(escapeCell).join(',')).join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function findNearestPoint(points: { x: number; y: number }[], targetX: number): { x: number; y: number } | null {
  let best: { x: number; y: number } | null = null;
  let bestDist = Infinity;
  for (const p of points) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    const d = Math.abs(p.x - targetX);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function downloadSvgAsPng(svgId: string, filename: string) {
  const svgEl = document.getElementById(svgId) as SVGSVGElement | null;
  if (!svgEl) return;

  const clone = svgEl.cloneNode(true) as SVGSVGElement;
  const styles = getComputedStyle(document.documentElement);
  let serialized = new XMLSerializer().serializeToString(clone);
  serialized = serialized.replace(/var\((--[a-zA-Z0-9-]+)\)/g, (_, varName) => {
    return styles.getPropertyValue(varName).trim() || '#1e1e1e';
  });

  const blob = new Blob([serialized], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = 760 * scale;
    canvas.height = 280 * scale;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, 760, 280);
      canvas.toBlob((pngBlob) => {
        if (!pngBlob) return;
        const pngUrl = URL.createObjectURL(pngBlob);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = filename;
        a.click();
        URL.revokeObjectURL(pngUrl);
      }, 'image/png');
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}

const SvgChart: React.FC<{ data: ChartArtifactData; svgId?: string }> = ({ data, svgId }) => {
  const [hoverDataX, setHoverDataX] = useState<number | null>(null);
  const width = 760;
  const height = 280;
  const pad = { top: 20, right: 24, bottom: 42, left: 64 };

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let validCount = 0;

  for (const s of data.series) {
    for (const p of s.points) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      validCount++;
    }
  }

  if (validCount === 0) {
    return <div style={{ color: 'var(--text-muted)', padding: 12 }}>No chart points available.</div>;
  }

  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  const mapX = (x: number) => pad.left + ((x - minX) / spanX) * (width - pad.left - pad.right);
  const mapY = (y: number) => height - pad.bottom - ((y - minY) / spanY) * (height - pad.top - pad.bottom);
  const plotWidth = width - pad.left - pad.right;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minY + t * spanY);
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minX + t * spanX);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * width;
    if (svgX < pad.left || svgX > width - pad.right) {
      setHoverDataX(null);
      return;
    }
    const dataX = minX + ((svgX - pad.left) / plotWidth) * spanX;
    setHoverDataX(dataX);
  };

  const hoveredPoints =
    hoverDataX === null
      ? []
      : data.series.map((s, sIdx) => ({
          name: s.name,
          color: s.color || DEFAULT_COLORS[sIdx % DEFAULT_COLORS.length],
          point: findNearestPoint(s.points, hoverDataX),
        }));

  return (
    <div>
      <svg
        id={svgId}
        viewBox={`0 0 ${width} ${height}`}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverDataX(null)}
        style={{
          width: '100%',
          maxWidth: 820,
          background: 'var(--bg-panel)',
          borderRadius: 4,
          border: '1px solid var(--border-color)',
          cursor: 'crosshair',
        }}
      >
        {yTicks.map((yv, idx) => {
          const py = mapY(yv);
          return (
            <g key={idx}>
              <line x1={pad.left} y1={py} x2={width - pad.right} y2={py} stroke="var(--border-color)" strokeDasharray="3,3" />
              <text x={pad.left - 8} y={py + 4} fill="var(--text-muted)" fontSize="10" textAnchor="end">
                {formatTick(yv, spanY)}
              </text>
            </g>
          );
        })}

        {xTicks.map((xv, idx) => {
          const px = mapX(xv);
          return (
            <g key={idx}>
              <line x1={px} y1={pad.top} x2={px} y2={height - pad.bottom} stroke="var(--border-color)" strokeDasharray="3,3" />
              <text x={px} y={height - pad.bottom + 16} fill="var(--text-muted)" fontSize="10" textAnchor="middle">
                {formatTick(xv, spanX)}
              </text>
            </g>
          );
        })}

        {data.series.map((series, sIdx) => {
          const color = series.color || DEFAULT_COLORS[sIdx % DEFAULT_COLORS.length];
          const d = series.points
            .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${mapX(pt.x).toFixed(2)} ${mapY(pt.y).toFixed(2)}`)
            .join(' ');
          return <path key={series.name} d={d} fill="none" stroke={color} strokeWidth={2} />;
        })}

        {hoverDataX !== null && (
          <g>
            <line
              x1={mapX(hoverDataX)}
              y1={pad.top}
              x2={mapX(hoverDataX)}
              y2={height - pad.bottom}
              stroke="var(--text-muted)"
              strokeDasharray="4,3"
              strokeWidth={1}
            />
            {hoveredPoints.map((hp) =>
              hp.point ? (
                <circle
                  key={hp.name}
                  cx={mapX(hp.point.x)}
                  cy={mapY(hp.point.y)}
                  r={4}
                  fill={hp.color}
                  stroke="var(--bg-panel)"
                  strokeWidth={1.5}
                />
              ) : null
            )}
          </g>
        )}

        {data.xLabel && (
          <text x={(width + pad.left - pad.right) / 2} y={height - 6} fill="var(--text-primary)" fontSize="11" textAnchor="middle">
            {data.xLabel}
          </text>
        )}
        {data.yLabel && (
          <text
            x={14}
            y={height / 2}
            fill="var(--text-primary)"
            fontSize="11"
            textAnchor="middle"
            transform={`rotate(-90 14 ${height / 2})`}
          >
            {data.yLabel}
          </text>
        )}
      </svg>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {data.series.map((s, idx) => (
            <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span
                style={{
                  width: 12,
                  height: 3,
                  background: s.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length],
                  display: 'inline-block',
                }}
              />
              <span>{s.name}</span>
            </div>
          ))}
        </div>

        {hoverDataX !== null && hoveredPoints.some((h) => h.point) && (
          <div style={{ fontSize: 11.5, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <span>x={formatTick(hoverDataX, spanX)}</span>
            {hoveredPoints.map(
              (hp) =>
                hp.point && (
                  <span key={hp.name} style={{ color: hp.color }}>
                    {hp.name}: {formatTick(hp.point.y, spanY)}
                  </span>
                )
            )}
          </div>
        )}
      </div>
    </div>
  );
};

const renderArtifact = (art: LoadedArtifact, idx: number, idPrefix = 'main') => {
  const svgId = `chart-svg-${idPrefix}-${idx}`;
  return (
    <div
      key={`${idPrefix}-${art.file}-${idx}`}
      style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: 4,
        padding: 16,
        marginBottom: 18,
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 14.5, color: 'var(--text-bright)' }}>{art.title}</h3>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {(art.type === 'table' || art.type === 'chart') && (
            <button
              className="btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              title="Export data as CSV"
              onClick={() => {
                const baseName = art.file.replace(/\.[^.]+$/, '') || 'export';
                if (art.type === 'table') {
                  const tbl = art.data as TableArtifactData;
                  downloadCsv(`${baseName}.csv`, [tbl.columns, ...tbl.rows]);
                } else {
                  const chart = art.data as ChartArtifactData;
                  const rows: (string | number)[][] = [['series', 'x', 'y']];
                  for (const s of chart.series) {
                    for (const p of s.points) rows.push([s.name, p.x, p.y]);
                  }
                  downloadCsv(`${baseName}.csv`, rows);
                }
              }}
            >
              <Download size={12} /> CSV
            </button>
          )}
          {art.type === 'chart' && (
            <button
              className="btn"
              style={{ padding: '3px 8px', fontSize: 11 }}
              title="Export chart as PNG"
              onClick={() => {
                const baseName = art.file.replace(/\.[^.]+$/, '') || 'chart';
                downloadSvgAsPng(svgId, `${baseName}.png`);
              }}
            >
              <Download size={12} /> PNG
            </button>
          )}
          <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{art.file}</span>
        </div>
      </div>

      {art.type === 'chart' && <SvgChart data={art.data as ChartArtifactData} svgId={svgId} />}

      {art.type === 'table' && (() => {
        const tbl = art.data as TableArtifactData;
        return (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr>
                  {tbl.columns.map((col) => (
                    <th
                      key={col}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderBottom: '1px solid var(--border-color)',
                        color: 'var(--text-bright)',
                        background: 'var(--bg-editor)',
                      }}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {tbl.rows.map((row, rIdx) => (
                  <tr key={rIdx}>
                    {row.map((cell, cIdx) => (
                      <td
                        key={cIdx}
                        style={{
                          padding: '7px 10px',
                          borderBottom: '1px solid var(--border-subtle)',
                          fontFamily: typeof cell === 'number' ? 'var(--font-mono)' : 'inherit',
                        }}
                      >
                        {String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })()}

      {art.type === 'markdown' && (
        <div
          className="markdown-body"
          dangerouslySetInnerHTML={{ __html: renderSafeMarkdown(String(art.data || '')) }}
        />
      )}

      {art.type === 'image' && (
        <img src={String(art.data)} alt={art.title} style={{ maxWidth: '100%', borderRadius: 4 }} />
      )}

      {art.type === 'json' && (
        <pre style={{ background: 'var(--bg-panel)', padding: 12, borderRadius: 4, overflowX: 'auto', fontSize: 12 }}>
          {JSON.stringify(art.data, null, 2)}
        </pre>
      )}
    </div>
  );
};

export const ResultsPanel: React.FC<ResultsPanelProps> = ({ app, result, onSelectRun }) => {
  const [history, setHistory] = useState<RunHistoryItem[]>([]);
  const [compareRunId, setCompareRunId] = useState<string>('');
  const [compareResult, setCompareResult] = useState<RunResult | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/apps/${app.id}/runs`)
      .then((r) => (r.ok ? r.json() : { runs: [] }))
      .then((data: { runs?: RunHistoryItem[] }) => {
        if (!cancelled) setHistory(data.runs || []);
      })
      .catch(() => {
        if (!cancelled) setHistory([]);
      });
    return () => {
      cancelled = true;
    };
  }, [app.id, result?.runId]);

  useEffect(() => {
    setCompareRunId('');
    setCompareResult(null);
  }, [app.id]);

  const handleSelectCompare = async (runId: string) => {
    setCompareRunId(runId);
    if (!runId) {
      setCompareResult(null);
      return;
    }
    const res = await fetch(`/api/apps/${app.id}/runs/${encodeURIComponent(runId)}`);
    if (res.ok) {
      setCompareResult((await res.json()) as RunResult);
    }
  };

  return (
    <div>
      <div className="panel-header">
        <div>
          <div style={{ fontSize: 11, color: 'var(--success)', textTransform: 'uppercase', letterSpacing: 0.6 }}>
            {app.name} &rsaquo; Postprocessing
          </div>
          <h2 className="panel-title">Analysis &amp; Postprocessing Results</h2>
          {result ? (
            <p className="panel-subtitle">
              Run <code>{result.runId}</code> &bull; Status:{' '}
              <strong style={{ color: result.status === 'success' ? 'var(--success)' : 'var(--error)' }}>
                {result.status.toUpperCase()}
              </strong>
              {result.durationMs > 0 && ` • Duration: ${result.durationMs} ms`}
            </p>
          ) : (
            <p className="panel-subtitle">Run analysis from a plugin panel or select a previous run from history.</p>
          )}
        </div>

        {history.length > 0 && onSelectRun && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Run History:</span>
              <select
                className="input-base"
                style={{ width: 200, padding: '4px 8px', fontSize: 12 }}
                value={result?.runId || ''}
                onChange={(e) => e.target.value && onSelectRun(e.target.value)}
              >
                {!result && <option value="">Select a past run ({history.length})...</option>}
                {history.map((h) => (
                  <option key={h.runId} value={h.runId}>
                    {h.timestamp ? new Date(h.timestamp).toLocaleString() : h.runId}
                  </option>
                ))}
              </select>
            </div>

            {history.length > 1 && result && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Compare:</span>
                <select
                  className="input-base"
                  style={{ width: 190, padding: '4px 8px', fontSize: 12 }}
                  value={compareRunId}
                  onChange={(e) => handleSelectCompare(e.target.value)}
                >
                  <option value="">None (Single View)</option>
                  {history
                    .filter((h) => h.runId !== result.runId)
                    .map((h) => (
                      <option key={h.runId} value={h.runId}>
                        {h.timestamp ? new Date(h.timestamp).toLocaleString() : h.runId}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
        )}
      </div>

      {!result && (
        <div style={{ color: 'var(--text-muted)', padding: '24px 0' }}>
          No run results yet for <strong>{app.name}</strong>.
        </div>
      )}

      {result && result.artifacts.length === 0 && (
        <div style={{ color: 'var(--text-muted)', padding: '16px 0' }}>
          Run finished (exit code {result.exitCode}), but no postprocessing artifacts were found in{' '}
          <code>{result.outputDir}</code>. Check the Output tab below for details.
        </div>
      )}

      {result && !compareResult && result.artifacts.map((art, i) => renderArtifact(art, i, 'main'))}

      {result && compareResult && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--accent)', marginBottom: 10 }}>
              Primary: <code>{result.runId}</code>
            </div>
            {result.artifacts.map((art, i) => renderArtifact(art, i, 'primary'))}
          </div>
          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--success)', marginBottom: 10 }}>
              Compare: <code>{compareResult.runId}</code>
            </div>
            {compareResult.artifacts.map((art, i) => renderArtifact(art, i, 'compare'))}
          </div>
        </div>
      )}
    </div>
  );
};
