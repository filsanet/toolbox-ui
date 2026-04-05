import { convertVideoFile, trimVideoFile } from './webcodecs-mux';

/** Parse "MM:SS" or "HH:MM:SS" time strings to seconds. */
export function parseTimeStr(t: string): number {
  const parts = t.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
}

/**
 * Trim a video file using WebCodecs.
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
  const startSec = parseTimeStr(startVal);
  const endSec   = endVal ? parseTimeStr(endVal) : Infinity;
  return trimVideoFile(file, startSec, endSec, outFmt, onProgress);
}

/**
 * Convert a video file to a different format/quality using WebCodecs.
 */
export async function convertVideo(
  file: File,
  outFmt: string,
  quality: string,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const q = (quality === 'fast' || quality === 'high') ? quality : 'balanced';
  return convertVideoFile(file, outFmt, q, onProgress);
}
