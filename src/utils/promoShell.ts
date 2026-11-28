export type StudioSectionId = 'audio' | 'video' | 'picture' | 'ai';

const VALID_SECTIONS: ReadonlySet<string> = new Set(['audio', 'video', 'picture', 'ai']);

export interface PromoLaunchContext {
  search: string;
  hash: string;
  userAgent: string;
}

/**
 * Determines whether the app should bypass the promotional landing page and boot
 * directly into the interactive VEXORA Studio workspace.
 */
export function shouldAutoLaunchStudio(ctx: PromoLaunchContext): boolean {
  const params = new URLSearchParams(ctx.search || '');
  if (
    params.get('autostart') === '1' ||
    params.get('studio') === '1' ||
    params.get('recovered') === '1' ||
    params.has('section')
  ) {
    return true;
  }

  const normalizedHash = (ctx.hash || '').trim().toLowerCase();
  if (
    normalizedHash === '#studio' ||
    normalizedHash.startsWith('#studio-') ||
    normalizedHash === '#app'
  ) {
    return true;
  }

  // Native Electron desktop builds open straight into the workstation UI
  if (/electron/i.test(ctx.userAgent || '')) {
    return true;
  }

  return false;
}

/**
 * Resolves the requested initial studio workspace section from URL search/hash
 * or explicit promo CTA target.
 */
export function parseInitialStudioSection(input: {
  search?: string;
  hash?: string;
  explicit?: string | null;
}): StudioSectionId {
  const explicit = (input.explicit || '').trim().toLowerCase();
  if (VALID_SECTIONS.has(explicit)) {
    return explicit as StudioSectionId;
  }

  const params = new URLSearchParams(input.search || '');
  const paramSection = (params.get('section') || '').trim().toLowerCase();
  if (VALID_SECTIONS.has(paramSection)) {
    return paramSection as StudioSectionId;
  }

  const hash = (input.hash || '').trim().toLowerCase();
  if (hash.startsWith('#studio-')) {
    const hashSection = hash.slice('#studio-'.length);
    if (VALID_SECTIONS.has(hashSection)) {
      return hashSection as StudioSectionId;
    }
  }

  return 'audio';
}
