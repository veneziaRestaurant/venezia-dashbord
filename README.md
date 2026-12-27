# Venezia Dashboard

Admin-Übersicht für Restaurant Venezia: Was ist **heute, morgen und in den nächsten Tagen** reserviert oder bestellt, dazu **Statistiken**
(Anfragen pro Tag, beliebteste Gerichte, Stoßzeiten, Wochentage, Sprachen, Abholung/Vor Ort) und der komplette **Verlauf** mit Suche und Löschen.

Die Daten kommen aus dem Google Sheet, in das die Website jede Reservierung/Bestellung **anonym** schreibt
(ohne Name, Telefon, Notiz). Das Dashboard liest sie über das Apps Script, geschützt durch einen geheimen Schlüssel.

- Live: `https://veneziarestaurant.github.io/venezia-dashbord/`
- Vorschau mit erfundenen Daten: `…/venezia-dashbord/?demo`

## Einrichtung (einmalig, im Restaurant-Konto)

**1. Apps Script aktualisieren**
1. Google Sheet öffnen → **Erweiterungen → Apps Script** → Inhalt durch [`apps-script/Code.gs`](apps-script/Code.gs) ersetzen → speichern.
2. Oben die Funktion **`schluesselErzeugen`** wählen → **Ausführen** → Zugriff erlauben. Der Schlüssel steht unten im Protokoll. Gut aufbewahren.
3. **Bereitstellen → Neue Bereitstellung** → Web-App, *Ausführen als: Ich*, *Zugriff: Jeder* → `/exec`-Adresse kopieren.
   (Bei einer bestehenden Bereitstellung: *Bereitstellungen verwalten → Stift → Version: Neue Version*. Die Adresse bleibt gleich.)
4. Die Adresse im **Website-Admin** (📊 Statistik-Tabelle) eintragen.

**2. Dashboard verbinden**
1. In [`public/config.json`](public/config.json) bei `apiUrl` die `/exec`-Adresse eintragen, committen und pushen.
2. Dashboard öffnen → Schlüssel eingeben → **Anmelden**. Das Gerät merkt sich die Anmeldung.

**3. GitHub Pages (einmalig)**: Repo → *Settings → Pages → Source: GitHub Actions*.

## Bedienung

| Aufgabe | So geht's |
|---|---|
| Heute/Morgen sehen | Oben die Kacheln. Darunter **Kommende Termine** mit *Heute / Morgen / 7 Tage / Alles* oder einen Tag in der Leiste antippen. |
| Statistik-Zeitraum | Bei **Statistiken** *7 / 30 / 90 Tage / Alles* wählen. Die Pfeile vergleichen mit dem Zeitraum davor. |
| Test-Eintrag löschen | Mülleimer am Eintrag (Termine oder Verlauf) → **Endgültig löschen**. Die Zeile verschwindet aus dem Sheet. |
| Suchen | Im **Verlauf** nach Gericht, Datum oder Typ suchen. |
| Schlüssel ändern | Im Apps Script `schluesselErneuern` ausführen. Alle Geräte müssen sich neu anmelden. |
| Aktualisieren | Automatisch alle 2 Minuten und beim Zurückkehren in den Tab, sonst ⟳ oben. |

## Technik

| Baustein | Warum |
|---|---|
| Vite + TypeScript | schneller Build, kein Framework nötig, eine kleine statische Seite |
| Eigene SVG-Diagramme (`src/charts.ts`) | keine schwere Chart-Bibliothek, Farben passen sich Hell/Dunkel an, Farben auf Farbfehlsichtigkeit geprüft |
| @fontsource Inter & Cormorant Garamond | Schriften lokal eingebunden wie auf der Website (DSGVO) |
| Google Apps Script | liest/löscht Zeilen im Sheet, kein eigener Server nötig |
| GitHub Pages + Actions | kostenloses Hosting, jeder Push auf `main` veröffentlicht |

Lokal starten: `npm install` und dann `npm run dev`, danach <http://localhost:5173/?demo> öffnen.

**Datenschutz:** Die Seite ist für Suchmaschinen gesperrt (`noindex`). Ohne Schlüssel liefert das Skript keine Daten.
Der Schlüssel wird per POST gesendet und steht nie in der Adresse. Ältere Zeilen enthalten das Datum als Text in der Sprache
des Gastes. Das Dashboard erkennt Deutsch (auch „Jänner“), Englisch, Niederländisch, Polnisch und Tschechisch und ergänzt fehlende Jahre.
