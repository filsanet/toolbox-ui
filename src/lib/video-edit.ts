import { getFFmpeg, fetchFile, mimeFor } from './ffmpeg';

/**
 * Returns FFmpeg codec args for trimming a video.
 * Same-container trim uses stream copy; cross-container re-encodes.
 */
export function videoTrimArgs(inExt: string, outFmt: string): string[] {
  if (inExt === outFmt) return ['-c', 'copy'];
  if (outFmt === 'mp4' || outFmt === 'mov') {
    return ['-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac'];
  }
  return ['-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-speed', '4', '-c:a', 'libopus'];
}

/**
 * Returns FFmpeg codec args for converting a video to the given format and quality.
 * @param outFmt   'mp4' | 'webm' | 'mov'
 * @param quality  'fast' | 'balanced' | 'high'
 */
export function videoConvertArgs(outFmt: string, quality: string): string[] {
  const h264Preset = quality === 'fast' ? 'ultrafast' : quality === 'high' ? 'slow' : 'medium';
  const vp9Speed   = quality === 'fast' ? '8'         : quality === 'high' ? '1'    : '4';
  const map: Record<string, string[]> = {
    mp4:  ['-c:v', 'libx264',    '-preset', h264Preset, '-c:a', 'aac'],
    webm: ['-c:v', 'libvpx-vp9', '-crf', '33', '-b:v', '0', '-speed', vp9Speed, '-c:a', 'libopus'],
    mov:  ['-c:v', 'libx264',    '-preset', h264Preset, '-c:a', 'aac'],
  };
  return map[outFmt] ?? ['-c', 'copy'];
}

/**
 * Trim a video file using FFmpeg.
 * @param startVal  Start time string ("HH:MM:SS" or "MM:SS")
 * @param endVal    End time string; if empty, trims to end of file
 */
export async function trimVideo(
  file: File,
  startVal: string,
  endVal: string,
  outFmt: string,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const ff = await getFFmpeg();
  const inExt = file.name.split('.').pop()?.toLowerCase() ?? 'mp4';

  const handler = onProgress
    ? ({ progress }: { progress: number }) =>
        onProgress(Math.round(Math.min(1, Math.max(0, progress)) * 100))
    : null;
  if (handler) ff.on('progress', handler);

  await ff.writeFile(`input.${inExt}`, await fetchFile(file));
  const args = ['-i', `input.${inExt}`, '-ss', startVal];
  if (endVal) args.push('-to', endVal);
  args.push(...videoTrimArgs(inExt, outFmt), `output.${outFmt}`);
  await ff.exec(args);
  if (handler) ff.off('progress', handler);

  const data = await ff.readFile(`output.${outFmt}`) as Uint8Array;
  const blob = new Blob([data], { type: mimeFor(outFmt) });
  await ff.deleteFile(`input.${inExt}`);
  await ff.deleteFile(`output.${outFmt}`);
  return blob;
}

/**
 * Convert a video file to a different format/quality using FFmpeg.
 */
export async function convertVideo(
  file: File,
  outFmt: string,
  quality: string,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const ff = await getFFmpeg();
  const inExt = file.name.split('.').pop()?.toLowerCase() ?? 'mp4';

  const handler = onProgress
    ? ({ progress }: { progress: number }) =>
        onProgress(Math.round(Math.min(1, Math.max(0, progress)) * 100))
    : null;
  if (handler) ff.on('progress', handler);

  await ff.writeFile(`input.${inExt}`, await fetchFile(file));
  await ff.exec(['-i', `input.${inExt}`, ...videoConvertArgs(outFmt, quality), `output.${outFmt}`]);
  if (handler) ff.off('progress', handler);

  const data = await ff.readFile(`output.${outFmt}`) as Uint8Array;
  const blob = new Blob([data], { type: mimeFor(outFmt) });
  await ff.deleteFile(`input.${inExt}`);
  await ff.deleteFile(`output.${outFmt}`);
  return blob;
}
