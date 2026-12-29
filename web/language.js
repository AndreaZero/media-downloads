// The first column is Italian, the second is English. Use textContent even for
// strings that contain a title, an operating system message, or a tool error.
const messages = {
  about: ['Informazioni e guida', 'About and help'],
  heading: ['Nuovo download', 'New download'],
  input: ['Link al video, Reel o playlist', 'Video, Reel or playlist link'],
  placeholder: ['Incolla il link di un video, Reel o playlist', 'Paste a video, Reel or playlist link'],
  clear: ['Cancella link', 'Clear link'],
  paste: ['Incolla', 'Paste'],
  pasteTip: ['Incolla dagli appunti', 'Paste from clipboard'],
  emptyClipboard: ['Gli appunti sono vuoti.', 'Your clipboard is empty.'],
  clipboardFailed: ['Incolla il link con la tastiera.', 'Use your keyboard to paste the link.'],
  analyze: ['Analizza', 'Analyze'],
  retry: ['Riprova', 'Retry'],
  preview: ['Anteprima', 'Preview'],
  instructions: ['Analizza un link per vedere il video o scegliere i contenuti della playlist.', 'Analyze a link to preview a video or pick items from a playlist.'],
  all: ['Tutta la playlist', 'Entire playlist'],
  available: ['{0} di {1} disponibili', '{0} of {1} available'],
  unavailable: ['Non disponibile', 'Unavailable'],
  untitled: ['Senza titolo', 'Untitled'],
  options: ['Opzioni di download', 'Download options'],
  type: ['Tipo di download', 'Download type'],
  saveTo: ['Salva in', 'Save to'],
  change: ['Cambia', 'Change'],
  cancel: ['Annulla download', 'Cancel download'],
  openFolder: ['Apri cartella', 'Open folder'],
  progress: ['Avanzamento', 'Progress'],
  permission: ['Scarica solo contenuti per cui hai il permesso.', 'Only download content you have permission to save.'],
  close: ['Chiudi', 'Close'],
  version: ['Versione {0}', 'Version {0}'],
  guideTitle: ['Video e playlist', 'Videos and playlists'],
  guide: [
    'Incolla un link di YouTube o Instagram e premi Analizza. Scegli i singoli elementi o seleziona Tutta la playlist. I file vengono numerati nell’ordine originale e salvati in una sottocartella dedicata.',
    'Paste a YouTube or Instagram link and click Analyze. Pick individual items or select Entire playlist. The files are numbered in their original order and saved in a separate folder.'
  ],
  formatTitle: ['Qualità e formato', 'Quality and format'],
  format: [
    'Per le playlist le risoluzioni si basano su un video di esempio. Scegli Audio per salvare il formato originale o convertire in MP3, M4A o WAV.',
    'Playlist resolutions are based on a sample video. Choose Audio to keep the original format or convert to MP3, M4A or WAV.'
  ],
  by: ['Sviluppato da', 'Developed by'],
  githubProfile: ['Profilo GitHub ↗', 'GitHub profile ↗'],
  repository: ['Codice sorgente ↗', 'Source code ↗'],
  releases: ['Ultima versione ↗', 'Latest release ↗'],
  analyzeBusy: ['Analisi…', 'Analyzing…'],
  download: ['Scarica {0}', 'Download {0}'],
  choose: ['Seleziona i contenuti', 'Select items'],
  playlist: ['Scarica playlist ({0})', 'Download playlist ({0})'],
  some: ['Scarica selezione ({0})', 'Download selected ({0})'],
  setup: ['Preparazione', 'Setting up'],
  configure: ['Da configurare', 'Setup required'],
  analyzing: ['Analisi', 'Analyzing'],
  active: ['In corso', 'Downloading'],
  ready: ['Pronto', 'Ready'],
  preparing: ['Preparazione degli strumenti…', 'Setting up download tools…'],
  tools: ['Preparazione di {0} · {1}%', 'Setting up {0} · {1}%'],
  manualTools: ['Installa yt-dlp, FFmpeg e Deno, poi riprova.', 'Install yt-dlp, FFmpeg and Deno, then retry.'],
  quality: ['Qualità video', 'Video quality'],
  formatAudio: ['Formato audio', 'Audio format'],
  best: ['Migliore disponibile', 'Best available'],
  upto: ['Fino a {0}p', 'Up to {0}p'],
  original: ['Originale', 'Original'],
  busyTitle: ['Analisi in corso…', 'Analyzing link…'],
  busyNote: ['Recupero dei contenuti e delle qualità disponibili.', 'Checking the media and available formats.'],
  linkFailed: ['Link non disponibile', 'Link unavailable'],
  checkLink: ['Controlla il link e riprova.', 'Check the link and try again.'],
  count: ['{0} di {1} completati', '{0} of {1} complete'],
  playlistCount: ['Playlist · {0} di {1} completati', 'Playlist · {0} of {1} complete'],
  running: ['Download in corso', 'Downloading'],
  starting: ['Preparazione…', 'Preparing…'],
  complete: ['Download completato', 'Download complete'],
  singleReady: ['1 file pronto', '1 file ready'],
  manyReady: ['{0} file pronti', '{0} files ready'],
  cancelled: ['Download annullato', 'Download canceled'],
  partial: ['Download parziale', 'Partly downloaded'],
  failed: ['Download non riuscito', 'Download failed'],
  cancelling: ['Annullamento…', 'Canceling…'],
  processing: ['Elaborazione…', 'Processing…'],
  web: ['Anteprima web', 'Web preview'],
  invalidLink: ['Inserisci un link HTTP o HTTPS valido.', 'Enter a valid HTTP or HTTPS link.'],
  unsupported: ['Sono supportati link YouTube e Instagram.', 'Use a YouTube or Instagram link.'],
  alreadyActive: ['È già in corso un download.', 'A download is already running.'],
  invalidFolder: ['Scegli una cartella di destinazione valida.', 'Choose a valid destination folder.'],
  openFailed: ['Impossibile aprire il collegamento o la cartella.', 'Could not open the link or folder.'],
  emptyPlaylist: ['La playlist non contiene elementi accessibili.', 'This playlist has no available items.'],
  selectItems: ['Seleziona almeno un elemento della playlist.', 'Select at least one playlist item.'],
  invalidFormat: ['Scegli un formato o una qualità disponibile.', 'Choose an available format or quality.'],
  missingTools: ['Strumenti mancanti. Riapri l’app per riprovare.', 'Some tools are missing. Reopen the app to retry.'],
  startFailed: ['Impossibile avviare yt-dlp.', 'Could not start yt-dlp.'],
  incomplete: ['Download incompleto. Verifica che il contenuto sia disponibile.', 'Download incomplete. Check that the content is available.'],
  analysisFailed: ['Impossibile analizzare il link.', 'Could not analyze this link.'],
  integrity: ['Verifica di integrità non riuscita. Riprova.', 'Integrity check failed. Please retry.'],
  setupFailed: ['Configurazione non riuscita. Verifica la connessione e riprova.', 'Setup failed. Check your connection and retry.'],
  restricted: ['Il contenuto è privato o richiede l’accesso.', 'This content is private or requires sign-in.'],
  externalError: ['Errore dello strumento di download.', 'Download tool error.'],
};

let language = navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
try {
  const saved = localStorage.getItem('language');
  if (saved === 'en' || saved === 'it') language = saved;
} catch { /* The system language still works when storage is disabled. */ }

function t(key, ...values) {
  return messages[key][language === 'it' ? 0 : 1].replace(/\{(\d+)\}/g, (_, i) => values[i]);
}

// Only persistent UI labels use this map. Keep playlist data out of it.
const labels = new Map();
function label(element, key, ...values) {
  labels.set(element, [key, ...values]);
  element.textContent = t(key, ...values);
}
function literal(element, value) {
  labels.delete(element);
  element.textContent = value;
}

function applyLanguage() {
  document.documentElement.lang = language;
  document.querySelectorAll('[data-lang]').forEach(button => {
    button.setAttribute('aria-pressed', String(button.dataset.lang === language));
  });
  document.querySelectorAll('[data-text]').forEach(el => { el.textContent = t(el.dataset.text); });
  for (const [data, attr] of [['label', 'aria-label'], ['tip', 'title'], ['placeholder', 'placeholder']]) {
    document.querySelectorAll('[data-' + data + ']').forEach(el => el.setAttribute(attr, t(el.dataset[data])));
  }
  labels.forEach((params, el) => { el.textContent = t(...params); });
}
