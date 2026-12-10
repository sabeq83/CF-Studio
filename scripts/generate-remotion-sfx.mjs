#!/usr/bin/env node
/**
 * Generates 4 short, clean, royalty-free UI/motion WAV SFX assets
 * deterministically via ffmpeg synth into public/assets/sfx/.
 * Safe to run repeatedly; skips existing valid files unless --force is passed.
 */

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const SFX_DEFINITIONS = Object.freeze([
  {
    name: 'whoosh',
    filename: 'whoosh.wav',
    durationSec: 0.28,
    // Soft air sweep using deterministic sine-modulated pink-like noise band
    args: [
      '-f', 'lavfi',
      '-i', 'anoisesrc=d=0.28:c=pink:r=44100:a=0.35:s=17',
      '-af', 'highpass=f=220,lowpass=f=1800,afade=t=in:st=0:d=0.07,afade=t=out:st=0.11:d=0.17,volume=0.85'
    ]
  },
  {
    name: 'pop',
    filename: 'pop.wav',
    durationSec: 0.14,
    // Crisp pitch-up bubble pop (340Hz -> 720Hz)
    args: [
      '-f', 'lavfi',
      '-i', 'aevalsrc=exprs=0.45*sin(2*PI*(340+380*(t/0.14))*t)*exp(-18*t):d=0.14:s=44100',
      '-af', 'afade=t=in:st=0:d=0.008,afade=t=out:st=0.08:d=0.06'
    ]
  },
  {
    name: 'ding',
    filename: 'ding.wav',
    durationSec: 0.38,
    // Gentle warm chime chord (880Hz + 1320Hz harmonic)
    args: [
      '-f', 'lavfi',
      '-i', 'aevalsrc=exprs=(0.34*sin(2*PI*880*t)+0.16*sin(2*PI*1320*t))*exp(-8.5*t):d=0.38:s=44100',
      '-af', 'afade=t=in:st=0:d=0.01,afade=t=out:st=0.20:d=0.18'
    ]
  },
  {
    name: 'click',
    filename: 'click.wav',
    durationSec: 0.08,
    // Soft modern UI click
    args: [
      '-f', 'lavfi',
      '-i', 'aevalsrc=exprs=0.42*sin(2*PI*(1100-520*(t/0.08))*t)*exp(-38*t):d=0.08:s=44100',
      '-af', 'afade=t=in:st=0:d=0.004,afade=t=out:st=0.04:d=0.04'
    ]
  }
]);

export async function ensureRemotionSfxAssets({
  outputDir = path.join(process.cwd(), 'public', 'assets', 'sfx'),
  force = false
} = {}) {
  await fsp.mkdir(outputDir, { recursive: true });
  const results = [];

  for (const def of SFX_DEFINITIONS) {
    const outPath = path.join(outputDir, def.filename);
    if (!force && fs.existsSync(outPath) && fs.statSync(outPath).size > 1024) {
      results.push({ name: def.name, path: outPath, size: fs.statSync(outPath).size, skipped: true });
      continue;
    }

    await execFileAsync('ffmpeg', [
      '-y',
      ...def.args,
      '-ac', '1',
      '-ar', '44100',
      '-sample_fmt', 's16',
      outPath
    ]);

    const stat = fs.statSync(outPath);
    if (!stat.size || stat.size <= 1024) {
      throw new Error(`SFX output invalid or too small for ${outPath} (${stat.size} bytes)`);
    }
    results.push({ name: def.name, path: outPath, size: stat.size, skipped: false });
  }

  return results;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirectRun) {
  const force = process.argv.includes('--force');
  ensureRemotionSfxAssets({ force })
    .then((items) => {
      for (const item of items) {
        console.log(`[Remotion SFX] ${item.name} -> ${item.path} (${item.size} bytes${item.skipped ? ', cached' : ''})`);
      }
    })
    .catch((err) => {
      console.error('[Remotion SFX] Error:', err);
      process.exit(1);
    });
}
