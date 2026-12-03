export type ControlType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'slider'
  | 'select'
  | 'checkbox'
  | 'color'
  | 'file'
  | 'section';

export interface ControlOption {
  label: string;
  value: string | number | boolean;
}

export interface UIControl {
  id: string;
  label: string;
  type: ControlType;
  default?: string | number | boolean;
  description?: string;
  placeholder?: string;
  required?: boolean;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  group?: string;
  visibleWhen?: { controlId: string; equals: string | number | boolean };
  options?: ControlOption[];
}

export interface AppPlugin {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  controls: UIControl[];
}

export interface AppKnowledge {
  title?: string;
  file?: string;
  content?: string;
}

export interface AppExecution {
  language?: string;
  command: string;
  args?: string[];
  workingDir?: string;
  env?: Record<string, string>;
  timeoutSec?: number;
}

export type OutputArtifactType = 'chart' | 'table' | 'markdown' | 'image' | 'json';

export interface PostprocessOutputDef {
  type: OutputArtifactType;
  title: string;
  file: string;
}

export interface AppPostprocessing {
  command?: string;
  args?: string[];
  outputs?: PostprocessOutputDef[];
}

export interface AppManifest {
  $schema?: string;
  id: string;
  name: string;
  version?: string;
  description?: string;
  category?: string;
  icon?: string;
  knowledge?: AppKnowledge;
  plugins: AppPlugin[];
  execution: AppExecution;
  postprocessing?: AppPostprocessing;
}

export interface ChartSeries {
  name: string;
  color?: string;
  points: { x: number; y: number }[];
}

export interface ChartArtifactData {
  xLabel?: string;
  yLabel?: string;
  series: ChartSeries[];
}

export interface TableArtifactData {
  columns: string[];
  rows: (string | number | boolean)[][];
}

export interface LoadedArtifact {
  type: OutputArtifactType;
  title: string;
  file: string;
  data: unknown;
}

export interface RunResult {
  runId: string;
  appId: string;
  status: 'running' | 'success' | 'error';
  exitCode: number | null;
  durationMs: number;
  outputDir: string;
  artifacts: LoadedArtifact[];
}
