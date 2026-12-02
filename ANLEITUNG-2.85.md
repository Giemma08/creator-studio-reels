# Reel-Editor 2.85

## Neu in 2.85
- **B-Roll aus dem Content Flow:** Wählst du im Reel-Skript „🌿 B-Roll“, öffnet sich hier die Text-Tafel mit Kopfzeile, Liste, Kernsatz und Caption aus deinem Skript. Hast du mehrere Hook-Varianten, ist die Test-Serie schon angehakt: jede Variante mit einem anderen Hook als Kopfzeile.
- **Test-Serie einplanen mit Kommentar-Automation:** Stichwort und Freebie aus dem Launch Studio gelten für alle Varianten.

## Neu in 2.84
- **Skript aus dem Content Flow:** „🎬 Video aufnehmen und im Reel-Editor schneiden“ öffnet den Reel-Editor mit deinem Skript. Oben steht die Karte „Dein Skript“ mit Teleprompter. Nach dem Hochladen setzt KIRA Hook 1 als Überschrift, die Einblendungen, Zooms aus der Regie und die Caption.
- **📱 Teleprompter:** großer Text auf Schwarz, Start/Pause (auch Leertaste oder Tippen), Tempo, Schriftgröße, Regie ein/aus, Spiegeln.
- **🧪 Test-Reels mit anderen Hooks:** Ist ein Reel fertig, steht unter „Veröffentlichen“ die neue Karte. Die Hooks aus dem Skript sind schon eingetragen und lassen sich ändern. KIRA legt pro Hook ein eigenes Reel an (gleiches Video, gleiche Bearbeitung, andere Überschrift), erstellt alle und plant sie im gewählten Abstand als Probe-Reels ein. Das Video wird dafür nicht nochmal hochgeladen. Bitte die Seite offen lassen, bis alles eingeplant ist. Wird sie zwischendurch geschlossen, steht dort „Einplanen fortsetzen“.
- **💬 Kommentar-Automation mit Freebie** beim Veröffentlichen eines Reels und bei den Test-Reels: Stichwort, Freebie aus dem Launch Studio (mit Anmeldeseite oder direkt), eigener Link, Nachrichten. Die Eingaben bleiben auch nach F5 erhalten.
- **📱 Als Story posten:** Ein fertiges Video geht als Instagram- oder Facebook-Story raus (ohne Text, Videos bis 60 Sekunden). Die Automation reagiert dann auf Antworten mit dem Stichwort.
- Ein Zeitpunkt in der Vergangenheit wird nicht mehr angenommen.

## Kosten
Die Test-Reel-Varianten kosten derzeit keine extra Credits. Wenn du einen Preis möchtest: In Supabase in `action_costs` die Aktion `reel_variante` mit den Credits pro Variante anlegen.

## Einspielen
1. In GitHub das Repository `creator-studio-reels` öffnen.
2. Alle Dateien aus diesem Paket hochladen und ersetzen („Add file → Upload files“, „Commit changes“). Geändert sind nur `index.js`, `ui.js` und diese Anleitung.
3. Der Deploy dauert zwei bis drei Minuten.
4. Dazu gehören aus Paket 113 auch Kern, Worker 2 und Worker 3.
