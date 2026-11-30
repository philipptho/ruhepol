#!/usr/bin/env python3
"""Baut aus content/*.md die Audiodateien und sessions/sessions.json.

Aufruf:
    python3 tools/build_audio.py              # alles bauen
    python3 tools/build_audio.py seufzen-1    # nur einzelne Audios neu bauen
    RUHEPOL_VOICE="Anna (Premium)" python3 tools/build_audio.py

Braucht nur Bordmittel von macOS: `say`, `afconvert`, Python 3.9 (audioop).

Skript-Format (eine Anweisung pro Zeile):
    > Text                  Text sprechen
    pause 5                 Sekunden Stille
    until 9:30              Stille bis zur absoluten Zeit
    bell [lautstärke]       Klangschale
    breath on NAME [vol]    Atem-Leittöne + Animation starten (Muster aus PATTERNS)
    breath off              ... beenden (am Ende des laufenden Zyklus)
    sync                    bis zum nächsten Zyklus-Anfang warten
    at 2.0                  bis zur Position 2.0 s im Zyklus warten
    cycles 6                Zyklus-Anfang abwarten, dann 6 volle Zyklen
    words 9: A, B, C        Wörter einzeln sprechen, alle 9 s eines
    vol 0.7                 Stimm-Lautstärke ab hier
    hold 3                  Sekunden Stille, die bei @target NICHT skaliert wird
    @rate 135               Sprechtempo (Wörter/Minute)
    @gap 0.8                Standardpause nach jedem gesprochenen Satz
    @target 600             Zieldauer in s: alle `pause` werden passend skaliert

Varianten (verschiedene Dauern aus einem Skript): In catalog.json hat jede
Variante "script" und "vars". Im Skript wird {ausdruck} mit den vars berechnet,
z. B. `cycles {min*6-4}`. Eine Zeile `[min>=10] > Text` gilt nur, wenn die
Bedingung stimmt. `words 9 20: ...` spricht nur die ersten 20 Wörter.
"""
import audioop
import hashlib
import json
import math
import os
import re
import subprocess
import sys
import wave
from array import array
from pathlib import Path

RATE = 22050
VBR_QUALITY = 64  # 0–127; VBR, damit Stille fast nichts kostet
ROOT = Path(__file__).resolve().parent.parent
CONTENT = ROOT / "content"
AUDIO = ROOT / "sessions" / "audio"
CACHE = ROOT / ".cache"

# Atemmuster: Phase, Sekunden. Wird 1:1 von der App für die Animation benutzt.
PATTERNS = {
    "resonanz": [["in", 4.0], ["out", 6.0]],
    "seufzen": [["in", 2.0], ["in2", 1.0], ["out", 6.0], ["rest", 1.0]],
}
TONES = {"in": (330.0, 440.0), "in2": (440.0, 523.0), "out": (440.0, 294.0)}


def pick_voice():
    env = os.environ.get("RUHEPOL_VOICE")
    if env:
        return env
    out = subprocess.run(["say", "-v", "?"], capture_output=True, text=True).stdout
    names = []
    for line in out.splitlines():
        m = re.match(r"^(.*?)\s+de_DE\s+#", line)
        if m:
            names.append(m.group(1).strip())
    if not names:
        sys.exit("Keine deutsche Stimme gefunden.")
    preferred = ["Anna", "Petra", "Markus", "Viktor", "Yannick"]

    def rank(name):
        low = name.lower()
        quality = 0 if "premium" in low else 1 if ("enhanced" in low or "erweitert" in low) else 2
        base = name.split(" (")[0]
        return (quality, preferred.index(base) if base in preferred else 99)

    return sorted(names, key=rank)[0]


def trim(pcm, threshold=120, keep=0.04):
    """Stille am Anfang und Ende eines Sprachclips abschneiden."""
    win = int(0.02 * RATE) * 2
    start, end = 0, len(pcm)
    while start + win < end and audioop.rms(pcm[start:start + win], 2) < threshold:
        start += win
    while end - win > start and audioop.rms(pcm[end - win:end], 2) < threshold:
        end -= win
    pad = int(keep * RATE) * 2
    return pcm[max(0, start - pad):min(len(pcm), end + pad)]


def speak(text, voice, rate):
    key = hashlib.sha1(f"{voice}|{rate}|{text}".encode()).hexdigest()[:20]
    path = CACHE / "voice" / f"{key}.wav"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(
            ["say", "-v", voice, "-r", str(rate), "--file-format=WAVE",
             f"--data-format=LEI16@{RATE}", "-o", str(path), text],
            check=True,
        )
    with wave.open(str(path), "rb") as w:
        assert (w.getframerate(), w.getnchannels(), w.getsampwidth()) == (RATE, 1, 2), path
        return trim(w.readframes(w.getnframes()))


