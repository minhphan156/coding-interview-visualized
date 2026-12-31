#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.minhphan.civ-local-server"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG_DIR="$HOME/Library/Logs/civ-local-server"
mkdir -p "$HOME/Library/LaunchAgents" "$LOG_DIR"
if launchctl list "$LABEL" >/dev/null 2>&1; then
  echo "$LABEL is already loaded; run scripts/uninstall-local-server-launchd.sh first." >&2
  exit 1
fi
if [[ -e "$PLIST" ]]; then
  echo "$PLIST already exists; inspect it and remove it manually before installing." >&2
  exit 1
fi
cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/zsh</string><string>-lc</string><string>npm run server:start</string></array>
  <key>WorkingDirectory</key><string>$ROOT</string>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOG_DIR/server.log</string>
  <key>StandardErrorPath</key><string>$LOG_DIR/server-error.log</string>
</dict></plist>
PLIST
launchctl bootstrap "gui/$(id -u)" "$PLIST"
printf 'Installed %s. Remove it with scripts/uninstall-local-server-launchd.sh.\n' "$LABEL"
