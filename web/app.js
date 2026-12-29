const tauri = window.__TAURI__;
const invoke = tauri?.core?.invoke;
const listen = tauri?.event?.listen;
const $ = id => document.getElementById(id);
const ui = {
  form: $('link-form'), url: $('url-input'), paste: $('paste-button'), clear: $('clear-button'),
  analyze: $('analyze-button'), status: $('status'), empty: $('empty-state'),
  preview: $('media-preview'), thumbnail: $('thumbnail'), title: $('media-title'),
  playlist: $('playlist-choice'), items: $('playlist-items'), all: $('playlist-toggle'),
  video: $('video-tab'), audio: $('audio-tab'), quality: $('quality-select'),
  folder: $('folder-path'), chooseFolder: $('choose-folder'),
  dependency: $('dependency-note'), dependencyMessage: $('dependency-message'),
  retrySetup: $('retry-setup'), download: $('download-button'), cancel: $('cancel-button'),
  progress: $('progress-card'), progressTitle: $('progress-title'), detail: $('progress-detail'),
  percent: $('progress-percent'), fill: $('progress-fill'), openFolder: $('open-folder'),
};

const state = {
  info: null, url: '', mode: 'video', analyzing: false, downloading: false,
  ready: false, outputDir: '', choices: [], files: 0, total: 0, savedDir: '',
};

function translatedError(error) {
  const raw = error?.message || String(error);
  const [key, ...details] = raw.split('|');
  if (Object.hasOwn(messages, key)) {
    return [t(key), details.join('|')].filter(Boolean).join(' ');
  }
  if (/sign in|log ?in|private video|members.only/i.test(raw)) return t('restricted');
  return t('externalError') + ' ' + raw;
}

function showError(error) {
  const toast = $('toast');
  toast.textContent = translatedError(error);
  toast.hidden = false;
  clearTimeout(showError.timer);
  showError.timer = setTimeout(() => { toast.hidden = true; }, 7000);
}

function duration(seconds) {
  if (seconds == null) return '';
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = String(Math.floor(seconds % 60)).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
}

function updateActions() {
  const busy = state.analyzing || state.downloading;
  const playlist = state.info?.isPlaylist;
  const count = state.choices.filter(box => box.checked).length;
  ui.all.checked = count > 0 && count === state.choices.length;
  ui.all.indeterminate = count > 0 && !ui.all.checked;
  label($('playlist-description'), 'available', count, state.choices.length);
  ui.analyze.disabled = busy || !state.ready;
  label(ui.analyze.querySelector('span'), state.analyzing ? 'analyzeBusy' : 'analyze');
  ui.url.disabled = ui.paste.disabled = ui.clear.disabled = busy;
  ui.clear.hidden = !ui.url.value;
  ui.download.disabled = !state.info || busy || !state.ready || (playlist && !count);
  ui.download.hidden = state.downloading;
  ui.cancel.hidden = !state.downloading;
  ui.video.disabled = ui.audio.disabled = ui.playlist.disabled = ui.chooseFolder.disabled = state.downloading;
  ui.quality.disabled = state.downloading || ui.quality.options.length < 2;
  const button = ui.download.querySelector('span');
  if (!playlist) label(button, 'download', state.mode);
  else label(button, !count ? 'choose' : ui.all.checked ? 'playlist' : 'some', count);
  label(ui.status, !invoke ? 'web' : !state.ready ? (ui.retrySetup.hidden ? 'setup' : 'configure')
    : state.analyzing ? 'analyzing' : state.downloading ? 'active' : 'ready');
  ui.status.classList.toggle('ready', state.ready && !busy);
}

function setFolder(path) {
  state.outputDir = path;
  ui.folder.title = path;
  const parts = path.replace(/[\\/]+$/, '').split(/[\\/]/);
  const parent = document.createElement('span');
  parent.textContent = parts.at(-2) && parts.at(-1) ? parts.at(-2) + ' › ' : '';
  ui.folder.replaceChildren(parent, parts.at(-1) || path);
}

async function setupDependencies() {
  state.setupError = null;
  ui.retrySetup.hidden = true;
  label(ui.dependencyMessage, 'preparing');
  updateActions();
  try {
    let env = await invoke('environment');
    if (!state.outputDir) setFolder(env.outputDir);
    const ready = () => env.ytDlpAvailable && env.ffmpegAvailable && env.denoAvailable;
    if (!ready() && env.autoSetup) {
      ui.dependency.hidden = false;
      env = await invoke('setup_dependencies');
    }
    if (!ready()) throw new Error('manualTools');
    state.ready = true;
    ui.dependency.hidden = true;
  } catch (error) {
    ui.dependency.hidden = ui.retrySetup.hidden = false;
    state.setupError = error;
    literal(ui.dependencyMessage, translatedError(error));
  }
  updateActions();
}

