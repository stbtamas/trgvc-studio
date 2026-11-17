export type ExportCanvasSurface = HTMLCanvasElement | OffscreenCanvas;

export interface ClientGpuStatus {
  hasOffscreenCanvas: boolean;
  hasWebGpu: boolean;
  webglRenderer: string | null;
}

export function detectClientGpuStatus(): ClientGpuStatus {
  if (typeof window === 'undefined') {
    return {
      hasOffscreenCanvas: false,
      hasWebGpu: false,
      webglRenderer: null,
    };
  }

  const hasOffscreenCanvas = typeof OffscreenCanvas !== 'undefined';
  const hasWebGpu = typeof navigator !== 'undefined' && 'gpu' in navigator;
  let webglRenderer: string | null = null;

  try {
    const probeCanvas = document.createElement('canvas');
    const gl =
      (probeCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ??
      (probeCanvas.getContext('webgl') as WebGLRenderingContext | null);
    if (gl) {
      const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugExt) {
        const renderer = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
        if (typeof renderer === 'string' && renderer.trim().length > 0) {
          webglRenderer = renderer.trim();
        }
      }
    }
  } catch {
    webglRenderer = null;
  }

  return {
    hasOffscreenCanvas,
    hasWebGpu,
    webglRenderer,
  };
}

export interface ExportSurfaceBuffer {
  surface: ExportCanvasSurface;
  ctx: CanvasRenderingContext2D;
}

/**
 * Allocates an export rendering surface optimized for GPU-backed 2D compositing
 * when GPU acceleration is requested.
 */
export function createExportCanvasSurface(
  width: number,
  height: number,
  preferGpu: boolean
): ExportSurfaceBuffer {
  const contextOptions: CanvasRenderingContext2DSettings = {
    alpha: false,
    desynchronized: preferGpu,
    willReadFrequently: false,
  };

  if (preferGpu && typeof OffscreenCanvas !== 'undefined') {
    const offscreen = new OffscreenCanvas(width, height);
    const ctx = offscreen.getContext(
      '2d',
      contextOptions
    ) as unknown as CanvasRenderingContext2D | null;
    if (ctx) {
      return { surface: offscreen, ctx };
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', contextOptions);
  if (!ctx) {
    throw new Error('Could not initialize 2D rendering canvas for export.');
  }
  return { surface: canvas, ctx };
}

export function encodeSurfaceToJpegBlob(
  surface: ExportCanvasSurface,
  quality: number = 0.92
): Promise<Blob> {
  if (typeof OffscreenCanvas !== 'undefined' && surface instanceof OffscreenCanvas) {
    return surface.convertToBlob({ type: 'image/jpeg', quality });
  }

  const htmlCanvas = surface as HTMLCanvasElement;
  return new Promise((resolve, reject) => {
    htmlCanvas.toBlob(
      (blob) => {
        if (blob && blob.size > 0) {
          resolve(blob);
        } else {
          reject(new Error('Canvas frame encoder returned an empty frame.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}
