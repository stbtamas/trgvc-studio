import type { LyricStyleId, PalettePreset, VisualizerTemplateId } from '../types';

export interface TemplateDefinition {
  id: VisualizerTemplateId;
  name: string;
  description: string;
  accentLabel: string;
}

export const VISUALIZER_TEMPLATES: TemplateDefinition[] = [
  {
    id: 'radial-pulse',
    name: 'Radial Pulse',
    description: 'Concentric frequency rings and reactive halo that expand on every kick.',
    accentLabel: 'Beat Halo',
  },
  {
    id: 'spectrum-bars',
    name: 'Spectrum Columns',
    description: 'Precision studio analyzer bars with peak-hold caps and sub-bass glow.',
    accentLabel: '64-Band EQ',
  },
  {
    id: 'waveform-horizon',
    name: 'Waveform Horizon',
    description: 'Layered ribbon oscillators across a rhythmic harmonic horizon.',
    accentLabel: 'Oscilloscope',
  },
  {
    id: 'kinetic-vinyl',
    name: 'Kinetic Turntable',
    description: 'Rotating vinyl disc driven by tempo with outer radial frequency teeth.',
    accentLabel: 'Groove Sync',
  },
  {
    id: 'neon-wave',
    name: 'Neon Wave',
    description: 'Mirrored quadratic Bezier spline ribbons with luminous harmonic contours.',
    accentLabel: 'Bezier Flow',
  },
  {
    id: 'orbit-particles',
    name: 'Orbit Particles',
    description: 'Beat-driven orbital particle field with dynamic harmonic chord links.',
    accentLabel: 'Orbital Field',
  },
  {
    id: 'mirror-matrix',
    name: 'Mirror Matrix',
    description: 'Dual symmetric LED studio meter columns reflecting bass and mid peaks.',
    accentLabel: 'Dual Meter',
  },
  {
    id: 'tunnel-rings',
    name: 'Depth Tunnel',
    description: 'Concentric perspective polygons zooming forward on kick transients.',
    accentLabel: 'Perspective',
  },
  {
    id: 'filter-floor',
    name: 'Filter Floor',
    description: 'Bottom-docked logarithmic spectrum bar chart shaped by high-pass and low-pass filter nodes.',
    accentLabel: 'EQ Floor',
  },
];

export interface LyricTemplateDefinition {
  id: LyricStyleId;
  label: string;
}

export const LYRIC_TEMPLATES: LyricTemplateDefinition[] = [
  { id: 'karaoke-glow', label: 'Karaoke' },
  { id: 'editorial-fade', label: 'Editorial' },
  { id: 'bold-impact', label: 'Impact' },
  { id: 'typewriter-mono', label: 'Typewriter' },
  { id: 'box-highlight', label: 'Caption Box' },
  { id: 'neon-outline', label: 'Neon Outline' },
];

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'trgvc-nocturne',
    name: 'TRGVC Nocturne',
    background: '#07090E',
    surface: '#10131B',
    primary: '#00D8FF',
    secondary: '#E273EE',
    text: '#F5F5F8',
  },
  {
    id: 'orchid-pulse',
    name: 'Orchid Haze',
    background: '#09070F',
    surface: '#151120',
    primary: '#E273EE',
    secondary: '#82E5FF',
    text: '#F5F5F8',
  },
  {
    id: 'nordic-ice',
    name: 'Cyan Drift',
    background: '#070B12',
    surface: '#111827',
    primary: '#38BDF8',
    secondary: '#A5F3FC',
    text: '#F8FAFC',
  },
  {
    id: 'emerald-synth',
    name: 'Spotify Signal',
    background: '#060E0B',
    surface: '#0E1F19',
    primary: '#1DB954',
    secondary: '#82E5FF',
    text: '#ECFDF5',
  },
  {
    id: 'monochrome-slate',
    name: 'Nocturne Silver',
    background: '#07090E',
    surface: '#141821',
    primary: '#F5F5F8',
    secondary: '#A0A5B4',
    text: '#FFFFFF',
  },
];

export const ASPECT_RATIOS = [
  { id: '16:9' as const, label: '16:9', sublabel: 'Widescreen' },
  { id: '9:16' as const, label: '9:16', sublabel: 'Vertical' },
  { id: '1:1' as const, label: '1:1', sublabel: 'Square' },
];
