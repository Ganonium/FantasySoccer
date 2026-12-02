# FantasySoccer

Fußball-Billard mit Fantasy-Gegnern – ein mobiles Rundenspiel im Hochformat (PWA für Android).
Tippe einen deiner Spieler an, zieh zurück und lass los: Schieß den Ball ins gegnerische Tor
oder ramm Goblins, Orks & Co. vom Feld – bis hin zum Drachen.

## Entwicklung

```bash
npm install
npm run dev        # Dev-Server, im LAN erreichbar: http://<PC-IP>:5173
npm test           # Unit-Tests (Vitest)
npm run build      # Typecheck + Produktions-Build nach dist/
npm run preview    # Build lokal ansehen (inkl. Service Worker)
npm run build:artifact  # Einzeldatei dist-artifact/fantasysoccer.html (z. B. als privates Claude-Artifact)
```

Auf dem Android-Handy die LAN-Adresse im Chrome öffnen. Über „Zum Startbildschirm hinzufügen“
lässt sich der Produktions-Build als App installieren (Vollbild, Hochformat, offline spielbar).

Jeder Push auf `main` wird automatisch auf GitHub Pages veröffentlicht, sobald unter
*Settings → Pages → Source* „GitHub Actions“ eingestellt ist.

## Aufbau

```
src/core/          Spiellogik ohne DOM – deterministisch und testbar
  config.ts        alle Spielwerte (Feld, Physik, Schuss, Kampf, Regeln)
  types.ts         Datentypen; MatchState ist ein reines, serialisierbares Objekt
  units.ts         Einheitentypen (Ritter, Goblin, Ork, Drache) mit Stufen; unitStats() berechnet
                   die endgültigen Werte aus Grundwerten, Stufe und Ausrüstung
  items.ts         Waffen und Rüstungen mit ihren Werte-Boni
  party.ts         Spielstand: Ritter, Inventar, Fortschritt, Ausrüsten, Beute (rein, testbar)
  physics.ts       Kreis-Physik mit festem Zeitschritt, Substeps, Torpfosten
  match.ts         Spielablauf: Schuss → Ausrollen → Zugwechsel, Tore, Rammen/HP, Sieg
  ai.ts            KI: „Geisterball“-Zielen aufs Tor, Rammangriffe, Schwierigkeitsgrade
  campaign.ts      Teams, Formationen, Gegner mit Stufen I–III, Beute je Level
  rng.ts           Seed-basierter Zufall
src/client/        Browser-Teil
  main.ts          Game-Loop, HUD, Menü, Ergebnis-Screen, Service-Worker-Registrierung
  renderer.ts      Canvas-Zeichnung (DPR-scharf, skaliert auf jede Bildschirmgröße)
  input.ts         Billard-Steuerung über Pointer Events
  save.ts          Spielstand im localStorage (übernimmt alte v1-Fortschritte)
public/            PWA-Manifest, Service Worker, Icons
tests/             Vitest-Tests für Physik, Regeln und KI
prototype/         ursprünglicher Single-File-Prototyp (nur noch Referenz)
docs/              Übergabe aus Claude Chat und Review des Prototyps
```

## Spielregeln

- Abwechselnd ein Schuss pro Zug; der nächste Zug beginnt, wenn alles ausgerollt ist.
- Tor: der Ball überquert die Torlinie. Wer ein Tor kassiert, hat Anstoß.
- **Abstoß:** Bleibt der Ball im 5-Meter-Raum liegen, wird er auf dessen vordere Ecke gelegt.
- **Rammen:** Fährt eine Einheit des Teams, das gerade geschossen hat, schnell genug in einen
  Gegner, verliert dieser so viele HP, wie der Rammende ATK hat. Weggestoßene Gegner, die in
  andere Einheiten prallen, richten keinen Schaden an. Bei 0 HP verlässt die Einheit das Feld.
- Sieg: zuerst `goalsToWin` Tore – oder alle gegnerischen Einheiten vom Feld gerammt.

## Ritter, Ausrüstung & Gegnerstufen

- Jeder Gegner hat drei Stufen (I–III) mit höheren HP/ATK und klügerer KI. Stufe I ist immer
  spielbar, jede weitere wird durch einen Sieg auf der Stufe davor frei.
- Jeder Sieg bringt ein Exemplar der Beute des Levels (höchstens 3 pro Gegenstand – eins pro Ritter).
- In der **Waffenkammer** bekommen die drei Ritter Namen, eine Waffe (ATK) und eine Rüstung (HP).
  Manche Teile haben Nebenwirkungen: schwere Rüstung macht standfester, aber den Schuss schwächer.
- Werte stehen in `src/core/units.ts` (Stufen) und `src/core/items.ts` (Gegenstände).
