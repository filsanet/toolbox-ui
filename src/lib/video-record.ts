import { nowStamp } from './utils';
import { getFFmpeg, fetchFile, mimeFor } from './ffmpeg';

/**
 * Convert MediaRecorder chunks (WebM) to the desired output format.
 * For 'webm', returns the raw blob. For 'mp4', transcodes via FFmpeg (H.264 + AAC).
 */
export async function convertVideoRecording(
  chunks: Blob[],
  outFmt: string,
): Promise<{ blob: Blob; name: string }> {
  const name = `video-${nowStamp()}.${outFmt}`;
  const webmBlob = new Blob(chunks, { type: 'video/webm' });

  if (outFmt === 'webm') {
    return { blob: webmBlob, name };
  }

  const ff = await getFFmpeg();
  await ff.writeFile('input.webm', await fetchFile(webmBlob));
  await ff.exec([
    '-i', 'input.webm',
    '-c:v', 'libx264', '-preset', 'ultrafast',
    '-c:a', 'aac',
    `output.${outFmt}`,
  ]);
  const data = await ff.readFile(`output.${outFmt}`) as Uint8Array;
  await ff.deleteFile('input.webm');
  await ff.deleteFile(`output.${outFmt}`);
  return { blob: new Blob([data], { type: mimeFor(outFmt) }), name };
}
