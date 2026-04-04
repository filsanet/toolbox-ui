/**
 * Decode the first audio channel from a File into PCM float samples.
 * Throws if the file cannot be decoded (caller should catch and use a fallback).
 */
export async function decodeAudioFile(file: File): Promise<Float32Array> {
  const buf = await file.arrayBuffer();
  const audioCtx = new AudioContext();
  const decoded = await audioCtx.decodeAudioData(buf);
  await audioCtx.close();
  return decoded.getChannelData(0);
}

/**
 * Compute per-bar RMS values from a PCM Float32Array.
 * Returns a Float32Array of length numBars with values in [0, 1].
 */
export function computeRmsBars(channelData: Float32Array, numBars: number): Float32Array {
  const samples = channelData.length;
  const samplesPerBar = Math.ceil(samples / numBars);
  const result = new Float32Array(numBars);
  for (let i = 0; i < numBars; i++) {
    let sumSq = 0;
    for (let j = 0; j < samplesPerBar; j++) {
      const s = channelData[Math.min(i * samplesPerBar + j, samples - 1)] ?? 0;
      sumSq += s * s;
    }
    result[i] = Math.sqrt(sumSq / samplesPerBar);
  }
  return result;
}

/**
 * Draw RMS bars onto a 2D canvas context.
 * The context should already be scaled for devicePixelRatio if needed.
 */
export function drawWaveformBars(
  ctx: CanvasRenderingContext2D,
  bars: Float32Array,
  width: number,
  height: number,
  color = '#ca2420',
  alpha = 0.55,
  barW = 2,
  gap = 1,
): void {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  for (let i = 0; i < bars.length; i++) {
    const barH = Math.max(2, Math.min(bars[i] * height * 3, height * 0.95));
    const x = i * (barW + gap);
    ctx.fillRect(x, (height - barH) / 2, barW, barH);
  }
  ctx.globalAlpha = 1;
}

/**
 * Full pipeline: decode file → compute RMS bars → draw onto canvas.
 * Falls back to a flat placeholder if decoding fails.
 */
export async function renderWaveform(file: File, canvas: HTMLCanvasElement): Promise<void> {
  const W = canvas.parentElement?.clientWidth ?? canvas.offsetWidth;
  const H = 80;
  canvas.width = Math.round(W * devicePixelRatio);
  canvas.height = Math.round(H * devicePixelRatio);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(devicePixelRatio, devicePixelRatio);

  let channelData: Float32Array;
  try {
    channelData = await decodeAudioFile(file);
  } catch {
    channelData = new Float32Array(2);
  }

  const barW = 2, gap = 1;
  const numBars = Math.max(1, Math.floor(W / (barW + gap)));
  const bars = computeRmsBars(channelData, numBars);
  drawWaveformBars(ctx, bars, W, H);
}
