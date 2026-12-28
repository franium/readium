"""Puts Readium's widget on the home screen, presses days on it with the app closed, and checks that
Readium has them when it opens. Needs the emulator to give root (google_apis images do)."""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

APP = "com.franium.readium"
shots = 0


def adb(*args, binary=False):
    out = subprocess.run(["adb", *args], capture_output=True, timeout=90).stdout
    return out if binary else out.decode(errors="ignore")


def shell(command):
    return adb("shell", command)


def shot(name):
    global shots
    shots += 1
    with open(f"widget-{shots}-{name}.png", "wb") as file:
        file.write(adb("exec-out", "screencap", "-p", binary=True))


def nodes():
    for _ in range(5):
        shell("uiautomator dump /sdcard/ui.xml")
        text = shell("cat /sdcard/ui.xml")
        if "<hierarchy" in text:
            return list(ET.fromstring(text[text.index("<?xml"):].strip()).iter("node"))
        time.sleep(1)
    return []


def find(label, timeout=15, last=False):
    end = time.time() + timeout
    while time.time() < end:
        found = [n for n in nodes() if re.search(label, n.get("text", "")) or re.search(label, n.get("content-desc", ""))]
        if found:
            left, top, right, bottom = map(int, re.findall(r"\d+", (found[-1] if last else found[0]).get("bounds")))
            return (left + right) // 2, (top + bottom) // 2, right - left, bottom - top
        time.sleep(1)
    shot("missing")
    seen = [n.get("text") or n.get("content-desc") for n in nodes()]
    sys.exit(f"WIDGET: did not find {label!r} among {[s for s in seen if s]}")


def tap(place):
    shell(f"input tap {place[0]} {place[1]}")
    time.sleep(2)


def process():
    return shell(f"pidof {APP}").strip()


def close_app():
    """As when the system takes it out of memory. Android may start its process again for the widget, without the app in it."""
    before = process()
    shell("input keyevent HOME")
    time.sleep(3)
    shell(f"kill -9 $(pidof {APP})")
    time.sleep(3)
    return before != process()


def stored():
    return shell(f"cat /data/data/{APP}/shared_prefs/expo.modules.widgets.xml").replace("&quot;", '"')


adb("root")
time.sleep(3)
adb("wait-for-device")

shell("input keyevent HOME")
time.sleep(2)
width, height = map(int, re.findall(r"\d+", shell("wm size"))[:2])
shell(f"input swipe {width // 2} {height // 3} {width // 2} {height // 3} 1500")
tap(find("^Widgets$"))
time.sleep(2)
shot("picker")
for _ in range(12):
    if any(n.get("text") == "Readium" for n in nodes()):
        break
    shell(f"input swipe {width // 2} {height * 7 // 10} {width // 2} {height * 4 // 10} 600")
    time.sleep(1)
tap(find("^Readium$"))
shell(f"input swipe {width // 2} {height * 7 // 10} {width // 2} {height * 3 // 10} 600")
time.sleep(3)
shot("found")
preview = find("Leyendo ahora")
shell(f"input draganddrop {preview[0]} {preview[1] - 150} {width // 2} {height // 2} 3000")
time.sleep(4)
shot("placed")

def marks():
    found = re.search(r'"marks":"([^"]*)"', stored())
    return found.group(1) if found else None


def check(what, right):
    print(f"WIDGET: {what}: {'ok' if right else 'WRONG'} (marks {marks()!r}, process {process()})")
    if not right:
        sys.exit(1)


# With Readium in the background: noting the page had already marked today, so this takes it back.
shell("input keyevent HOME")
time.sleep(2)
tap(find("^Lectura de hoy registrada$"))
find("^He leído hoy$")
time.sleep(3)
check("taken by the app in the background", marks() == "")

# With Readium closed: the day waits on the widget.
check("the app is closed", close_app())
tap(find("^He leído hoy$"))
find("^Lectura de hoy registrada$")
# And Monday, unless it is today: a second tap would take the mark back.
monday = shell("date +%u").strip() == "1"
if not monday:
    tap(find("^L$"))
time.sleep(3)
shot("pressed")
check("the days wait on the widget", len(re.findall(r":1", marks() or "")) == (1 if monday else 2))
check("Readium did not open", APP not in shell("dumpsys activity activities | grep -m1 topResumedActivity"))

shell(f"am start -W -n {APP}/.MainActivity")
find("^Lectura de hoy registrada$", timeout=40)
time.sleep(3)
shot("app")
check("Readium took them", marks() == "")
shell("input keyevent HOME")
time.sleep(3)
shot("after")
find("^Lectura de hoy registrada$")
print("WIDGET: OK")
