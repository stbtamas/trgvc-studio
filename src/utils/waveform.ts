/**
 * Extracts normalized amplitude peaks (0.08..1.0) from an audio Blob for timeline waveform rendering.
 */
export async function extractWaveformPeaks(blob: Blob, barCount = 120): Promise<number[]> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      return Array.from({ length: barCount }, (_, i) => 0.25 + 0.4 * Math.abs(Math.sin(i * 0.3)));
    }
    const ctx = new AudioCtx();
    const arrayBuffer = await blob.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const peaks: number[] = [];

    let maxPeak = 0.001;
    for (let i = 0; i < barCount; i++) {
      const start = i * blockSize;
      const end = Math.min(channelData.length, start + blockSize);
      let sumSq = 0;
      const stride = Math.max(1, Math.floor((end - start) / 48));
      let count = 0;
      for (let j = start; j < end; j += stride) {
        const s = channelData[j];
        sumSq += s * s;
        count++;
      }
      const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
      if (rms > maxPeak) maxPeak = rms;
      peaks.push(rms);
    }

    await ctx.close().catch(() => undefined);

    return peaks.map((p) => Math.max(0.08, Math.min(1, p / maxPeak)));
  } catch {
    return Array.from({ length: barCount }, (_, i) => 0.22 + 0.45 * Math.abs(Math.sin(i * 0.35)));
  }
}
