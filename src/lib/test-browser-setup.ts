/**
 * Browser test setup: lamejs was written for a single concatenated scope.
 * When Vite converts each CJS file to ESM, constructor functions that were
 * globals in the bundle become undefined in peer modules.
 * Import all constructor modules and expose them on globalThis.
 */

// @ts-ignore
import _MPEGMode    from 'lamejs/src/js/MPEGMode.js';
// @ts-ignore
import _Lame        from 'lamejs/src/js/Lame.js';
// @ts-ignore
import _BitStream   from 'lamejs/src/js/BitStream.js';
// @ts-ignore
import _Encoder     from 'lamejs/src/js/Encoder.js';
// @ts-ignore
import _GainAnalysis from 'lamejs/src/js/GainAnalysis.js';
// @ts-ignore
import _Quantize    from 'lamejs/src/js/Quantize.js';
// @ts-ignore
import _QuantizePVT from 'lamejs/src/js/QuantizePVT.js';
// @ts-ignore
import _Takehiro    from 'lamejs/src/js/Takehiro.js';
// @ts-ignore
import _VBRTag      from 'lamejs/src/js/VBRTag.js';

Object.assign(globalThis, {
  MPEGMode:    _MPEGMode,
  Lame:        _Lame,
  BitStream:   _BitStream,
  Encoder:     _Encoder,
  GainAnalysis: _GainAnalysis,
  Quantize:    _Quantize,
  QuantizePVT: _QuantizePVT,
  Takehiro:    _Takehiro,
  VBRTag:      _VBRTag,
});
