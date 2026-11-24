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
    description: 'Smooth open-center frequency halo with layered gradient rays and reactive shockwave rings.',
    accentLabel: 'Empty Core',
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
    description: 'Open-center orbital constellation with silky motion trails and perimeter harmonic arcs.',
    accentLabel: 'Empty Core',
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
    description: 'Open-portal perspective tunnel expanding outward from a clear central aperture on every beat.',
    accentLabel: 'Empty Core',
  },
  {
    id: 'filter-floor',
    name: 'Filter Floor',
    description: 'Bottom-docked logarithmic spectrum bar chart shaped by high-pass and low-pass filter nodes.',
    accentLabel: 'EQ Floor',
  },
  {
    id: 'silk-aurora',
    name: 'Silk Aurora',
    description: 'Fluid multi-layer northern-lights Bezier ribbons with luminous crests and soft harmonic drift.',
    accentLabel: 'Silk Flow',
  },
  {
    id: 'halo-eclipse',
    name: 'Halo Eclipse',
    description: 'Empty-center liquid corona ring with dual counter-flowing harmonic splines and beat ripples.',
    accentLabel: 'Empty Core',
  },
  {
    id: 'harmonic-bars',
    name: 'Harmonic Spectrum',
    description: 'Broadcast-grade mirrored capsule spectrum with Gaussian smoothing and floating peak beads.',
    accentLabel: 'Pro Mirror',
  },
  {
    id: 'prism-crest',
    name: 'Prism Crest',
    description: 'Layered crystalline frequency horizons with glossy ridge highlights and mirror reflection.',
    accentLabel: 'Liquid Peaks',
  },
  {
    id: 'starfield-ring',
    name: 'Celestial Ring',
    description: 'Open-center orbital arc ring with sweeping comet trails and outward-drifting starlight.',
    accentLabel: 'Empty Core',
  },
  {
    id: 'cyber-grid',
    name: 'Retro Horizon Grid',
    description: 'Perspective synthwave grid and reactive twin-sun horizon surging forward on every beat.',
    accentLabel: 'Synthwave',
  },
  {
    id: 'dna-helix',
    name: 'Harmonic Helix',
    description: 'Intertwining double-helix stereo phase strands linked by bass-reactive harmonic rungs.',
    accentLabel: '3D Phase',
  },
  {
    id: 'liquid-orb',
    name: 'Plasma Core',
    description: 'Organic fluid energy sphere sculpted by multi-harmonic standing waves and corona rings.',
    accentLabel: 'Liquid FX',
  },
  {
    id: 'poly-mandala',
    name: 'Sacred Geometry',
    description: 'Counter-rotating beat-synced geometric mandala framing a crisp open center aperture.',
    accentLabel: 'Empty Core',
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
  {
    id: 'solar-flare',
    name: 'Solar Flare',
    background: '#0B0706',
    surface: '#1B110D',
    primary: '#FF6B2B',
    secondary: '#FFD166',
    text: '#FFF7ED',
  },
  {
    id: 'tokyo-crimson',
    name: 'Tokyo Crimson',
    background: '#09060B',
    surface: '#190E1C',
    primary: '#FF2E63',
    secondary: '#08D9D6',
    text: '#FFF1F2',
  },
  {
    id: 'emerald-matrix',
    name: 'Emerald Matrix',
    background: '#050B08',
    surface: '#0C1C14',
    primary: '#10B981',
    secondary: '#A7F3D0',
    text: '#ECFDF5',
  },
  {
    id: 'royal-cobalt',
    name: 'Royal Cobalt',
    background: '#060914',
    surface: '#0F172A',
    primary: '#3B82F6',
    secondary: '#93C5FD',
    text: '#EFF6FF',
  },
  {
    id: 'velvet-gold',
    name: 'Velvet Gold',
    background: '#0B0907',
    surface: '#1A1610',
    primary: '#EAB308',
    secondary: '#FDE68A',
    text: '#FEFCE8',
  },
  {
    id: 'ultraviolet-mist',
    name: 'Ultraviolet Mist',
    background: '#08060F',
    surface: '#151026',
    primary: '#8B5CF6',
    secondary: '#38BDF8',
    text: '#F5F3FF',
  },
  {
    id: 'obsidian-minimal-2026',
    name: 'Obsidian Minimal',
    background: '#090B10',
    surface: '#111520',
    primary: '#38BDF8',
    secondary: '#94A3B8',
    text: '#F8FAFC',
  },
  {
    id: 'arctic-glass-2026',
    name: 'Arctic Glass',
    background: '#080D14',
    surface: '#101B29',
    primary: '#7DD3FC',
    secondary: '#E0F2FE',
    text: '#F8FAFC',
  },
  {
    id: 'warm-analog-2026',
    name: 'Warm Analog',
    background: '#100C09',
    surface: '#1C1612',
    primary: '#F59E0B',
    secondary: '#FDBA74',
    text: '#FFFBEB',
  },
  {
    id: 'velvet-mono-2026',
    name: 'Velvet Monochrome',
    background: '#0B0B0D',
    surface: '#16161A',
    primary: '#E4E4E7',
    secondary: '#71717A',
    text: '#FAFAFA',
  },
  {
    id: 'electric-cobalt-2026',
    name: 'Electric Cobalt',
    background: '#060A16',
    surface: '#0E172E',
    primary: '#60A5FA',
    secondary: '#818CF8',
    text: '#EFF6FF',
  },
  {
    id: 'sage-studio-2026',
    name: 'Sage Studio',
    background: '#070E0C',
    surface: '#101E1A',
    primary: '#34D399',
    secondary: '#A7F3D0',
    text: '#ECFDF5',
  },
];

export const ASPECT_RATIOS = [
  { id: '16:9' as const, label: '16:9', sublabel: 'Widescreen' },
  { id: '9:16' as const, label: '9:16', sublabel: 'Vertical' },
  { id: '1:1' as const, label: '1:1', sublabel: 'Square' },
];
