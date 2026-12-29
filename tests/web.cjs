// Browser smoke tests with a simulated Tauri bridge. No external requests.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const target = path.resolve('src-tauri/target/screenshots');
const url = require('node:url').pathToFileURL(process.cwd() + '/web/index.html').href;
const errors = [];
async function main() {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL, headless: true });
  try {
    for (const lang of ['en', 'it']) {
      const page = await browser.newPage({
        locale: lang + '-' + (lang === 'it' ? 'IT' : 'US'),
        viewport: { width: 1060, height: 760 },
        deviceScaleFactor: 1,
        reducedMotion: 'reduce',
      });
      page.setDefaultTimeout(30000);
      page.on('pageerror', (e) => errors.push(String(e)));
      const it = lang === 'it';
      const dir = path.join(target, lang);
      fs.mkdirSync(dir, { recursive: true });
      await page.addInitScript(
        ({ it }) => {
          const handlers = {};
          const env = {
            outputDir: 'C:\\Downloads\\media-grab',
            ytDlpAvailable: true,
            ffmpegAvailable: true,
            denoAvailable: true,
            autoSetup: true,
          };
          window.__TAURI__ = {
            app: { getVersion: async () => '0.0.0' },
            dialog: { open: async () => 'D:\\My Videos' },
            clipboardManager: { readText: async () => 'https://www.youtube.com/playlist?list=PLdemoTravel' },
            event: { listen: async (name, cb) => (handlers[name] = cb) },
            core: {
              invoke: async (name, data) => {
                if (name === 'environment') return env;
                if (name === 'open_link') {
                  window.link = data.key;
                  return;
                }
                if (name === 'analyze') {
                  if (data.url.includes('example.org')) throw 'unsupported';
                  const titles = it
                    ? ['Alba sul mare', 'Una giornata a Roma', 'Il porto di Ostia', 'Sul lungomare']
                    : ['Sunrise by the sea', 'A day in Rome', 'Ostia harbour', 'The seafront'];
                  return {
                    title: it ? 'Diario di viaggio' : 'Travel diary',
                    creator: 'Andrea Vitolo',
                    source: 'YouTube',
                    duration: 375,
                    isPlaylist: data.url.includes('list='),
                    resolutions: [1080, 720, 480],
                    currentIndex: data.url.includes('v=') ? 3 : null,
                    entries: titles.map((title, i) => ({
                      title,
                      index: i + 1,
                      duration: [182, 224, 311, 215][i],
                      available: !(i === 1 && data.url.includes('v=')),
                    })),
                  };
                }
                if (name === 'download') {
                  window.sent = data.request;
                  return new Promise((resolve, reject) => {
                    window.finish = () => resolve(data.request.playlistItems?.length ?? 1);
                    window.stop = () => reject('cancelled');
                    window.step = (files, percent) => {
                      handlers['download-item']({ payload: data.request.playlistItems?.[files] ?? null });
                      if (files) handlers['download-file']({ payload: files });
                      handlers['download-progress']({
                        payload: { percent, speed: '4.5 MiB/s', eta: '00:04' },
                      });
                    };
                    window.step(0, 20);
                  });
                }
                if (name === 'cancel_download') window.stop();
              },
            },
          };
        },
        { it },
      );
      await page.goto(url);
      assert.equal(await page.title(), 'media-grab');
      assert.equal((await page.locator('.brand').textContent()).trim(), 'media-grab');
      assert.equal(await page.locator('#about-title').textContent(), 'media-grab');
      const click = async (selector) => page.locator('#' + selector).click();
      const check = async () => {
        const dims = await page.evaluate(() => [
          innerWidth,
          innerHeight,
          document.body.scrollWidth,
          document.body.scrollHeight,
        ]);
        assert.equal(dims[0], dims[2]);
        assert.equal(dims[1], dims[3]);
      };
      const shot = async (n) => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(100);
        if (process.env.SCREENSHOTS) await page.screenshot({ path: dir + '/' + n + '.png' });
        await check();
      };
      assert.equal(await page.innerText('#status'), it ? 'Pronto' : 'Ready');
      await shot('home');
      await click('about-button');
      await shot('about');
      for (const key of ['website', 'author', 'repository', 'releases']) {
        await page.click('#about [data-link="' + key + '"]');
        assert.equal(await page.evaluate(() => window.link), key);
      }
      await click('dismiss');
      await page.fill('#url-input', 'https://example.org/a');
      await click('analyze-button');
      assert.match(await page.innerText('#toast'), it ? /supportati/ : /Use a YouTube/);
      await click('clear-button');
      await click('paste-button');
      await shot('pasted');
      await click('analyze-button');
      await shot('list');
      await page.click('#playlist-items label:nth-child(2)');
      await shot('selected');
      await click('audio-tab');
      await shot('audio');
      await page.selectOption('#quality-select', 'MP3 320');
      await shot('mp3');
      await click('download-button');
      assert.deepEqual(await page.evaluate(() => window.sent.playlistItems), [1, 3, 4]);
      assert.equal(await page.evaluate(() => window.sent.choice), 'MP3 320');
      await shot('start');
      await page.evaluate(() => step(1, 65));
      await shot('half');
      await page.evaluate(() => step(2, 56));
      await shot('more');
      await page.evaluate(() => finish());
      await shot('done');
      assert.equal(await page.innerText('#progress-title'), it ? 'Download completato' : 'Download complete');
      await page.click('[data-lang="' + (it ? 'en' : 'it') + '"]');
      assert.equal(await page.innerText('#progress-title'), it ? 'Download complete' : 'Download completato');
      assert.equal(await page.inputValue('#quality-select'), 'MP3 320');
      assert.equal(await page.locator('#playlist-items input:checked').count(), 3);
      await page.reload();
      assert.equal(await page.innerText('#status'), it ? 'Ready' : 'Pronto');
      await page.click('[data-lang="' + lang + '"]');
      await page.setViewportSize({ width: 780, height: 650 });
      await click('paste-button');
      await click('analyze-button');
      await click('playlist-toggle');
      assert(await page.isDisabled('#download-button'));
      await click('playlist-toggle');
      await click('choose-folder');
      await click('download-button');
      assert.deepEqual(await page.evaluate(() => window.sent.playlistItems), [1, 2, 3, 4]);
      assert.equal(await page.evaluate(() => window.sent.outputDir), 'D:\\My Videos');
      await shot('small');
      await click('cancel-button');
      assert.equal(await page.innerText('#progress-title'), it ? 'Download annullato' : 'Download canceled');
      await click('clear-button');
      await page.fill('#url-input', 'https://youtube.com/watch?v=abc&list=test');
      await click('analyze-button');
      assert.equal(await page.locator('#playlist-items input:checked').count(), 1);
      assert.equal(await page.locator('#playlist-items input:checked').inputValue(), '3');
      assert.equal(await page.locator('#playlist-items input:disabled').count(), 1);
      await page.fill('#url-input', 'https://youtube.com/watch?v=abc');
      await click('analyze-button');
      await page.selectOption('#quality-select', '720p');
      await click('download-button');
      assert.equal(await page.evaluate(() => window.sent.playlistItems), null);
      await page.evaluate(() => finish());
      await shot('single');
      console.log(lang, 'PASS');
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e, errors);
  process.exitCode = 1;
});
