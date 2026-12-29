<p align="center">
  <img src="src-tauri/icons/128x128.png" width="92" height="92" alt="">
</p>
<h1 align="center">Media Downloader</h1>
<p align="center"><strong>Save one video, just the audio, or the parts of a playlist you want.</strong></p>
<p align="center">
  <a href="https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-Setup-x64.exe"><strong>Install on Windows x64</strong></a>
  · <a href="https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-Windows-x64.zip">Portable ZIP</a>
  · <a href="https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-macOS-arm64.dmg">Mac Apple Silicon</a>
  · <a href="https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-macOS-x64.dmg">Mac Intel</a>
</p>
<p align="center">
  <a href="#english">English</a> · <a href="#italiano">Italiano</a> ·
  <a href="https://github.com/AndreaZero/media-downloads/releases/latest">Release &amp; SHA-256</a> ·
  <a href="https://github.com/AndreaZero/media-downloads/issues">Issues</a>
</p>

## English

Media Downloader is a desktop app by [Andrea Vitolo](https://andreavitolo.it/) for public YouTube videos and playlists, Instagram Reels and supported video posts. It uses [yt-dlp](https://github.com/yt-dlp/yt-dlp) to read links and [FFmpeg](https://ffmpeg.org/) to merge and convert files locally.

<p align="center"><img src="media/Home-en.png" width="820" alt="Media Downloader in English with a link field, video and audio options, quality and destination folder."></p>

### Install

- **Windows x64** · Choose the [installer](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-Setup-x64.exe) or extract the [portable ZIP](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-Windows-x64.zip) and open `Media Downloader.exe`. The app uses WebView2. On first launch it checks for yt-dlp, FFmpeg, ffprobe and Deno. If any are missing it needs internet access to download and verify the corresponding packages.
- **macOS** · Install the tools with `brew install yt-dlp ffmpeg deno`. Open the DMG for [Apple Silicon](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-macOS-arm64.dmg) or [Intel](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-macOS-x64.dmg) and drag Media Downloader into Applications.
- The Windows packages are unsigned. The Mac app is signed ad hoc and is not notarized. The operating system may show a warning. Verify the file against the SHA-256 checksums in the [release](https://github.com/AndreaZero/media-downloads/releases/latest) before running it.

### Save a video or playlist

1. Paste a link and click **Analyze**. The first launch follows your system language. **IT / EN** changes it immediately and remembers your choice.
2. A direct playlist link selects all available items. A video link that also identifies a playlist selects the matching video when found. Review the checkboxes or click **Entire playlist**.
3. Choose **Video** and a quality, or **Audio** to keep the original format or convert to MP3 (320 or 192 kbps), M4A or WAV. Choose a folder and click **Download**.
4. **Open folder** shows your destination. Playlist files are numbered in the original order in their own subfolder. Canceling may leave partial files that a later download can resume.

The quality list is based on a sample video. Other items may have different formats. Download only material you have permission to save and respect the platform's terms. Availability depends on the platform and extractor. The app does not import browser cookies or ask for login credentials. It contacts the source services to fetch metadata, thumbnails and files.

## Italiano

Media Downloader è un’app desktop di [Andrea Vitolo](https://andreavitolo.it/) per video e playlist pubblici di YouTube, Reel e post video di Instagram supportati. Usa [yt-dlp](https://github.com/yt-dlp/yt-dlp) per analizzare i link e [FFmpeg](https://ffmpeg.org/) per unire e convertire i file sul computer.

<p align="center"><img src="media/Home-it.png" width="820" alt="Media Downloader in italiano con campo per il link, scelta tra video e audio, qualità e cartella."></p>

### Installazione

- **Windows x64** · Scarica [l’installer](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-Setup-x64.exe) oppure estrai lo [ZIP portatile](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-Windows-x64.zip) e apri `Media Downloader.exe`. L’app usa WebView2. Al primo avvio cerca yt-dlp, FFmpeg, ffprobe e Deno. Se manca uno strumento, serve una connessione per scaricare e verificare il pacchetto corrispondente.
- **macOS** · Installa gli strumenti con `brew install yt-dlp ffmpeg deno`. Apri il DMG per [Apple Silicon](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-macOS-arm64.dmg) o [Intel](https://github.com/AndreaZero/media-downloads/releases/latest/download/Media-Downloader-macOS-x64.dmg) e trascina Media Downloader in Applicazioni.
- I pacchetti Windows non hanno una firma digitale. L’app Mac ha una firma ad hoc e manca la notarizzazione Apple. Il sistema può mostrare un avviso. Prima dell’avvio confronta il codice SHA-256 del file con quello nella [release](https://github.com/AndreaZero/media-downloads/releases/latest).

### Scaricare un video o una playlist

1. Incolla il link e premi **Analizza**. L’app si apre nella lingua del sistema e ricorda la scelta fatta con **IT / EN**.
2. Con il link diretto a una playlist trovi già selezionati tutti gli elementi disponibili. Se il link identifica anche un video della lista, l’app preseleziona quel video quando lo trova. Controlla le caselle o scegli **Tutta la playlist**.
3. Scegli **Video** e la qualità oppure **Audio** per mantenere il formato originale o convertire in MP3 (320 o 192 kbps), M4A o WAV. Scegli la cartella e premi **Scarica**.
4. Con **Apri cartella** trovi i file. Le playlist hanno una sottocartella dedicata e conservano la numerazione originale. Se annulli, possono restare file parziali che un download successivo può riprendere.

Le risoluzioni della playlist si basano su un video di esempio. Gli altri elementi possono avere formati diversi. Scarica solo contenuti per cui hai il permesso e rispetta i termini delle piattaforme. La disponibilità dipende dal servizio e dall’estrattore. L’app non importa cookie del browser e non chiede credenziali. Contatta i servizi di origine per ottenere dati, anteprime e file.

## Development / Sviluppo

Use Rust stable, [Tauri 2 prerequisites](https://v2.tauri.app/start/prerequisites/) and the Tauri CLI. Per compilare servono Rust stabile, i prerequisiti di Tauri 2 e la relativa CLI.

```sh
cargo install tauri-cli --version "^2" --locked
cargo test --release --locked --manifest-path src-tauri/Cargo.toml
cargo tauri dev
cargo tauri build -- --locked
```

Optional browser smoke tests use a simulated Tauri bridge and sample playlist. I test facoltativi del frontend usano dati di esempio e simulano i comandi desktop.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/web.cjs
```

Windows downloads missing tools into `%LOCALAPPDATA%\Media Downloader\tools\2026.12`. Le versioni e gli hash SHA-256 degli strumenti automatici per Windows sono in [media.rs](src-tauri/src/media.rs). [yt-dlp 2026.12.12](https://github.com/yt-dlp/yt-dlp/releases/tag/2026.12.12) · [FFmpeg 9.1 essentials](https://www.gyan.dev/ffmpeg/builds/) · [Deno 2.9.10](https://github.com/denoland/deno/releases/tag/v2.9.10).

[Andrea Vitolo](https://andreavitolo.it/) · [GitHub](https://github.com/AndreaZero) · [Report an issue / Segnala un problema](https://github.com/AndreaZero/media-downloads/issues)
