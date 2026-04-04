import { nowStamp } from './utils';
import { getFFmpeg, fetchFile, mimeFor } from './ffmpeg';

/**
 * Run a countdown from `seconds` to 0.
 * Calls `onTick` immediately with the initial value, then once per second.
 * Calls `onDone` when the count reaches 0.
 * Returns a cancel function that stops the countdown.
 */
export function runCountdown(
  seconds: number,
  onTick: (remaining: number) => void,
  onDone: () => void,
): () => void {
  let count = seconds;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let cancelled = false;

  onTick(count);

  const tick = () => {
    if (cancelled) return;
    count--;
    if (count <= 0) { onDone(); return; }
    onTick(count);
    timeoutId = setTimeout(tick, 1000);
  };

  timeoutId = setTimeout(tick, 1000);
  return () => {
    cancelled = true;
    if (timeoutId !== null) clearTimeout(timeoutId);
  };
}

/**
 * Start a 1-second elapsed timer.
 * Calls `onTick` with the elapsed seconds on each tick.
 * Returns a stop function.
 */
export function startElapsedTimer(onTick: (elapsed: number) => void): () => void {
  let elapsed = 0;
  const id = setInterval(() => {
    elapsed++;
    onTick(elapsed);
  }, 1000);
  return () => clearInterval(id);
}

/**
 * Start a live waveform visualizer driven by Web Audio API.
 * Draws to `canvas` and updates `levelFill` width (0–100%).
 * Returns a stop function that cancels the animation and closes the AudioContext.
 */
export function startWaveformViz(
  stream: MediaStream,
  canvas: HTMLCanvasElement,
  levelFill: HTMLElement,
): () => void {
  const audioCtx = new AudioContext();
  const src = audioCtx.createMediaStreamSource(stream);
  const analyser = audioCtx.createAnalyser();
  analyser.fftSize = 256;
  src.connect(analyser);

  const cctx = canvas.getContext('2d')!;
  const data = new Uint8Array(analyser.frequencyBinCount);
  let animFrameId: number | null = null;

  const draw = () => {
    animFrameId = requestAnimationFrame(draw);
    analyser.getByteFrequencyData(data);
    canvas.width  = canvas.offsetWidth;
    canvas.height = canvas.offsetHeight;
    cctx.clearRect(0, 0, canvas.width, canvas.height);
    const barW = (canvas.width / data.length) * 2;
    let x = 0;
    for (const v of data) {
      const h = (v / 255) * canvas.height;
      cctx.fillStyle = `rgba(202, 36, 32, ${v / 255})`;
      cctx.fillRect(x, canvas.height - h, barW, h);
      x += barW + 1;
    }
    const avg = data.reduce((a, b) => a + b, 0) / data.length;
    levelFill.style.width = (avg / 128 * 100) + '%';
  };
  draw();

  return () => {
    if (animFrameId !== null) cancelAnimationFrame(animFrameId);
    audioCtx.close();
  };
}

/**
 * Convert MediaRecorder chunks to the desired output format.
 * For 'webm', returns the raw blob. For other formats, transcodes via FFmpeg.
 * Returns the output blob and a timestamped filename.
 */
export async function convertRecording(
  chunks: Blob[],
  outFmt: string,
): Promise<{ blob: Blob; name: string }> {
  const name = `audio-${nowStamp()}.${outFmt}`;
  const webmBlob = new Blob(chunks, { type: 'audio/webm' });

  if (outFmt === 'webm') {
    return { blob: webmBlob, name };
  }

  const codecMap: Record<string, string[]> = {
    mp3: ['-c:a', 'libmp3lame', '-q:a', '2'],
    wav: ['-c:a', 'pcm_s16le'],
  };
  const ff = await getFFmpeg();
  await ff.writeFile('input.webm', await fetchFile(webmBlob));
  await ff.exec(['-i', 'input.webm', ...(codecMap[outFmt] ?? ['-c:a', 'copy']), `output.${outFmt}`]);
  const data = await ff.readFile(`output.${outFmt}`) as Uint8Array;
  await ff.deleteFile('input.webm');
  await ff.deleteFile(`output.${outFmt}`);
  return { blob: new Blob([data], { type: mimeFor(outFmt) }), name };
}
