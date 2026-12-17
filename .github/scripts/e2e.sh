#!/usr/bin/env bash
# Installs the APK on the running emulator and checks that the app opens and stays open.
set -euo pipefail

APP=com.vishwa.lendingbook
OUT=e2e-output
mkdir -p "$OUT"

save_logs() { adb logcat -d > "$OUT/logcat.txt" 2>/dev/null || true; }
trap save_logs EXIT

adb install -r Vishwa.apk
adb logcat -c
adb shell monkey -p "$APP" -c android.intent.category.LAUNCHER 1 > /dev/null
sleep 12
adb exec-out screencap -p > "$OUT/00-first-open.png"

if ! adb shell pidof "$APP" > /dev/null; then
  echo "The app closed after opening."
  adb logcat -d -b crash | tail -60
  exit 1
fi
echo "The app opened and is still running."
