import importlib.util, sys, time, re, subprocess
src = open(".maestro/dark-mode.py").read()
exec(src[:src.index("night(False)\nshell(f\"am force-stop")])

def state(when):
    pid = shell(f"pidof {APP}").strip()
    oom = shell(f"dumpsys activity processes {APP} | grep -m3 -E 'curProcState|cached=|isFrozen|mHasCachedConfiguration|mCurProcState'")
    print("STATE", when, pid, " | ".join(l.strip() for l in oom.splitlines())[:300], flush=True)

def others():
    shell("input keyevent HOME"); time.sleep(1)
    for intent in ("-a android.settings.SETTINGS", "-a android.settings.DISPLAY_SETTINGS", "-a android.settings.WIFI_SETTINGS", "-a android.intent.action.VIEW -d content://contacts/people", "-a android.media.action.STILL_IMAGE_CAMERA", "-a android.settings.SETTINGS"):
        shell(f"am start {intent}"); time.sleep(2)

adb("root"); time.sleep(3)
shell("settings put global device_config_sync_disabled_for_tests persistent")
night(False); shell(f"am force-stop {APP}"); start(); check("start", False)
def choose(label):
    open("choose.yaml", "w").write(f"""appId: {APP}
---
- openLink: readium://profile
- scrollUntilVisible:
    element: "Tema.*"
    centerElement: true
- tapOn: "Tema.*"
- tapOn: "{label}"
- waitForAnimationToEnd
""")
    out = subprocess.run(["maestro", "test", "choose.yaml"], capture_output=True, timeout=180)
    if out.returncode: print("DARK: could not choose", label, out.stdout.decode()[-600:].replace("\n", " / "), flush=True); wrong.append("choose " + label)
    time.sleep(2)

for label, dark in (("Oscuro", True), ("Claro", False)):
    night(not dark); choose(label); check(f"chosen {label}", dark)
    night(dark); night(not dark); check(f"chosen {label}, the system changes", dark)
    shell("cmd statusbar expand-settings"); time.sleep(2); shell("cmd statusbar collapse"); time.sleep(2); check(f"chosen {label}, focus back", dark)
    others(); time.sleep(20); start(); check(f"chosen {label}, cached", dark)
    others(); shell("settings put secure font_weight_adjustment 300"); start(); check(f"chosen {label}, started again", dark); shell("settings put secure font_weight_adjustment 0"); time.sleep(3)
    shell(f"am force-stop {APP}"); start(); check(f"chosen {label}, from zero", dark); time.sleep(4); check(f"chosen {label}, from zero, later", dark)
night(True); choose("Según el sistema"); check("back to the system's", True); night(False); check("back to the system's, to light", False)
others(); time.sleep(20); night(True); start(); check("back to the system's, cached", True); night(False)

def recreated(what, change, undo):
    """Something the activity does not handle by itself changes along with the theme."""
    for on in (True, False):
        others(); shell(change if on else undo); night(on); start(); check(f"{what}, behind, to {on}", on)
    for on in (True, False):
        shell(change if on else undo); night(on); time.sleep(3); check(f"{what}, open, to {on}", on)

recreated("screen density", "wm density 440", "wm density reset")
recreated("bold text", "settings put secure font_weight_adjustment 300", "settings put secure font_weight_adjustment 0")
recreated("language", "cmd locale set-app-locales com.franium.readium --locales es-MX", "cmd locale set-app-locales com.franium.readium --locales es-ES")
shell("settings put global always_finish_activities 1")
recreated("activities not kept", "true", "true")
shell("settings put global always_finish_activities 0")
for on in (True, False, True):
    others(); time.sleep(25); state("cached"); night(on); state("after change"); start(); check(f"cached 25s, to {on}", on); time.sleep(5); check("  5s later", on)
others(); time.sleep(20); pid = shell(f"pidof {APP}").strip()
shell(f"am freeze {APP}"); time.sleep(2); state("frozen"); night(False); shell(f"am unfreeze {APP}"); start(); check("frozen, to light", False)
shell("cmd statusbar expand-settings"); time.sleep(2); night(True); shell("cmd statusbar collapse"); time.sleep(3); check("quick settings, to dark", True)
shell("input keyevent SLEEP"); time.sleep(12); night(False); shell("input keyevent WAKEUP"); time.sleep(1); shell("wm dismiss-keyguard"); time.sleep(4); check("screen off, to light", False)
shell("input keyevent APP_SWITCH"); time.sleep(3); night(True); shell("input keyevent APP_SWITCH"); time.sleep(4); check("recents, to dark", True)
others(); time.sleep(20); night(False); night(True); night(False); start(); check("cached, three changes, to light", False)
# back leaves the activity finished but the process alive
start(); shell("input keyevent BACK"); time.sleep(3); night(True); start(); check("left with back, to dark", True)
shell("input keyevent BACK"); time.sleep(2); others(); night(False); start(); check("left with back and cached, to light", False)
night(True); check("open after coming back, to dark", True); night(False); check("open after coming back, to light", False)
print("DARK:", f"WRONG {wrong}" if wrong else "OK")

sys.exit(1 if wrong else 0)
