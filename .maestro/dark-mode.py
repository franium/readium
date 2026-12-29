"""Changes the system between light and dark with Readium open, behind and as a widget, and checks that each follows.
It goes after widget.py, which leaves the widget on the home screen."""
import struct
import subprocess
import sys
import time

APP = "com.franium.readium"
wrong = []


def adb(*args, binary=False):
    out = subprocess.run(["adb", *args], capture_output=True, timeout=90).stdout
    return out if binary else out.decode(errors="ignore")


def shell(command):
    return adb("shell", command)


def luma(top=0.1, bottom=0.9):
    raw = adb("exec-out", "screencap", binary=True)
    width, height = struct.unpack("<II", raw[:8])
    start = len(raw) - width * height * 4
    total = count = 0
    for y in range(int(height * top), int(height * bottom), 23):
        for x in range(0, width, 17):
            at = start + (y * width + x) * 4
            total += sum(raw[at:at + 3]) / 3
            count += 1
    return total / count


def night(on):
    shell(f"cmd uimode night {'yes' if on else 'no'}")
    time.sleep(4)


def check(what, dark, **area):
    value = luma(**area)
    ok = (value < 110) == dark
    print(f"DARK: {what}: {'ok' if ok else 'WRONG'} (brightness {value:.0f}, wanted {'dark' if dark else 'light'})", flush=True)
    if not ok:
        wrong.append(what)


def start():
    shell(f"am start -W -n {APP}/.MainActivity")
    time.sleep(6)


night(False)
shell(f"am force-stop {APP}")
start()
check("opened in light", False)
for turn in range(2):
    night(True)
    check(f"open, to dark ({turn + 1})", True)
    night(False)
    check(f"open, to light ({turn + 1})", False)
shell("input keyevent HOME")
time.sleep(2)
night(True)
start()
check("behind, to dark", True)
shell("input keyevent HOME")
time.sleep(2)
night(False)
start()
check("behind, to light", False)

# Something else changes along with the theme, so Android starts the activity again instead of telling it.
for on in (True, False):
    shell("input keyevent HOME")
    time.sleep(2)
    shell(f"settings put secure font_weight_adjustment {300 if on else 0}")
    night(on)
    start()
    check(f"started again, to {'dark' if on else 'light'}", on)

# The launcher keeps its own colours for the rest of the screen: the widget is what changes on it.
shell("input keyevent HOME")
time.sleep(3)
for name in ("running", "closed"):
    if name == "closed":
        adb("root")
        time.sleep(3)
        shell(f"kill -9 $(pidof {APP})")
        time.sleep(3)
    before = luma(0.2, 0.8)
    for on in (True, False, True, False):
        night(on)
        after = luma(0.2, 0.8)
        with open(f"widget-{name}-{'dark' if on else 'light'}.png", "wb") as file:
            file.write(adb("exec-out", "screencap", "-p", binary=True))
        ok = before - after > 5 if on else after - before > 5
        print(f"DARK: widget, app {name}, to {'dark' if on else 'light'}: {'ok' if ok else 'WRONG'} (screen {before:.0f} to {after:.0f})", flush=True)
        if not ok:
            wrong.append(f"widget {name}")
        before = after

print("DARK:", f"WRONG {wrong}" if wrong else "OK")
sys.exit(1 if wrong else 0)
