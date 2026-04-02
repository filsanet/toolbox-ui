export { fmt, setStatus, makeOutputItem, setupDropzone, showChip } from './utils';

// ffmpeg.wasm lazy loader — stub until implemented
let ffmpegModule: any = null;
export async function getFFmpeg() {
  if (!ffmpegModule) {
    // TODO: load @ffmpeg/ffmpeg from CDN
    // const { FFmpeg } = await import('https://unpkg.com/@ffmpeg/ffmpeg@0.12.x/dist/esm/index.js');
    throw new Error('ffmpeg.wasm not yet loaded — implement getFFmpeg()');
  }
  return ffmpegModule;
}