async function pasteClipboard() {
  try {
    const clipboard = tauri?.clipboardManager || navigator.clipboard;
    const value = (await clipboard.readText())?.trim();
    if (!value) { showError('emptyClipboard'); return; }
    if (ui.url.disabled) return;
    ui.url.value = value;
    ui.url.dispatchEvent(new Event('input'));
    ui.url.focus();
  } catch { showError('clipboardFailed'); }
}

function setMode(mode) {
  state.mode = mode;
  const video = mode === 'video';
  ui.video.setAttribute('aria-pressed', String(video));
  ui.audio.setAttribute('aria-pressed', String(!video));
  label($('quality-label'), video ? 'quality' : 'formatAudio');
  const previous = ui.quality.value;
  const choices = video
    ? [['Best', t('best')], ...(state.info?.resolutions || []).map(h =>
        [`${h}p`, state.info?.isPlaylist ? t('upto', h) : `${h}p`])]
    : [['Original', t('original')], ['MP3 320', 'MP3 · 320 kbps'], ['MP3 192', 'MP3 · 192 kbps'], ['M4A', 'M4A'], ['WAV', 'WAV']];
  ui.quality.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  if (choices.some(([value]) => value === previous)) ui.quality.value = previous;
  updateActions();
}

function clearMedia() {
  state.info = null;
  state.url = '';
  state.choices = [];
  ui.empty.hidden = false;
  label($('empty-title'), 'preview');
  label($('empty-copy'), 'instructions');
  ui.preview.hidden = ui.progress.hidden = ui.thumbnail.hidden = true;
  ui.thumbnail.removeAttribute('src');
  ui.items.replaceChildren();
  $('toast').hidden = true;
  setMode(state.mode);
}

function renderPlaylist(info) {
  const rows = document.createDocumentFragment();
  for (const entry of info.entries) {
    const row = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.value = entry.index;
    box.disabled = !entry.available;
    box.checked = entry.available && (info.currentIndex == null || info.currentIndex === entry.index);
    if (entry.available) state.choices.push(box);
    const index = document.createElement('small');
    index.textContent = entry.index;
    const title = document.createElement('span');
    if (entry.available) title.title = title.textContent = entry.title;
    else { title.dataset.text = 'unavailable'; title.textContent = t('unavailable'); }
    const time = document.createElement('small');
    time.textContent = duration(entry.duration);
    row.append(box, index, title, time);
    rows.append(row);
  }
  ui.items.replaceChildren(rows);
  ui.items.scrollTop = 0;
  if (info.currentIndex) ui.items.children[info.currentIndex - 1]?.scrollIntoView({block: 'nearest'});
}

function showMedia(info, url) {
  state.info = info;
  state.url = url;
  ui.empty.hidden = true;
  ui.preview.hidden = false;
  if (info.title) literal(ui.title, info.title);
  else label(ui.title, 'untitled');
  ui.title.title = info.title;
  $('media-meta').textContent = [...new Set([info.creator, info.source])].filter(Boolean).join(' · ');
  ui.playlist.hidden = !info.isPlaylist;
  $('playlist-icon').toggleAttribute('hidden', !info.isPlaylist);
  $('cover').hidden = info.isPlaylist;
  if (info.isPlaylist) {
    renderPlaylist(info);
  } else {
    $('duration').textContent = duration(info.duration);
    $('duration').hidden = info.duration == null;
    if (info.thumbnail) {
      ui.thumbnail.hidden = false;
      ui.thumbnail.src = info.thumbnail;
    }
  }
  setMode(state.mode);
}

async function analyzeLink(event) {
  event.preventDefault();
  if (ui.analyze.disabled) return;
  const url = ui.url.value.trim();
  clearMedia();
  if (!url) { ui.url.focus(); showError('invalidLink'); return; }
  state.analyzing = true;
  label($('empty-title'), 'busyTitle');
  label($('empty-copy'), 'busyNote');
  updateActions();
  try {
    showMedia(await invoke('analyze', { url }), url);
  } catch (error) {
    label($('empty-title'), 'linkFailed');
    label($('empty-copy'), 'checkLink');
    showError(error);
  } finally {
    state.analyzing = false;
    updateActions();
  }
}

async function chooseFolder() {
  try {
    const selected = await tauri.dialog.open({ directory: true, multiple: false, defaultPath: state.outputDir || undefined });
    if (typeof selected === 'string') setFolder(selected);
  } catch (error) { showError(error); }
}

function progress(value) {
  ui.fill.value = value;
  ui.percent.textContent = `${Math.floor(value)}%`;
}

function showCount() {
  label(ui.progressTitle, state.info.isPlaylist ? 'playlistCount' : 'running', state.files, state.total);
}

