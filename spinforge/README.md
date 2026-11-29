# Spinforge Arena

Mobiles 3D-Kreiselkampfspiel mit three.js. Kreisel aus Ring, Scheibe, Spitze und Kern bauen, lackieren und in einer Liga gegen sechs KI-Gegner antreten.

## Starten

Die Dateien sind ES-Module und brauchen einen kleinen Webserver:

```
cd spinforge
python3 -m http.server 8000
```

Dann `http://localhost:8000` öffnen (auf dem Handy die IP des Rechners im selben WLAN).

## Steuerung

- **Start:** Griff rechts halten, Countdown abwarten, bei „Launch!“ schnell nach unten ziehen. Je schneller der Zug, desto mehr Drehung. Links wischen zum Zielen.
- **Kampf:** linke Bildschirmhälfte ziehen zum Lenken, **Angriff** für einen Sprint, **Spezial** wenn die Leiste voll ist.
- **Tastatur:** WASD/Pfeile, Leertaste (Start halten und loslassen, im Kampf Sprint), E für Spezial, P für Pause.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `js/parts.js` | Teile-Katalog, Werte, Gegner der Liga |
| `js/sim.js` | Physik (Schale, Kollisionen, Drehverlust, Ring-Out) und KI, ohne three.js |
| `js/topModel.js` | Prozedurale 3D-Modelle der Kreisel |
| `js/stadium.js` | Arena, Licht, Umgebung |
| `js/fx.js` | Funken, Schockwellen, Leuchtspuren, Blitze, Bildschirm-Shader |
| `js/audio.js` | Synthetisierter Sound über WebAudio |
| `js/main.js` | Spielablauf, Kamera, Steuerung, Werkstatt, Menüs |

Der Spielstand liegt im `localStorage` des Browsers.
