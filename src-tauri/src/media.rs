use serde::Serialize;
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::env;
use std::ffi::OsString;
use std::fs::{self, File};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;
use tauri::{Emitter, Manager};
use tauri_plugin_opener::OpenerExt;
use url::Url;
use zip::ZipArchive;

static SETUP_LOCK: Mutex<()> = Mutex::new(());

const YT_DLP_URL: &str = "https://github.com/yt-dlp/yt-dlp/releases/download/2026.12.12/yt-dlp.exe";
const YT_DLP_SHA256: &str = "4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6";
const FFMPEG_URL: &str =
    "https://www.gyan.dev/ffmpeg/builds/packages/ffmpeg-9.1-essentials_build.zip";
const FFMPEG_SHA256: &str = "b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd";
const DENO_URL: &str =
    "https://github.com/denoland/deno/releases/download/v2.9.10/deno-x86_64-pc-windows-msvc.zip";
const DENO_SHA256: &str = "a450f28de01bcad49005eb4a1963883e871c19a0a1f642292882e5d079f3482d";

#[derive(Default)]
pub struct DownloadState {
    active: AtomicBool,
    cancel: AtomicBool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Environment {
    output_dir: String,
    yt_dlp_available: bool,
    ffmpeg_available: bool,
    deno_available: bool,
    auto_setup: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct SetupProgress {
    component: String,
    percent: u8,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MediaInfo {
    title: String,
    creator: String,
    duration: Option<u64>,
    thumbnail: Option<String>,
    resolutions: Vec<u64>,
    is_playlist: bool,
    entries: Vec<PlaylistEntry>,
    current_index: Option<usize>,
    source: String,
}

#[derive(Serialize)]
struct PlaylistEntry {
    index: usize,
    title: String,
    duration: Option<u64>,
    available: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct ProgressEvent {
    percent: Option<f64>,
    speed: String,
    eta: String,
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DownloadRequest {
    url: String,
    output_dir: String,
    mode: String,
    choice: String,
    playlist_items: Option<Vec<usize>>,
}

#[tauri::command]
pub fn environment() -> Environment {
    Environment {
        output_dir: default_output_dir().to_string_lossy().into_owned(),
        yt_dlp_available: find_tool("yt-dlp").is_some(),
        ffmpeg_available: find_tool("ffmpeg").is_some() && find_tool("ffprobe").is_some(),
        deno_available: find_tool("deno").is_some(),
        auto_setup: cfg!(windows),
    }
}

#[tauri::command]
pub async fn setup_dependencies(app: tauri::AppHandle) -> Result<Environment, String> {
    tauri::async_runtime::spawn_blocking(move || setup_dependencies_sync(&app))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn analyze(url: String) -> Result<MediaInfo, String> {
    tauri::async_runtime::spawn_blocking(move || analyze_sync(&url))
        .await
        .map_err(|error| error.to_string())?
}

#[tauri::command]
pub async fn download(app: tauri::AppHandle, request: DownloadRequest) -> Result<usize, String> {
    let state = app.state::<Arc<DownloadState>>().inner().clone();
    if state.active.swap(true, Ordering::SeqCst) {
        return Err("alreadyActive".into());
    }
    state.cancel.store(false, Ordering::SeqCst);
    let result = tauri::async_runtime::spawn_blocking(move || {
        let result = download_sync(&app, &request, &state);
        state.active.store(false, Ordering::SeqCst);
        result
    })
    .await;
    result.map_err(|error| error.to_string())?
}

#[tauri::command]
pub fn cancel_download(app: tauri::AppHandle) {
    app.state::<Arc<DownloadState>>()
        .cancel
        .store(true, Ordering::SeqCst);
}

#[tauri::command]
pub fn open_folder(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let folder = Path::new(&path);
    if !folder.is_absolute() || !folder.is_dir() {
        return Err("invalidFolder".into());
    }
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|_| "openFailed".into())
}

fn external_url(key: &str) -> Result<&'static str, String> {
    match key {
        "website" => Ok("https://andreavitolo.it/"),
        "author" => Ok("https://github.com/AndreaZero"),
        "repository" => Ok(env!("CARGO_PKG_REPOSITORY")),
        "releases" => Ok(concat!(env!("CARGO_PKG_REPOSITORY"), "/releases/latest")),
        _ => Err("invalidLink".into()),
    }
}

#[tauri::command]
pub fn open_link(app: tauri::AppHandle, key: String) -> Result<(), String> {
    app.opener()
        .open_url(external_url(&key)?, None::<&str>)
        .map_err(|_| "openFailed".into())
}

fn playlist_entries(info: &Value) -> Vec<PlaylistEntry> {
    info["entries"]
        .as_array()
        .into_iter()
        .flatten()
        .enumerate()
        .map(|(position, item)| {
            let index = position + 1;
            let title = text_field(item, "title").unwrap_or_else(|| format!("#{index}"));
            let available = !item.is_null()
                && !matches!(
                    item["availability"].as_str(),
                    Some("private" | "premium_only" | "subscriber_only" | "needs_auth")
                )
                && !matches!(title.as_str(), "[Deleted video]" | "[Private video]");
            PlaylistEntry {
                index,
                title,
                duration: item["duration"].as_f64().map(|n| n as u64),
                available,
            }
        })
        .collect()
}

fn linked_index(url: &Url, info: &Value) -> Option<usize> {
    let id = url
        .query_pairs()
        .find(|(k, _)| k == "v")
        .map(|(_, v)| v.into_owned())
        .or_else(|| {
            let mut parts = url.path_segments()?;
            if url.host_str() == Some("youtu.be")
                || matches!(parts.next(), Some("shorts" | "live" | "embed"))
            {
                parts.next().map(str::to_owned)
            } else {
                None
            }
        })?;
    info["entries"]
        .as_array()?
        .iter()
        .position(|item| item["id"].as_str() == Some(&id))
        .map(|n| n + 1)
}

fn analyze_sync(raw_url: &str) -> Result<MediaInfo, String> {
    let (url, source) = validate_url(raw_url)?;
    let tool = find_tool("yt-dlp").ok_or("missingTools")?;
    let mut command = Command::new(&tool);
    command.args([
        "--ignore-config",
        "--no-warnings",
        "--yes-playlist",
        "--flat-playlist",
        "--dump-single-json",
    ]);
    command.arg(url.as_str());
    let info = run_json(command)?;
    let is_playlist = matches!(
        info.get("_type").and_then(Value::as_str),
        Some("playlist" | "multi_video")
    );
    let entries = playlist_entries(&info);
    let current_index = linked_index(&url, &info);
    // I formati di un elemento sono solo indicativi. Un errore su quel video
    // non deve impedire di selezionare il resto della playlist.
    let sample_info = if is_playlist {
        let sample = entries
            .iter()
            .find(|e| e.available && Some(e.index) == current_index)
            .or_else(|| entries.iter().find(|e| e.available))
            .ok_or("emptyPlaylist")?;
        let mut first = Command::new(&tool);
        first.args([
            "--ignore-config",
            "--no-warnings",
            "--yes-playlist",
            "--playlist-items",
            &sample.index.to_string(),
            "--dump-single-json",
        ]);
        first.arg(url.as_str());
        run_json(first).ok().and_then(|value| {
            value["entries"]
                .as_array()?
                .iter()
                .find(|entry| !entry.is_null())
                .cloned()
        })
    } else {
        None
    };
    let representative = sample_info.as_ref().unwrap_or(&info);

    let formats = representative.get("formats").and_then(Value::as_array);
    let resolutions = [2160, 1440, 1080, 720, 480]
        .into_iter()
        .filter(|height| {
            formats.is_some_and(|formats| {
                formats.iter().any(|format| {
                    format.get("height").and_then(Value::as_u64) == Some(*height)
                        && format.get("vcodec").and_then(Value::as_str) != Some("none")
                })
            })
        })
        .collect();
    Ok(MediaInfo {
        title: text_field(&info, "title").unwrap_or_default(),
        creator: text_field(&info, "uploader")
            .or_else(|| text_field(&info, "channel"))
            .unwrap_or_else(|| source.clone()),
        duration: info["duration"].as_f64().map(|n| n as u64),
        thumbnail: representative
            .get("thumbnail")
            .and_then(Value::as_str)
            .filter(|value| value.starts_with("https://"))
            .map(str::to_owned),
        resolutions,
        is_playlist,
        entries,
        current_index,
        source,
    })
}

// Compatta anche le playlist lunghe senza perdere gli indici originali.
fn playlist_spec(items: &[usize]) -> Result<String, String> {
    if items.is_empty() || items[0] == 0 || items.windows(2).any(|p| p[1] <= p[0]) {
        return Err("selectItems".into());
    }
    let mut ranges = Vec::new();
    let mut start = items[0];
    for (i, &end) in items.iter().enumerate() {
        if i + 1 < items.len() && items[i + 1] - end == 1 {
            continue;
        }
        ranges.push(if start == end {
            start.to_string()
        } else {
            format!("{start}:{end}")
        });
        if let Some(&next) = items.get(i + 1) {
            start = next;
        }
    }
    Ok(ranges.join(","))
}

fn download_sync(
    app: &tauri::AppHandle,
    request: &DownloadRequest,
    state: &DownloadState,
) -> Result<usize, String> {
    let (url, _) = validate_url(&request.url)?;
    let tool = find_tool("yt-dlp").ok_or("missingTools")?;
    if find_tool("ffmpeg").is_none() || find_tool("ffprobe").is_none() {
        return Err("missingTools".into());
    }
    let folder = PathBuf::from(request.output_dir.trim());
    if !folder.is_absolute() || request.output_dir.trim().is_empty() {
        return Err("invalidFolder".into());
    }
    fs::create_dir_all(&folder).map_err(|error| format!("invalidFolder|{error}"))?;
    let mut command = Command::new(tool);
    command.args([
        "--ignore-config", "--no-warnings", "--color", "no_color", "--newline", "--progress",
        "--progress-template", "download:__MD_PROGRESS__|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
        "--no-simulate", "--print", "before_dl:__MD_ITEM__%(playlist_index)s",
        "--print", "after_move:__MD_FILE__%(playlist_index)s",
        "--continue", "--no-overwrites", "--windows-filenames", "--retries", "10", "--fragment-retries", "10",
    ]);
    command.arg("--paths").arg(folder);
    if let Some(items) = &request.playlist_items {
        command.args(["--yes-playlist", "--playlist-items", &playlist_spec(items)?,
            "--output", "%(playlist_title,playlist|Playlist).80s/%(playlist_index)03d - %(title).120s [%(id)s].%(ext)s"]);
    } else {
        command.args([
            "--no-playlist",
            "--playlist-items",
            "1",
            "--output",
            "%(title)s [%(id)s].%(ext)s",
        ]);
    }
    match request.mode.as_str() {
        "video" => {
            let format = if request.choice == "Best" {
                "bestvideo*+bestaudio/best".to_owned()
            } else {
                let height = request
                    .choice
                    .trim_end_matches('p')
                    .parse::<u16>()
                    .map_err(|_| "invalidFormat")?;
                if ![2160, 1440, 1080, 720, 480].contains(&height) {
                    return Err("invalidFormat".into());
                }
                format!("bestvideo*[height<={height}]+bestaudio/best[height<={height}]/best")
            };
            command
                .arg("--format")
                .arg(format)
                .args(["--merge-output-format", "mp4"]);
        }
        "audio" => {
            command.args(["--format", "bestaudio/best"]);
            match request.choice.as_str() {
                "Original" => {
                    command.arg("--extract-audio");
                }
                "MP3 320" | "MP3 192" => {
                    command.args([
                        "--extract-audio",
                        "--audio-format",
                        "mp3",
                        "--audio-quality",
                    ]);
                    command.arg(format!(
                        "{}K",
                        request.choice.split(' ').next_back().unwrap_or("192")
                    ));
                }
                "M4A" | "WAV" => {
                    command.args(["--extract-audio", "--audio-format"]);
                    command.arg(request.choice.to_lowercase());
                }
                _ => return Err("invalidFormat".into()),
            }
        }
        _ => return Err("invalidFormat".into()),
    }
    command
        .arg(url.as_str())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    apply_tool_path(&mut command);
    let mut child = command
        .spawn()
        .map_err(|error| format!("startFailed|{error}"))?;
    let (sender, receiver) = mpsc::channel::<String>();
    if let Some(stdout) = child.stdout.take() {
        forward_lines(stdout, sender.clone());
    }
    if let Some(stderr) = child.stderr.take() {
        forward_lines(stderr, sender.clone());
    }
    drop(sender);
    let mut files = 0;
    let mut last_error = None;
    // Attendi entrambi i lettori anche dopo l'uscita del processo. L'ultimo
    // evento after_move potrebbe essere ancora nella coda.
    loop {
        if state.cancel.load(Ordering::SeqCst) {
            let _ = child.kill();
            let _ = child.wait();
            return Err("cancelled".into());
        }
        let line = match receiver.recv_timeout(Duration::from_millis(100)) {
            Ok(line) => line,
            Err(mpsc::RecvTimeoutError::Timeout) => continue,
            Err(mpsc::RecvTimeoutError::Disconnected) => break,
        };
        if let Some(progress) = parse_progress(&line) {
            let _ = app.emit("download-progress", progress);
        } else if let Some(index) = line.strip_prefix("__MD_ITEM__") {
            let _ = app.emit("download-item", index.parse::<usize>().ok());
        } else if line.starts_with("__MD_FILE__") {
            files += 1;
            let _ = app.emit("download-file", files);
        } else if let Some(error) = line.strip_prefix("ERROR: ") {
            last_error = Some(error.to_owned());
        }
    }
    let status = child.wait().map_err(|error| error.to_string())?;
    let expected = request.playlist_items.as_ref().map_or(1, Vec::len);
    if !status.success() || files != expected {
        return Err(format!("incomplete|{}", last_error.unwrap_or_default()));
    }
    Ok(files)
}

fn parse_progress(line: &str) -> Option<ProgressEvent> {
    let data = line.strip_prefix("__MD_PROGRESS__|")?;
    let mut parts = data.splitn(3, '|');
    let percent = parts
        .next()?
        .trim()
        .trim_end_matches('%')
        .trim()
        .parse::<f64>()
        .ok();
    Some(ProgressEvent {
        percent,
        speed: parts.next().unwrap_or("").trim().to_owned(),
        eta: parts.next().unwrap_or("").trim().to_owned(),
    })
}

fn forward_lines<R: Read + Send + 'static>(stream: R, sender: mpsc::Sender<String>) {
    std::thread::spawn(move || {
        for line in BufReader::new(stream).lines().map_while(Result::ok) {
            if sender.send(line).is_err() {
                break;
            }
        }
    });
}

fn run_json(mut command: Command) -> Result<Value, String> {
    apply_tool_path(&mut command);
    let output = command
        .output()
        .map_err(|error| format!("startFailed|{error}"))?;
    if !output.status.success() {
        let error = String::from_utf8_lossy(&output.stderr);
        return Err(error
            .lines()
            .rev()
            .find(|line| line.contains("ERROR:"))
            .unwrap_or("analysisFailed")
            .trim_start_matches("ERROR: ")
            .to_owned());
    }
    serde_json::from_slice(&output.stdout).map_err(|_| "analysisFailed".into())
}

fn text_field(info: &Value, field: &str) -> Option<String> {
    info.get(field)
        .and_then(Value::as_str)
        .filter(|value| !value.is_empty())
        .map(str::to_owned)
}

fn validate_url(raw: &str) -> Result<(Url, String), String> {
    let url = Url::parse(raw.trim()).map_err(|_| "invalidLink")?;
    if !matches!(url.scheme(), "https" | "http")
        || url.port().is_some()
        || !url.username().is_empty()
        || url.password().is_some()
    {
        return Err("invalidLink".into());
    }
    let host = url.host_str().unwrap_or("").to_ascii_lowercase();
    let source = if host == "youtube.com" || host.ends_with(".youtube.com") || host == "youtu.be" {
        "YouTube"
    } else if host == "instagram.com" || host.ends_with(".instagram.com") || host == "instagr.am" {
        "Instagram"
    } else {
        return Err("unsupported".into());
    };
    Ok((url, source.into()))
}

fn default_output_dir() -> PathBuf {
    let home = env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
        .map(PathBuf::from)
        .unwrap_or_else(|| PathBuf::from("."));
    home.join("Downloads").join("Media Downloader")
}

fn managed_tool_dir() -> Option<PathBuf> {
    env::var_os("LOCALAPPDATA").map(|root| {
        PathBuf::from(root)
            .join("Media Downloader")
            .join("tools")
            .join("2026.12")
    })
}

fn setup_dependencies_sync(app: &tauri::AppHandle) -> Result<Environment, String> {
    if !cfg!(windows) {
        return Ok(environment());
    }
    let _guard = SETUP_LOCK.lock().map_err(|error| error.to_string())?;
    let tools = managed_tool_dir().ok_or("setupFailed")?;
    fs::create_dir_all(&tools).map_err(|error| format!("setupFailed|{error}"))?;

    if find_tool("yt-dlp").is_none() {
        download_verified(
            app,
            "yt-dlp",
            YT_DLP_URL,
            YT_DLP_SHA256,
            30_000_000,
            &tools.join("yt-dlp.exe"),
        )?;
    }
    if find_tool("ffmpeg").is_none() || find_tool("ffprobe").is_none() {
        let archive = tools.join("ffmpeg-archive.zip");
        download_verified(
            app,
            "FFmpeg",
            FFMPEG_URL,
            FFMPEG_SHA256,
            150_000_000,
            &archive,
        )?;
        if find_tool("ffmpeg").is_none() {
            extract_executable(&archive, "/bin/ffmpeg.exe", &tools.join("ffmpeg.exe"))?;
        }
        if find_tool("ffprobe").is_none() {
            extract_executable(&archive, "/bin/ffprobe.exe", &tools.join("ffprobe.exe"))?;
        }
        let _ = fs::remove_file(&archive);
    }
    if find_tool("deno").is_none() {
        let archive = tools.join("deno-archive.zip");
        download_verified(app, "Deno", DENO_URL, DENO_SHA256, 60_000_000, &archive)?;
        extract_executable(&archive, "deno.exe", &tools.join("deno.exe"))?;
        let _ = fs::remove_file(&archive);
    }

    let result = environment();
    if result.yt_dlp_available && result.ffmpeg_available && result.deno_available {
        Ok(result)
    } else {
        Err("setupFailed".into())
    }
}

fn download_verified(
    app: &tauri::AppHandle,
    component: &str,
    url: &str,
    expected_sha256: &str,
    max_bytes: u64,
    destination: &Path,
) -> Result<(), String> {
    let temporary = destination.with_extension("download");
    let result = (|| -> Result<(), String> {
        emit_setup(app, component, 0);
        let client = reqwest::blocking::Client::builder()
            .user_agent(concat!("MediaDownloader/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(25))
            .timeout(Duration::from_secs(900))
            .build()
            .map_err(|error| format!("setupFailed|{component} · {error}"))?;
        let mut response = client
            .get(url)
            .send()
            .and_then(reqwest::blocking::Response::error_for_status)
            .map_err(|error| format!("setupFailed|{component} · {error}"))?;
        let total = response
            .content_length()
            .filter(|size| *size > 0 && *size <= max_bytes);
        let mut output = File::create(&temporary)
            .map_err(|error| format!("setupFailed|{component} · {error}"))?;
        let mut hasher = Sha256::new();
        let mut buffer = [0_u8; 64 * 1024];
        let mut received = 0_u64;
        let mut last_percent = 0_u8;
        loop {
            let count = response
                .read(&mut buffer)
                .map_err(|error| format!("setupFailed|{component} · {error}"))?;
            if count == 0 {
                break;
            }
            received += count as u64;
            if received > max_bytes {
                return Err(format!("integrity|{component}"));
            }
            output
                .write_all(&buffer[..count])
                .map_err(|error| format!("setupFailed|{component} · {error}"))?;
            hasher.update(&buffer[..count]);
            if let Some(total) = total {
                let percent = ((received * 100 / total).min(99)) as u8;
                if percent >= last_percent.saturating_add(5) {
                    emit_setup(app, component, percent);
                    last_percent = percent;
                }
            }
        }
        output
            .sync_all()
            .map_err(|error| format!("setupFailed|{component} · {error}"))?;
        drop(output);
        if format!("{:x}", hasher.finalize()) != expected_sha256 {
            return Err(format!("integrity|{component}"));
        }
        if destination.exists() {
            fs::remove_file(destination).map_err(|error| error.to_string())?;
        }
        fs::rename(&temporary, destination)
            .map_err(|error| format!("setupFailed|{component} · {error}"))?;
        emit_setup(app, component, 100);
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

fn extract_executable(archive: &Path, suffix: &str, destination: &Path) -> Result<(), String> {
    let input = File::open(archive).map_err(|error| error.to_string())?;
    let mut zip = ZipArchive::new(input).map_err(|error| error.to_string())?;
    let index = (0..zip.len())
        .find(|&index| {
            zip.by_index(index).is_ok_and(|entry| {
                entry.is_file()
                    && entry.name().is_ok_and(|name| {
                        if suffix.contains('/') {
                            name.replace('\\', "/").ends_with(suffix)
                        } else {
                            name == suffix
                        }
                    })
            })
        })
        .ok_or_else(|| format!("integrity|{suffix}"))?;
    let mut entry = zip.by_index(index).map_err(|error| error.to_string())?;
    if entry.size() > 300_000_000 {
        return Err(format!("integrity|{suffix}"));
    }
    let temporary = destination.with_extension("extracting");
    let result = (|| -> Result<(), String> {
        let mut output = File::create(&temporary).map_err(|error| error.to_string())?;
        std::io::copy(&mut entry, &mut output).map_err(|error| error.to_string())?;
        output.sync_all().map_err(|error| error.to_string())?;
        drop(output);
        fs::rename(&temporary, destination).map_err(|error| error.to_string())?;
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

fn emit_setup(app: &tauri::AppHandle, component: &str, percent: u8) {
    let _ = app.emit(
        "setup-progress",
        SetupProgress {
            component: component.to_owned(),
            percent,
        },
    );
}

fn extra_paths() -> Vec<PathBuf> {
    let mut paths = vec![
        PathBuf::from("/opt/homebrew/bin"),
        PathBuf::from("/usr/local/bin"),
    ];
    if cfg!(windows) {
        if let Some(local) = env::var_os("LOCALAPPDATA") {
            paths.push(PathBuf::from(local).join("Microsoft/WinGet/Links"));
        }
        paths.push(PathBuf::from(r"C:\ffmpeg\bin"));
    }
    if let Some(home) = env::var_os("HOME") {
        paths.push(PathBuf::from(home).join(".local/bin"));
    }
    paths.push(PathBuf::from(
        "/Library/Frameworks/Python.framework/Versions/Current/bin",
    ));
    paths
}

fn tool_paths() -> Vec<PathBuf> {
    let mut paths: Vec<PathBuf> = Vec::new();
    if let Some(managed) = managed_tool_dir() {
        paths.push(managed);
    }
    paths.extend(
        env::var_os("PATH")
            .map(|path| env::split_paths(&path).collect::<Vec<_>>())
            .unwrap_or_default(),
    );
    paths.extend(extra_paths());
    paths
}

fn find_tool(name: &str) -> Option<PathBuf> {
    let extension = if cfg!(windows) { ".exe" } else { "" };
    tool_paths()
        .into_iter()
        .filter(|folder| folder.is_absolute())
        .map(|folder| folder.join(format!("{name}{extension}")))
        .find(|candidate| candidate.is_file())
}

fn apply_tool_path(command: &mut Command) {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    command.args([
        "--encoding",
        "utf-8",
        "--no-plugin-dirs",
        "--socket-timeout",
        "20",
    ]);
    let paths: Vec<PathBuf> = tool_paths()
        .into_iter()
        .filter(|path| path.is_absolute() && path.is_dir())
        .collect();
    if let Ok(path) = env::join_paths(paths) {
        command.env("PATH", OsString::from(path));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn keeps_original_playlist_positions() {
        let info = serde_json::json!({"entries": [
            null, {"title": "[Deleted video]"}, {"availability": "private"},
            {"title": "Una prova", "duration": 8.5, "id": "abc"}
        ]});
        let entries = playlist_entries(&info);
        assert!(entries[..3].iter().all(|e| !e.available));
        assert_eq!(entries[3].index, 4);
        assert!(entries[3].available);
        assert_eq!(entries[3].duration, Some(8));
        for url in [
            "https://youtu.be/abc?list=test",
            "https://youtube.com/watch?v=abc&list=test",
        ] {
            assert_eq!(linked_index(&Url::parse(url).unwrap(), &info), Some(4));
        }
        assert_eq!(
            linked_index(
                &Url::parse("https://youtube.com/playlist?list=test").unwrap(),
                &info
            ),
            None
        );
    }

    #[test]
    fn playlist_selection_is_explicit() {
        assert_eq!(playlist_spec(&[3]).unwrap(), "3");
        assert_eq!(playlist_spec(&[1, 2, 3, 5, 7, 8]).unwrap(), "1:3,5,7:8");
        for items in [&[][..], &[0], &[2, 1], &[1, 1]] {
            assert!(playlist_spec(items).is_err());
        }
    }

    #[test]
    fn limits_external_links_to_known_destinations() {
        assert_eq!(external_url("website").unwrap(), "https://andreavitolo.it/");
        assert!(external_url("repository")
            .unwrap()
            .ends_with("/media-downloads"));
        assert!(external_url("https://example.com").is_err());
        assert!(external_url("file:///C:/test").is_err());
    }

    #[test]
    fn accepts_supported_hosts_only() {
        assert!(validate_url("https://youtube.com:8080/watch").is_err());
        assert!(validate_url("https://foo@instagram.com/reel/abc/").is_err());
        assert!(validate_url("https://www.instagram.com/reel/abc/").is_ok());
        assert!(validate_url("https://youtu.be/abc").is_ok());
        assert!(validate_url("https://youtube.com.evil.test/watch?v=1").is_err());
        assert!(validate_url("file:///tmp/video").is_err());
    }

    #[test]
    fn parses_download_progress() {
        let progress = parse_progress("__MD_PROGRESS__| 42.5%|1.2MiB/s|00:10").unwrap();
        assert_eq!(progress.percent, Some(42.5));
        assert_eq!(progress.speed, "1.2MiB/s");
    }
}
