import test from 'node:test';
import assert from 'node:assert/strict';
import { generateOfficialReleaseKit } from './releaseKitGenerator';

test('generateOfficialReleaseKit builds complete editorial pitch, YouTube description, captions, and cover prompt', () => {
  const kit = generateOfficialReleaseKit({
    trackTitle: 'Midnight Pulse',
    artistName: 'TRGVC',
    genre: 'Synthwave',
    mood: 'nocturnal, analog, driving',
    releaseDate: '2026-12-15',
    bpm: 122,
    musicalKey: 'A Minor',
    highlights: 'soaring analog brass hook and punchy sub bass',
  });

  assert.match(kit.spotifyEditorialPitch, /Midnight Pulse/);
  assert.match(kit.spotifyEditorialPitch, /122 BPM/);
  assert.match(kit.pressReleaseBlurb, /TRGVC/);
  assert.match(kit.youtubeDescription, /0:00 Intro/);
  assert.equal(kit.socialPromoCaptions.length, 3);
  assert.match(kit.coverArtPrompt, /zero text or logos/);
  assert.ok(kit.hashtags.includes('#synthwave'));
});