def phase_samples(seconds):
    return int(round(seconds * RATE))


_tone_cache = {}


def tone_cycle(pattern, vol):
    """Ein kompletter Atemzyklus als leiser Leitton (steigt = ein, fällt = aus)."""
    key = (pattern, vol)
    if key in _tone_cache:
        return _tone_cache[key]
    out = array("h")
    for kind, dur in PATTERNS[pattern]:
        n = phase_samples(dur)
        if kind not in TONES:
            out.extend(array("h", bytes(2 * n)))
            continue
        f0, f1 = TONES[kind]
        amp = 0.075 * vol * 32767
        fade = min(0.6, dur / 3)
        phase = 0.0
        for i in range(n):
            t = i / RATE
            x = t / dur
            phase += 2 * math.pi * (f0 + (f1 - f0) * x) / RATE
            env = min(1.0, t / fade, (dur - t) / fade)
            env = 0.5 - 0.5 * math.cos(math.pi * env)
            if kind == "out":
                env *= 1 - 0.45 * x
            out.append(int(amp * env * (math.sin(phase) + 0.22 * math.sin(2 * phase))))
    _tone_cache[key] = out.tobytes()
    return _tone_cache[key]


_bell_cache = {}


def bell(vol=1.0, dur=7.0):
    if vol in _bell_cache:
        return _bell_cache[vol]
    partials = [(396.0, 1.0, 2.6), (397.6, 0.6, 2.6), (1073.0, 0.35, 1.5), (2040.0, 0.12, 0.8)]
    n = phase_samples(dur)
    out = array("h", bytes(2 * n))
    amp = 0.16 * vol * 32767
    for i in range(n):
        t = i / RATE
        attack = min(1.0, t / 0.012)
        tail = min(1.0, (dur - t) / 0.5)
        s = sum(a * math.exp(-t / tau) * math.sin(2 * math.pi * f * t) for f, a, tau in partials)
        out[i] = int(amp * attack * tail * s)
    _bell_cache[vol] = out.tobytes()
    return _bell_cache[vol]


def parse_time(s):
    if ":" in s:
        m, sec = s.split(":")
        return int(m) * 60 + float(sec)
    return float(s)


