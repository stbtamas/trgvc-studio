import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: [
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
        ],
        manifest: {
          id: '/',
          name: 'TRGVC Studio',
          short_name: 'TRGVC Studio',
          description:
            'TRGVC Studio — beat-reactive audio visualizer, multi-track video NLE, darkroom, and synced lyric video studio with GPU .mp4 export.',
          theme_color: '#07090e',
          background_color: '#07090e',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(rootDir, 'dist');
          const srcAssets = path.resolve(rootDir, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(rootDir, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: ['react', 'react-dom', 'motion/react'],
    },
    build: {
      chunkSizeWarningLimit: 600,
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
                priority: 40,
              },
              {
                name: 'vendor-firebase-firestore',
                test: /node_modules[\\/]@firebase[\\/]firestore[\\/]/,
                priority: 39,
              },
              {
                name: 'vendor-firebase',
                test: /node_modules[\\/](?:firebase|@firebase)[\\/]/,
                priority: 38,
              },
              {
                name: 'vendor-motion',
                test: /node_modules[\\/](?:motion|framer-motion)[\\/]/,
                priority: 35,
              },
              {
                name: 'vendor-icons',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-color',
                test: /node_modules[\\/](?:node-vibrant|@vibrant)[\\/]/,
                priority: 25,
              },
              {
                name: 'studio-video-catalog',
                test: /src[\\/]utils[\\/](?:videoEditorApex1000|videoEditorMaster500|videoEditorUltra500|videoEditorPro200)/,
                priority: 24,
              },
              {
                name: 'studio-video-engine',
                test: /src[\\/](?:components[\\/](?:VideoTimelinePro|VideoTransitionsPanel|VideoMediaBin|MonitorTransformOverlay|video-editor[\\/])|utils[\\/](?:videoTimelinePro|videoTransitionsEngine|videoTimelineFxFfmpeg|videoTransitionAudio|videoEditorTimelineActions|videoNleProSuite|videoNleStudioPlus|videoProTools|videoPlaybackSync|videoExportMediaCollector|proEditEngine|canvasGaussianBlur))/,
                priority: 23,
              },
              {
                name: 'studio-catalog-engines',
                test: /src[\\/]utils[\\/](?:studioOmni1000|studioMega400|avUltra500|audioVideoProEngine|studioProSuite|studioEverySectionPro|studioCrossSuitePro)/,
                priority: 22,
              },
              {
                name: 'studio-audio-mastering',
                test: /src[\\/](?:components[\\/]AudioMasteringWorkspace|utils[\\/](?:audioAlbumCreator|audioReleaseMetadata|autoAudioTune|audioMaster|bpmAnalyzer|musicalKeyDetector|offlineAudioSpectrum|audioTranscribePrep|fullSongTranscription|demoAudio|audioTrim))/,
                priority: 21,
              },
              {
                name: 'studio-export-ui',
                test: /src[\\/]components[\\/](?:ExportModal|ExportDiagnosticPanel|PreviewExportResultCard|export-modal[\\/])/,
                priority: 20,
              },
              {
                name: 'studio-export-engine',
                test: /src[\\/]utils[\\/](?:hevcExport|gpuAcceleration|safeModeExport|streamingExport|exportFormats|exportResolution|exportDiagnostics|exportResourceGuard|backgroundExportKeepalive|batchExportRunner|exportEta|exportPreview|unifiedExportStudio)/,
                priority: 19,
              },
              {
                name: 'studio-inspector',
                test: /src[\\/](?:components[\\/](?:InspectorSidebar|InspectorSectionDropdown)|utils[\\/](?:inspectorSections|presetGallery|studioCinemaFx))/,
                priority: 18,
              },
              {
                name: 'studio-modals',
                test: /src[\\/](?:components[\\/](?:UpdateCenterModal|WindowsInstallerModal|HardwareOptimizerModal|ProductionNotesModal|StudioToolsModal|ProjectManagerModal|AuthModal|ApiKeySettingsModal|CommandPaletteModal|KeyboardShortcutsPanel|StudioHomeLauncher)|utils[\\/](?:appVersion|projectBackup|productionNotes|systemHardwareOptimizer|usePWAInstall|windowsInstallerKit|windowsExeBuilder))/,
                priority: 17,
              },
              {
                name: 'studio-lyrics-timeline',
                test: /src[\\/](?:components[\\/](?:LyricsPanel|LyricFlowTrack|StudioTimeline)|utils[\\/](?:lyrics|lyricAutoSync|lyricBeatGrid|lyricBeatVibration|lyricFlowMode|lyricRhythmCorrection|timelineEditor|waveformZoom|studioToolkit2026))/,
                priority: 16,
              },
              {
                name: 'studio-renderer',
                test: /src[\\/](?:components[\\/]StagePreview|utils[\\/](?:visualizerRenderer|visualizerSmoothing|visualizerTransform|visualizerTransitions|visualizerEffects|waveformStyle|offscreenStagePipeline|beatFade|beatPulseOverlay|beatPulseEffect|beatDetector|renderPerfCache))/,
                priority: 14,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
