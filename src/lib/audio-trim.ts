import { trimAudioFile } from './webcodecs-mux';

/**
 * Trim an audio file using WebCodecs.
 * @param file     Input audio file
 * @param startSec Start time in seconds
 * @param endSec   End time in seconds
 * @param outFmt   Output format (mp3, wav, aac, webm)
 * @param onProgress  Optional callback with 0–100 progress value (audio trim is fast; fires once at 100)
 * @returns Output Blob in the requested format
 */
export async function trimAudio(
  file: File,
  startSec: number,
  endSec: number,
  outFmt: string,
  onProgress?: (pct: number) => void,
): Promise<Blob> {
  const blob = await trimAudioFile(file, startSec, endSec, outFmt);
  onProgress?.(100);
  return blob;
}
