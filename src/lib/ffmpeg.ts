import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';

export { fetchFile } from '@ffmpeg/util';

let _ff: FFmpeg | null = null;
let _loading: Promise<FFmpeg> | null = null;

const CORE = 'https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm';

/** Returns a shared FFmpeg instance, loading it on first call. */
export async function getFFmpeg(): Promise<FFmpeg> {
  if (_ff) return _ff;
  if (_loading) return _loading;
  _loading = (async () => {
    const ff = new FFmpeg();
    await ff.load({
      coreURL: await toBlobURL(`${CORE}/ffmpeg-core.js`,   'text/javascript'),
      wasmURL: await toBlobURL(`${CORE}/ffmpeg-core.wasm`, 'application/wasm'),
    });
    _ff = ff;
    return ff;
  })();
  return _loading;
}

const MIME: Record<string, string> = {
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', wav: 'audio/wav', aac: 'audio/aac',
  flac: 'audio/flac', ogg: 'audio/ogg',
};
export const mimeFor = (ext: string) => MIME[ext] ?? 'application/octet-stream';