async function startDownload() {
  if (ui.download.disabled || !state.info || state.url !== ui.url.value.trim()) return;
  const request = {
    url: state.url, outputDir: state.outputDir, mode: state.mode, choice: ui.quality.value,
    playlistItems: state.info.isPlaylist ? state.choices.filter(box => box.checked).map(box => Number(box.value)) : null,
  };
  state.downloading = true;
  state.savedDir = state.outputDir;
  state.files = 0;
  state.total = request.playlistItems?.length ?? 1;
  ui.progress.hidden = ui.cancel.disabled = false;
  ui.openFolder.hidden = true;
  label(ui.detail, 'starting');
  progress(0);
  showCount();
  updateActions();
  ui.progress.scrollIntoView({block: 'nearest'});
  try {
    state.files = await invoke('download', { request });
    label(ui.progressTitle, 'complete');
    label(ui.detail, state.files === 1 ? 'singleReady' : 'manyReady', state.files);
    progress(100);
  } catch (error) {
    const message = error?.message || String(error);
    const canceled = message === 'cancelled';
    label(ui.progressTitle, canceled ? 'cancelled' : state.files ? 'partial' : 'failed');
    label(ui.detail, 'count', state.files, state.total);
    progress(100 * state.files / state.total);
    if (!canceled) showError(message);
  } finally {
    ui.openFolder.hidden = !state.files;
    state.downloading = false;
    updateActions();
  }
}

async function cancelDownload() {
  label(ui.detail, 'cancelling');
  ui.cancel.disabled = true;
  try { await invoke('cancel_download'); }
  catch (error) { ui.cancel.disabled = false; showError(error); }
}

async function init() {
  // Fili luminosi sullo sfondo, disegnati una sola volta.
  for (let i = 0; i < 36; i++) {
    const wave = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    wave.setAttribute('d', `M-20 ${275 + 4*i} C 270 ${305 - 5*i} 320 ${790 - 6*i} 705 ${612 + i} S 1010 ${205 + 5*i} 1140 ${220 + 6*i}`);
    wave.setAttribute('opacity', (0.52 - i * 0.013).toFixed(3));
    $('waves').append(wave);
  }
  applyLanguage();
  document.querySelectorAll('[data-lang]').forEach(button => {
    button.onclick = () => {
      language = button.dataset.lang;
      try { localStorage.setItem('language', language); } catch { /* Session only. */ }
      applyLanguage();
      if (state.setupError) literal(ui.dependencyMessage, translatedError(state.setupError));
      $('toast').hidden = true;
      setMode(state.mode);
    };
  });
  document.querySelectorAll('[data-link]').forEach(button => {
    button.onclick = () => invoke?.('open_link', { key: button.dataset.link }).catch(showError);
  });
  $('about-button').onclick = () => $('about').showModal();
  $('dismiss').onclick = () => $('about').close();
  ui.form.onsubmit = analyzeLink;
  ui.paste.onclick = pasteClipboard;
  ui.clear.onclick = () => { ui.url.value = ''; clearMedia(); ui.url.focus(); };
  ui.url.oninput = () => {
    if (ui.url.value.trim() !== state.url) clearMedia();
    else updateActions();
  };
  ui.video.onclick = () => setMode('video');
  ui.audio.onclick = () => setMode('audio');
  ui.all.onchange = () => {
    for (const box of state.choices) box.checked = ui.all.checked;
    updateActions();
  };
  ui.items.onchange = updateActions;
  ui.chooseFolder.onclick = chooseFolder;
  ui.retrySetup.onclick = setupDependencies;
  ui.download.onclick = startDownload;
  ui.cancel.onclick = cancelDownload;
  ui.openFolder.onclick = async () => {
    try { await invoke('open_folder', { path: state.savedDir }); }
    catch (error) { showError(error); }
  };
  ui.thumbnail.onerror = () => { ui.thumbnail.hidden = true; };
  clearMedia();
  if (!invoke || !listen) {
    label(ui.status, 'web');
    ui.folder.textContent = 'Download';
    ui.paste.disabled = ui.chooseFolder.disabled = true;
    return;
  }
  tauri.app?.getVersion().then(version => label($('version'), 'version', version));
  await listen('download-item', ({ payload }) => {
    if (!state.downloading || ui.cancel.disabled) return;
    const item = state.info.entries[payload - 1];
    if (item?.title) literal(ui.detail, item.title);
    else label(ui.detail, 'running');
    showCount();
  });
  await listen('download-progress', ({ payload }) => {
    if (!state.downloading || ui.cancel.disabled) return;
    const percent = Math.max(0, Math.min(100, payload.percent || 0));
    // Un video può avere due flussi. Il file è completo solo dopo after_move.
    progress(Math.max(ui.fill.value, Math.min(99, (100 * state.files + percent) / state.total)));
    const details = [payload.speed, payload.eta].filter(v => v && v !== 'N/A' && v !== 'NA');
    if (details.length) literal(ui.detail, details.join(' · '));
    else label(ui.detail, 'processing');
  });
  await listen('download-file', ({ payload }) => {
    if (!state.downloading) return;
    state.files = payload;
    showCount();
    progress(100 * state.files / state.total);
  });
  await listen('setup-progress', ({ payload }) => {
    if (!state.ready) label(ui.dependencyMessage, 'tools', payload.component, payload.percent);
  });
  await setupDependencies();
}

init().catch(showError);
