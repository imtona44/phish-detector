// node promo/render.mjs            renders promo/phish-detector-promo.mp4 (needs ffmpeg; run soundtrack.py first)
// node promo/render.mjs 3.2 8 ...  saves single frames to test-results/promo/ instead
import { chromium } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const FPS = 60, DURATION = 27, here = new URL('./', import.meta.url), out = new URL('../test-results/promo/', here);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const png = `data:image/png;base64,${(await readFile(new URL('block-page.png', here))).toString('base64')}`; // inline, so the canvas stays readable
await page.addInitScript((src) => { window.MANUAL = true; window.BLOCK_PAGE = src; }, png);
await page.goto(new URL('promo.html', here).href);
await page.evaluate(() => window.ready);
const frame = async (t) => Buffer.from(await page.evaluate((t) => { draw(t); return document.getElementById('c').toDataURL('image/jpeg', 0.97).split(',')[1]; }, t), 'base64');
const times = process.argv.slice(2);
if (times.length) for (const t of times) await writeFile(new URL(`${t}.jpg`, out), await frame(+t));
else {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-', '-i', 'soundtrack.wav',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:a', 'aac', '-b:a', '192k', '-t', DURATION, '-movflags', '+faststart', 'phish-detector-promo.mp4'], { cwd: here, stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < FPS * DURATION; i++) if (!ff.stdin.write(await frame(i / FPS))) await new Promise((r) => ff.stdin.once('drain', r));
  ff.stdin.end(); await new Promise((r) => ff.on('close', r));
}
await browser.close();