def render_lines(script, variables):
    """Bedingungen und {ausdrücke} auflösen."""
    env = {"__builtins__": {}, "round": round, "int": int, "max": max, "min_": min}
    env.update(variables)
    lines = []
    for lineno, raw in enumerate((CONTENT / f"{script}.md").read_text(encoding="utf-8").splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        m = re.match(r"^\[(.+?)\]\s*(.*)$", line)
        if m:
            if not eval(m.group(1), env):
                continue
            line = m.group(2)
        line = re.sub(r"\{(.+?)\}", lambda mm: str(eval(mm.group(1), env)), line)
        lines.append((lineno, line))
    return lines


def build(name, voice, script=None, variables=None):
    lines = render_lines(script or name, variables or {})
    target = next((parse_time(l.split()[1]) for _, l in lines if l.startswith("@target")), None)
    scale = 1.0
    if target:
        _, total, flex = assemble(name, voice, lines, 1.0)
        if flex <= 0:
            sys.exit(f"{name}: @target ohne skalierbare 'pause'")
        scale = (target * RATE - (total - flex)) / flex
        if not 0.3 <= scale <= 4:
            print(f"  ! {name}: Pausen-Faktor {scale:.2f} ist extrem – Skript anpassen")
        scale = max(0.05, scale)
    result, _, _ = assemble(name, voice, lines, scale, write=True)
    return result


def assemble(name, voice, lines, scale, write=False):
    rate, gap, voicevol = 140, 0.8, 1.0
    chunks, n, flex = [], 0, 0
    regions, cur, captions = [], None, []

    def add(pcm):
        nonlocal n
        chunks.append(pcm)
        n += len(pcm) // 2

    def silence(samples):
        if samples > 0:
            add(bytes(2 * samples))

    def cycle_len():
        return sum(phase_samples(d) for _, d in PATTERNS[cur["p"]])

    def at(offset, tolerance=0.0):
        if cur is None:
            sys.exit(f"{name}: 'sync/at/cycles' außerhalb von 'breath on'")
        c = cycle_len()
        wait = (phase_samples(offset) - (n - cur["s"])) % c
        if c - wait <= phase_samples(tolerance):
            return  # knapp drüber: nicht einen ganzen Zyklus warten
        silence(wait)

    def say_line(text):
        pcm = speak(text, voice, rate)
        if voicevol != 1.0:
            pcm = audioop.mul(pcm, 2, voicevol)
        captions.append([round(n / RATE, 2), round(len(pcm) / 2 / RATE, 2), text])
        add(pcm)

    for lineno, line in lines:
        if line.startswith(">"):
            say_line(line[1:].strip())
            silence(phase_samples(gap))
            continue
        cmd, *args = line.split()
        if cmd == "@rate":
            rate = int(args[0])
        elif cmd == "@gap":
            gap = float(args[0])
        elif cmd == "vol":
            voicevol = float(args[0])
        elif cmd == "@target":
            pass
        elif cmd == "pause":
            samples = phase_samples(float(args[0]) * scale)
            flex += samples
            silence(samples)
        elif cmd == "hold":
            silence(phase_samples(float(args[0])))
        elif cmd == "until":
            target = phase_samples(parse_time(args[0]))
            if n > target:
                print(f"  ! {name}:{lineno} 'until {args[0]}' liegt {round((n - target) / RATE, 1)} s in der Vergangenheit")
            silence(target - n)
        elif cmd == "bell":
            add(bell(float(args[0]) if args else 1.0))
        elif cmd == "breath" and args[0] == "on":
            cur = {"p": args[1], "s": n, "vol": float(args[2]) if len(args) > 2 else 1.0}
        elif cmd == "breath" and args[0] == "off":
            at(0)
            cur["e"] = n
            regions.append(cur)
            cur = None
        elif cmd == "sync":
            at(0)
        elif cmd == "at":
            at(float(args[0]), tolerance=1.0)
        elif cmd == "cycles":
            at(0)
            silence(int(args[0]) * cycle_len())
        elif cmd == "words":
            head, _, rest = line.partition(":")
            parts = head.split()
            slot = phase_samples(float(parts[1]))
            words = [w.strip() for w in rest.split(",") if w.strip()]
            if len(parts) > 2:
                if int(parts[2]) > len(words):
                    sys.exit(f"{name}:{lineno} nur {len(words)} Wörter vorhanden, {parts[2]} verlangt")
                words = words[:int(parts[2])]
            for word in words:
                begin = n
                say_line(word + ".")
                silence(slot - (n - begin))
        else:
            sys.exit(f"{name}:{lineno} unbekannte Anweisung: {line}")
    if cur is not None:
        sys.exit(f"{name}: 'breath on' ohne 'breath off'")

    if not write:
        return None, n, flex
    voice_pcm = b"".join(chunks)
    tones = bytearray(len(voice_pcm))
    for r in regions:
        cyc = tone_cycle(r["p"], r["vol"])
        length = 2 * (r["e"] - r["s"])
        reps = length // len(cyc) + 1
        tones[2 * r["s"]:2 * r["e"]] = (cyc * reps)[:length]
    mixed = audioop.add(voice_pcm, bytes(tones), 2)

    AUDIO.mkdir(parents=True, exist_ok=True)
    tmp = CACHE / f"{name}.wav"
    with wave.open(str(tmp), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(mixed)
    out = AUDIO / f"{name}.m4a"
    subprocess.run(
        ["afconvert", "-f", "m4af", "-d", "aac", "-s", "3", "-u", "vbrq", str(VBR_QUALITY), str(tmp), str(out)],
        check=True,
    )
    tmp.unlink()
    data = out.read_bytes()
    return {
        "file": f"sessions/audio/{name}.m4a?v={hashlib.sha1(data).hexdigest()[:8]}",
        "duration": round(n / RATE, 2),
        "bytes": len(data),
        "breath": [{"s": round(r["s"] / RATE, 3), "e": round(r["e"] / RATE, 3), "p": r["p"]} for r in regions],
        "captions": captions,
    }, n, flex


def main():
    only = set(sys.argv[1:])
    voice = pick_voice()
    print(f"Stimme: {voice}")
    catalog = json.loads((CONTENT / "catalog.json").read_text(encoding="utf-8"))
    out_path = ROOT / "sessions" / "sessions.json"
    previous = {}
    if out_path.exists():
        for s in json.loads(out_path.read_text(encoding="utf-8")).get("sessions", []):
            for v in s.get("variants", []):
                if "file" in v:
                    previous[v["audio"]] = v
    total_bytes = total_sec = 0
    for session in catalog["sessions"]:
        for variant in session.get("variants", []):
            name = variant["audio"]
            if only and name not in only and name in previous:
                built = {k: previous[name][k] for k in ("file", "duration", "bytes", "breath", "captions")}
            else:
                built = build(name, voice, variant.get("script"), variant.get("vars"))
                print(f"  {name:<22} {int(built['duration'] // 60)}:{int(built['duration'] % 60):02d}  {built['bytes'] / 1e6:.1f} MB")
            variant.update(built)
            total_bytes += built["bytes"]
            total_sec += built["duration"]
    catalog["patterns"] = PATTERNS
    catalog["voice"] = voice
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(catalog, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Gesamt: {total_sec / 60:.0f} min Audio, {total_bytes / 1e6:.1f} MB -> {out_path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
