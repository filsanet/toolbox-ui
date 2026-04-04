import { getFFmpeg, fetchFile, mimeFor } from './ffmpeg';

/** Returns FFmpeg codec args for the given output format. */
export function codecArgsFor(fmt: string): string[] {
  const map: Record<string, string[]> = {
    mp3:  ['-c:a', 'libmp3lame', '-q:a', '2'],
    wav:  ['-c:a', 'pcm_s16le'],
    aac:  ['-c:a', 'aac', '-b:a', '128k'],
    flac: ['-c:a', 'flac'],
  };
  return map[fmt] ?? ['-c:a', 'copy'];
}

/**
 * Trim an audio file using FFmpeg.
 * @param file     Input audio file
 * @param startSec Start time in seconds
 * @param endSec   End time in seconds
 * @param outFmt   Output format (mp3, wav, aac, flac, …)
 * @param onProgress  Optional callback with 0–100 progress value
 * @returns Output Blob in the requested format
 */
export async function trimAudio(
  file: File,
  startSec: number,
  endSec: number,
  outFmt: string,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const ff = await getFFmpeg();
  const inExt = file.name.split('.').pop()?.toLowerCase() ?? 'mp3';

  const handler = onProgress
    ? ({ progress }: { progress: number }) =>
        onProgress(Math.round(Math.min(1, Math.max(0, progress)) * 100))
    : null;
  if (handler) ff.on('progress', handler);

  await ff.writeFile(`input.${inExt}`, await fetchFile(file));
  await ff.exec([
    '-i', `input.${inExt}`,
    '-ss', startSec.toFixed(3),
    '-to', endSec.toFixed(3),
    ...codecArgsFor(outFmt),
    `output.${outFmt}`,
  ]);
  if (handler) ff.off('progress', handler);

  const data = await ff.readFile(`output.${outFmt}`) as Uint8Array;
  await ff.deleteFile(`input.${inExt}`);
  await ff.deleteFile(`output.${outFmt}`);
  return new Blob([data], { type: mimeFor(outFmt) });
}
