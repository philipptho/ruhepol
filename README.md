# Ruhepol

Persönliche Übungs-App fürs iPhone (installierbare Web-App): kurze, geführte Einheiten für Fokus, Runterfahren, Einschlafen und klares Denken. Alle Einträge bleiben lokal auf dem Gerät.

## Aufbau

- `index.html`, `app.js`, `styles.css` – die App, ohne Framework und ohne Build-Schritt
- `sw.js`, `manifest.webmanifest`, `icons/` – Offline-Betrieb und Installation
- `content/catalog.json` – Übungen, Texte, Quellen
- `content/*.md` – Sprechtexte (Format siehe Kopf von `tools/build_audio.py`)
- `sessions/` – erzeugte Audios und `sessions.json` (nicht von Hand bearbeiten)

## Audios neu erzeugen (macOS)

```bash
python3 tools/build_audio.py
```

Das Skript nimmt automatisch die beste installierte deutsche Stimme (Premium vor Enhanced vor Standard). Eine bestimmte Stimme erzwingen:

```bash
RUHEPOL_VOICE="Anna (Premium)" python3 tools/build_audio.py
```

## Lokal ansehen

```bash
python3 -m http.server 8765
```

Hinweis: Ruhepol ist ein Übungswerkzeug und kein Medizinprodukt.
