#!/usr/bin/env bash
# Opens the app from zero many times, on a new phone and as every day, and fails if it ever closes by itself.
app=com.franium.readium
times=${1:-25}
closed=0

start() {
  adb logcat -c
  adb shell am start -W -n $app/.MainActivity > /dev/null
  sleep 4
  if adb logcat -d -b main,system,crash | grep -q "Force finishing.*$app\|FATAL EXCEPTION\|Fatal signal"; then
    closed=$((closed + 1))
    echo "CLOSED on start $2 ($1)"
    # Two are enough to read.
    if [ $closed -le 2 ]; then
      adb logcat -d -b main,system,crash | grep -hE -B 50 -A 60 "FATAL EXCEPTION|Fatal signal|Force finishing" | cut -c1-300 | head -220 | sed 's/^/CRASH /'
    fi
  fi
}

for i in $(seq "$times"); do
  adb shell pm clear $app > /dev/null
  start "new" "$i"
done
for i in $(seq "$times"); do
  adb shell am force-stop $app
  start "every day" "$i"
done

echo "COLD STARTS: closed $closed of $((times * 2))"
[ $closed -eq 0 ]
