#!/usr/bin/env bash
# Installs the APK on the running emulator and uses the app like its owner does.
# It runs every flow in .maestro, also when an earlier one failed, and fails at
# the end when any of them failed, or when the app crashed or stopped responding.
# Screenshots, the Maestro output and the phone's log are left in e2e-output.
set -uo pipefail

APP=com.vishwa.lendingbook
APK=Vishwa.apk
OUT=e2e-output
TIME_ZONE=Asia/Kolkata
LAUNCHER=com.google.android.apps.nexuslauncher
PIN=1234

MAESTRO_VERSION=2.14.0
MAESTRO_SHA256=8ec4d45b57d8fe1cabac5063fba93fe8badd1b0768a01918be2c192b28b96500

export MAESTRO_CLI_NO_ANALYTICS=1
export MAESTRO_CLI_ANALYSIS_NOTIFICATION_DISABLED=true
export MAESTRO_DISABLE_UPDATE_CHECK=1

problems=()
log_reader=

problem() {
  problems+=("$1")
  echo "::error::$1"
}

# For a problem that leaves nothing to test.
stop() {
  problem "$1"
  exit 1
}

screenshot() { adb exec-out screencap -p > "$OUT/$1.png" || true; }

# Runs at every exit, so that a failed run can always be looked into.
finish() {
  local code=$?
  trap - EXIT
  [ "$code" -eq 0 ] || [ "${#problems[@]}" -gt 0 ] || problem "The test script stopped with code $code."

  screenshot 99-last-screen
  if [ -n "$log_reader" ]; then
    # Proves that the log was read to the end.
    adb shell log -t vishwa-e2e end-of-test
    local complete=
    for _ in $(seq 20); do
      grep -aq 'vishwa-e2e.*end-of-test' "$OUT/logcat.txt" && complete=yes && break
      sleep 1
    done
    kill "$log_reader"
    [ -n "$complete" ] ||
      problem "The phone's log was cut off, so a crash could have been missed."
    look_for_crashes
  fi

  echo
  if [ "${#problems[@]}" -gt 0 ]; then
    echo "The emulator test failed:"
    printf -- '- %s\n' "${problems[@]}"
    exit 1
  fi
  echo "The emulator test passed."
}

# Android's popups are turned off below, so the log is where a crash or a "not
# responding" of the app is seen.
look_for_crashes() {
  local found
  found=$(grep -aE "ANR in $APP|Process: $APP,|>>> $APP <<<|am_(crash|anr) *: .*$APP" "$OUT/logcat.txt")
  [ -n "$found" ] || return 0
  problem "The app crashed or stopped responding."
  grep -aE -A 40 "ANR in $APP|Process: $APP,|>>> $APP <<<" "$OUT/logcat.txt" | head -n 150
}

# Copies the log all the time, because Maestro empties it before each flow. When
# the copying breaks off it starts again with everything the phone still has.
copy_log() {
  while true; do
    adb logcat -b main,system,crash,events -v threadtime
    sleep 1
  done
}

install_maestro() {
  local folder zip
  folder=$(mktemp -d)
  zip="$folder/maestro.zip"
  curl --fail --silent --show-error --location --retry 3 --output "$zip" \
    "https://github.com/mobile-dev-inc/Maestro/releases/download/cli-$MAESTRO_VERSION/maestro.zip" &&
    echo "$MAESTRO_SHA256  $zip" | sha256sum --check &&
    unzip -q "$zip" -d "$folder" &&
    rm "$zip" &&
    export PATH="$folder/maestro/bin:$PATH" &&
    maestro --version
}

prepare_emulator() {
  # A slow emulator shows "Pixel Launcher isn't responding" over the app. With
  # this setting Android closes such a program and shows no popup.
  adb shell settings put global hide_error_dialogs 1
  # The setting does not close a popup that is already open, and the launcher can
  # freeze while the emulator starts. The flows never use the home screen, so the
  # launcher is turned off. Its process ends, and its popup goes with it.
  if adb shell pm disable-user --user 0 "$LAUNCHER" | grep -q disabled; then
    echo "The home screen app $LAUNCHER is turned off for the test."
  else
    echo "::warning::The home screen app could not be turned off; it is only stopped."
    adb shell am force-stop "$LAUNCHER"
  fi
  sleep 3
  # The keyboard can offer a lesson about writing with a pen.
  adb shell settings put secure stylus_handwriting_enabled 0
  # The PIN that is set later would lock a sleeping phone.
  adb shell svc power stayon true

  # At 2:30 in the morning in India it is still yesterday in UTC, so a date that
  # is not taken from the phone's own clock shows up as a wrong day.
  adb shell settings put global auto_time 0
  adb shell settings put global auto_time_zone 0
  adb shell cmd alarm set-timezone "$TIME_ZONE"
  local india=$((5 * 3600 + 1800)) midnight
  midnight=$((($(date +%s) + india) / 86400 * 86400 - india))
  adb shell cmd alarm set-time "$((midnight + 2 * 3600 + 1800))000"
  echo "The time on the phone: $(adb shell date)"
  [ "$(adb shell date +%H | tr -d '\r')" = 02 ] ||
    echo "::warning::The clock of the emulator could not be set, so the early morning was not tested."
  [ "$(adb shell getprop persist.sys.timezone | tr -d '\r')" = "$TIME_ZONE" ] ||
    problem "The emulator is not in the time zone $TIME_ZONE."
}

