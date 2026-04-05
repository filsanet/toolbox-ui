import { nowStamp } from './utils';
import { transcodeWebMRecording, mimeFor } from './webcodecs-mux';

/**
 * Convert MediaRecorder chunks (WebM) to the desired output format.
 * For 'webm', returns the raw blob. For 'mp4', transcodes via WebCodecs (H.264 + AAC).
 */
export async function convertVideoRecording(
  chunks: Blob[],
  outFmt: string,
  onProgress?: (pct: number) => void,
): Promise<{ blob: Blob; name: string }> {
  const name = `video-${nowStamp()}.${outFmt}`;
  const webmBlob = new Blob(chunks, { type: 'video/webm' });
  if (outFmt === 'webm') return { blob: webmBlob, name };
  return transcodeWebMRecording(webmBlob, outFmt, onProgress);
}
