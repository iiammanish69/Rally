#!/usr/bin/env bash
# Disposable Android 15 device. No accounts, production writes or sign-in steps.
set -euo pipefail
export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/emulator:$ANDROID_HOME/platform-tools:$PATH"
# Newer command-line tools and the emulator can use different XDG defaults.
export ANDROID_USER_HOME="$HOME/.android"
export ANDROID_AVD_HOME="$ANDROID_USER_HOME/avd"
mkdir -p "$ANDROID_AVD_HOME"
image='system-images;android-35;google_apis;x86_64'
sdkmanager 'platform-tools' 'emulator' "$image"
avdmanager create avd -n rally_ci -k "$image" --force --device pixel_6 --path "$ANDROID_AVD_HOME/rally_ci.avd" <<<no
# Some SDK combinations create the pointer under a separate preferences directory.
if [[ ! -s "$ANDROID_AVD_HOME/rally_ci.ini" ]]; then
  test -s "$ANDROID_AVD_HOME/rally_ci.avd/config.ini"
  printf 'avd.ini.encoding=UTF-8\npath=%s\ntarget=android-35\n' "$ANDROID_AVD_HOME/rally_ci.avd" > "$ANDROID_AVD_HOME/rally_ci.ini"
fi
emulator -list-avds | grep -Fx rally_ci
emulator -avd rally_ci -no-window -no-audio -no-snapshot -no-boot-anim -gpu swiftshader -camera-back none -camera-front none > "$RUNNER_TEMP/emulator.log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for attempt in {1..120}; do
  if ! kill -0 "$pid" 2>/dev/null; then tail -30 "$RUNNER_TEMP/emulator.log"; exit 1; fi
  if [[ "$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' || true)" == 1 ]]; then break; fi
  sleep 3
done
[[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]]
adb shell input keyevent 82
sleep 5
package=in.orbitat.rally.preview
activity="$package/in.orbitat.rally.RallyActivity"
adb install -t preview/*.apk
adb shell dumpsys package "$package" > "$RUNNER_TEMP/package"
grep -F 'versionName=' "$RUNNER_TEMP/package"
adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -p "$package" | grep -F "$activity"
adb logcat -c
launch() {
  adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LAUNCHER -n "$activity" | grep -F 'Status: ok'
  sleep 5
  adb logcat -b crash -d > "$RUNNER_TEMP/crash"
  if grep -q "$package" "$RUNNER_TEMP/crash"; then cat "$RUNNER_TEMP/crash"; exit 1; fi
  adb shell dumpsys activity activities | grep -E 'topResumedActivity|mResumedActivity' | head -2 || true
}
launch
adb shell input keyevent KEYCODE_BACK
adb shell am force-stop "$package"
adb install -r -t preview/*.apk
launch
echo "Verified install, launcher resolution, crash-free start, same-APK reinstall and restart."
