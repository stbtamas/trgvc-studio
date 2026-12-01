/**
 * Pure Official Release Kit Generator for TRGVC Studio AI Creative Lab.
 * Generates Spotify/Apple editorial pitches, press release copy, YouTube descriptions,
 * social media launch captions, and 4K album cover art prompts.
 */

export interface ReleaseKitInput {
  trackTitle: string;
  artistName: string;
  genre: string;
  mood: string;
  releaseDate: string;
  bpm?: number | null;
  musicalKey?: string;
  highlights?: string;
}

export interface GeneratedReleaseKit {
  spotifyEditorialPitch: string;
  pressReleaseBlurb: string;
  youtubeDescription: string;
  socialPromoCaptions: string[];
  coverArtPrompt: string;
  hashtags: string[];
}

function cleanSlugTag(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 24);
}

export function generateOfficialReleaseKit(input: ReleaseKitInput): GeneratedReleaseKit {
  const title = input.trackTitle.trim() || 'Untitled Single';
  const artist = input.artistName.trim() || 'Independent Artist';
  const genre = input.genre.trim() || 'Electronic';
  const mood = input.mood.trim() || 'atmospheric, driving, cinematic';
  const releaseDate = input.releaseDate.trim() || 'Out Now';
  const bpmNote = input.bpm && input.bpm > 0 ? `${Math.round(input.bpm)} BPM` : null;
  const keyNote = input.musicalKey?.trim() || null;
  const techSpec = [bpmNote, keyNote].filter(Boolean).join(' · ');
  const highlights = input.highlights?.trim();

  const spotifyEditorialPitch = [
    `"${title}" by ${artist} is a ${mood} ${genre} release`,
    techSpec ? `(${techSpec})` : '',
    highlights ? `highlighting ${highlights}.` : 'crafted with polished studio dynamics and wide stereo depth.',
    `Built for late-night editorial playlists, creator showcases, and focused listening sessions.`,
  ]
    .filter(Boolean)
    .join(' ');

  const pressReleaseBlurb = [
    `${artist} unveils "${title}", a new ${genre} record arriving ${releaseDate}.`,
    `Blending ${mood} textures${techSpec ? ` at ${techSpec}` : ''}, the track delivers a crisp, modern studio production mastered for streaming and club playback.`,
    highlights ? `Standout moment: ${highlights}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const youtubeDescription = [
    `${artist} — ${title} (Official Audio / Visualizer)`,
    `Release Date: ${releaseDate}`,
    `Genre: ${genre}${techSpec ? ` · ${techSpec}` : ''}`,
    '',
    highlights ? `About the track: ${highlights}` : `Produced and mastered in TRGVC Studio.`,
    '',
    'Chapters:',
    '0:00 Intro',
    '0:32 First Verse / Build',
    '1:15 Main Hook / Drop',
    '2:20 Bridge & Outro',
    '',
    `© ${new Date().getFullYear()} ${artist}. All rights reserved.`,
  ].join('\n');

  const baseTags = [
    cleanSlugTag(genre),
    cleanSlugTag(artist),
    'newmusic',
    'musicrelease',
    'studio',
    'independentartist',
  ].filter(Boolean);
  const hashtags = Array.from(new Set(baseTags)).map((t) => `#${t}`);

  const socialPromoCaptions = [
    `"${title}" is officially ${releaseDate === 'Out Now' ? 'out now' : `dropping ${releaseDate}`}. Turn it up with headphones on. ${hashtags.slice(0, 4).join(' ')}`,
    `Behind the mix of "${title}" — ${mood} ${genre}${techSpec ? ` at ${techSpec}` : ''}. Link in bio to stream the full master.`,
    `New visual + full-song master for "${title}" by ${artist}. Tell me which section hits hardest.`,
  ];

  const coverArtPrompt = `Editorial 1:1 album cover art for "${title}" by ${artist}, ${genre} aesthetic, ${mood} atmosphere, architectural dramatic rim lighting, fine 35mm grain, ultra-clean composition with zero text or logos, 4K commercial vinyl sleeve photography.`;

  return {
    spotifyEditorialPitch,
    pressReleaseBlurb,
    youtubeDescription,
    socialPromoCaptions,
    coverArtPrompt,
    hashtags,
  };
}
