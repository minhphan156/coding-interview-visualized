#!/bin/bash
set -euo pipefail
LABEL="com.minhphan.civ-local-server"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
if [[ -f "$PLIST" ]]; then rm "$PLIST"; fi
printf 'Removed %s. Logs remain at ~/Library/Logs/civ-local-server/.\n' "$LABEL"
