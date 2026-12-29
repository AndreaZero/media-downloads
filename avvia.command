#!/bin/zsh

APP_DIR="${0:A:h}"
CARGO_BIN="${HOME}/.cargo/bin/cargo"

if [[ ! -x "$CARGO_BIN" ]]; then
  CARGO_BIN="$(command -v cargo)"
fi

if [[ -z "$CARGO_BIN" || ! -x "$CARGO_BIN" ]]; then
  echo "Cargo non trovato. Installa Rust e Tauri CLI seguendo il README."
  read -k 1 "?Premi un tasto per chiudere..."
  exit 1
fi

cd "$APP_DIR" || exit 1
exec "$CARGO_BIN" tauri dev
