# Reel-Editor 2.83

## Neu in 2.83
- **„Text von KIRA“ zeigt jetzt direkt darunter, was passiert**, zum Beispiel „Gib zuerst ein Thema ein“, „KIRA schreibt …“ oder dass die Credits nicht reichen. Bisher stand die Meldung ganz unten neben „Reel vorbereiten“ und wurde übersehen.
- **Übernahme aus „Content erstellen“:** Beim Reel-Skript gibt es dort den Knopf „🎞️ Als B-Roll-Reel umsetzen“. Er öffnet hier die Text-Tafel mit Kopfzeile, Einblendungen, Kernsatz, Caption und Hashtags. Dazu gehören Worker 2 und der Kern aus Paket 73.

Einspielen wie bei 2.82: alle Dateien in GitHub ins Repository `creator-studio-reels` hochladen.

---

# (Vorher) Reel-Editor 2.82: Text-Tafel, Test-Serie, Probe-Reels und Musikbibliothek

## Was neu ist

### 📋 Text-Tafel (neue Art beim „Text-Reel mit B-Roll“)
Neben „Gedankenstrom“ und „Ein Satz“ gibt es jetzt **„Text-Tafel“**, so wie bei Katja:
- **Kopfzeile** oben auf einem hellen Band, z. B. „WAS COACHINNEN OHNE KUNDINNEN HEIMLICH DENKEN:“
- **Liste** mit bis zu 6 Punkten als weiße Pillen, wahlweise mit ×, • oder 1. 2. 3. davor
- **Kernsatz** unten im Farbkasten, z. B. „Dir fehlt kein Talent. Dir fehlt ein System.“
- Alles steht das ganze Reel über fest im Bild, darunter läuft ein B-Roll-Clip.
- Die Farben kommen automatisch aus „Meine Brand → Dein Look“ und lassen sich ändern.
- **KIRA schreibt den Text** auf Wunsch: Kopfzeile, Liste, Kernsatz und Caption mit Frage zum Mitmachen.
- Kosten: **8 Credits** pro Text-Tafel-Reel. Wer einen anderen Preis möchte, legt in Supabase in `action_costs` die Aktion `tafel_reel` an.

### 🧪 Test-Serie
- Haken bei **„Test-Serie“** setzen, Thema eingeben, **„6 Varianten von KIRA“** klicken.
- KIRA schreibt 6 Varianten mit unterschiedlichen Einstiegen: Frage, Provokation, Zahl, Gedanken der Zielgruppe, typischer Fehler, Wende. Die Varianten unterscheiden sich deutlich, damit Instagram sie nicht als denselben Inhalt einstuft.
- Jede Variante ist als Karte **direkt bearbeitbar**: Kopfzeile, Liste, Kernsatz, Caption. Mit dem Haken lässt sich eine Variante abwählen.
- Bis zu 6 Videos wählen. Variante 1 bekommt Video 1, Variante 2 Video 2 usw. Bei weniger Videos wiederholen sie sich.
- **„Test-Serie erstellen“** legt alle Varianten auf einmal an.

### 📅 Als Probe-Reels einplanen
- Unter der Test-Serie erscheint **„Test-Serie einplanen“**: Konto wählen, erstes Reel, Abstand (1 bis 4 Stunden), Haken „Als Probe-Reels posten“.
- **„Alle fertig erstellen und einplanen“** erstellt die Reels fertig und plant sie über den Tag verteilt ein. Bitte die Seite dabei offen lassen, das dauert je Reel ein paar Minuten.
- **Probe-Reels** sieht Instagram zuerst nur Nicht-Followern. Läuft eins gut, teilt Instagram es automatisch mit den Followern. Das geht nur bei Instagram-Konten, für die Instagram Probe-Reels freigeschaltet hat.
- Auch beim normalen Veröffentlichen eines einzelnen Reels gibt es jetzt den Haken **„Als Probe-Reel posten“**.

### 🎼 KIRA-Musikbibliothek
- Im Text-Reel gibt es unter Musik jetzt die **KIRA-Musikbibliothek**: lizenzfreie Stücke zum Anhören und Anklicken, sortiert nach Ruhig, Beat-Einstieg, Motivierend, Lofi, Feierlich. Bei jedem Stück steht „mit Gesang“ oder „ohne Gesang“.
- **Nur du als Admin** siehst darunter den Bereich zum Hochladen: Kategorie wählen, „mit Gesang“ nur anhaken, wenn gesungen wird, Dateien hochladen. Die Stücke stehen sofort allen Kundinnen zur Verfügung. Mit ✕ löschst du ein Stück für alle.
- Die eigene Musiksammlung jeder Kundin bleibt wie bisher.
- Bitte nur Musik hochladen, die du für die Nutzung in Social-Media-Videos weitergeben darfst.

## Geänderte Dateien
`index.js`, `render.cjs`, `ui.js` und diese Anleitung. Alle anderen Dateien sind unverändert. Du kannst aber wie gewohnt alle ersetzen.

**Dazu gehört der Kern aus Paket 70** (`worker-1-studio-kern.js`): Er reicht die Probe-Reel-Einstellung an Outstand weiter. Ohne ihn werden die Reels als normale Reels gepostet.

## Einspielen
1. In GitHub das Repository `creator-studio-reels` öffnen.
2. **Alle Dateien aus diesem Paket hochladen** und die vorhandenen ersetzen: „Add file → Upload files“, alles hineinziehen, „Commit changes“.
3. Der Deploy startet von selbst. Er dauert wegen des Container-Baus zwei bis drei Minuten.
4. In Supabase musst du nichts ändern.
5. Prüfen:
   - Reels erstellen → „Text-Reel mit B-Roll“ → „📋 Text-Tafel“ wählen.
   - Thema eingeben, „Text von KIRA“, ein Video wählen, erstellen.
   - Dann mit Haken „Test-Serie“ einmal 6 Varianten erstellen und einplanen.
   - Als Admin unter Musik ein, zwei Stücke in die Bibliothek laden.