# The screen in front, for example "com.example/.Main". The focused window is not
# used: it can still name the home screen app after that app was turned off.
front_window() {
  adb shell dumpsys activity activities | tr -d '\r' | grep -m 1 'topResumedActivity=' |
    sed -E 's/.*topResumedActivity=ActivityRecord\{[^ ]+ [^ ]+ ([^ }]+).*/\1/'
}

# A popup from before the setting above stays until its program is closed. One
# that is about our own app is left alone, and the log has the reason for it.
# All windows are searched, because a popup about a program that has no focused
# window does not get the focus itself.
close_other_popups() {
  local name
  for name in $(adb shell dumpsys window windows | tr -d '\r' |
    sed -nE 's/.*Window\{[^ ]+ [^ ]+ Application (Not Responding|Error): ([A-Za-z0-9._]+)\}.*/\2/p' |
    sort -u); do
    [ "$name" = "$APP" ] && continue
    echo "Closing $name, which shows an error popup."
    adb shell am force-stop "$name"
    sleep 2
  done
}

app_is_in_front() { [[ "$(front_window)" == "$APP/"* ]]; }

check_first_open() {
  adb shell monkey -p "$APP" -c android.intent.category.LAUNCHER 1 > /dev/null
  for _ in $(seq 30); do
    close_other_popups
    app_is_in_front && break
    sleep 2
  done
  # Long enough for a crash while the app starts.
  sleep 10
  screenshot 00-first-open
  if app_is_in_front; then
    echo "The app opened and is in front."
  else
    problem "The app is not in front after opening. In front: $(front_window)"
  fi
}

# Maestro puts its screenshots, its steps and its own logs in e2e-output/<flow>.
run_flow() {
  local flow=$1
  echo "::group::Flow: $flow"
  close_other_popups
  timeout --kill-after=30s 10m maestro test --no-ansi \
    --test-output-dir "$OUT/$flow" \
    --format junit --output "$OUT/$flow-report.xml" \
    -e TODAY="$today" -e STORAGE="$storage" -e PIN="$PIN" \
    ".maestro/$flow.yaml" 2>&1 | tee "$OUT/$flow-output.txt"
  local code=$?
  screenshot "$flow-end"
  echo "::endgroup::"
  [ "$code" -eq 0 ] || problem "The flow $flow failed. See $flow-output.txt and the folder $flow."
  return "$code"
}

# Two downloads on one day must leave one file, with the plain name.
check_backup_folder() {
  local files
  files=$(adb shell ls /sdcard/Vishwa | tr -d '\r')
  echo "In the folder Vishwa: $files"
  [ "$files" = "Vishwa-backup-$day.xlsx" ] ||
    problem "The folder must hold only Vishwa-backup-$day.xlsx, but it holds: $files"
  adb pull /sdcard/Vishwa "$OUT/backup-folder" > /dev/null || true
}

mkdir -p "$OUT"
trap finish EXIT

install_maestro || stop "Maestro could not be installed."
maestro check-syntax .maestro/*.yaml || stop "A file in .maestro is not valid."

adb logcat -G 16M
adb logcat -c
copy_log > "$OUT/logcat.txt" 2>&1 &
log_reader=$!

prepare_emulator
adb install -r "$APK" || stop "The APK could not be installed."
check_first_open

day=$(adb shell date +%F | tr -d '\r')
today=$(LC_ALL=C date --date "$day" '+%-d %b %Y')
storage=$(adb shell settings get global device_name | tr -d '\r')

run_flow core
run_flow backup && check_backup_folder
if adb shell locksettings set-pin "$PIN"; then
  run_flow lock
  adb shell locksettings clear --old "$PIN" || true
else
  problem "The emulator did not accept a screen PIN, so the app lock was not tested."
fi
exit 0
