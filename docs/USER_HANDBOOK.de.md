# Plethora-Benutzerhandbuch

**Ihr vollständiger Leitfaden zur Beherrschung des inkrementellen Lesens und der räumlichen Wiederholung**

---

## Einführung

### Was ist Plethora?

Plethora ist eine leistungsstarke Lernanwendung, die zwei bewährte Techniken kombiniert:

**Inkrementelles Lesen** – Verarbeiten Sie große Informationsmengen im Laufe der Zeit in kleinen, überschaubaren Blöcken. Anstatt Artikel von Anfang bis Ende zu lesen, extrahieren Sie wichtige Punkte und bauen nach und nach Verständnis auf.

**Abgeteilte Wiederholungen** – Überprüfen Sie das Material in wissenschaftlich optimierten Abständen, um die Erinnerung zu maximieren. FSRS-7 sagt voraus, wann Sie etwas vergessen werden, und plant Überprüfungen rechtzeitig ein.

### Schlüsselkonzepte

- **Dokumente**: Quellmaterialien (PDFs, EPUBs, Artikel, Videos)
- **Auszüge**: Wichtige Punkte oder Abschnitte, die Sie aus Dokumenten extrahiert haben
- **Lernelemente**: Aus Auszügen erstellte Lernkarten oder Frage-und-Antwort-Karten
- **Warteschlange**: Zur Überprüfung geplante Elemente, sortiert nach Priorität
- **Bewertungen**: Sitzungen, in denen Sie Ihr Wissen aktiv abrufen und bewerten

---

## Erste Schritte

### Erster Start

Wenn Sie Plethora zum ersten Mal starten, sehen Sie das **Dashboard** (**Heute**), das nach sieben primären Lernzielen organisiert ist:

1. **Heute** („Dashboard“) – Ihr täglicher Lernbrief, personalisierter Sitzungsstarter, aktiver Sitzungsleiter und Weiterlesekarten
2. **Bibliothek** („Dokumente“) – Ihre Dokumente, Auszüge, Hörbücher, Bildregister und Importe
3. **Lernen** („Studienpläne“) – Strukturierte Studienpläne, geführte Lesesitzungen und Sprachenlernen
4. **Review** („Review“) – Lernkarten mit räumlicher Wiederholung, Lesewarteschlange und Scroll-Modus
5. **Entdecken** („RSS“) – Intelligente Feeds, Podcasts, Newsletter und der integrierte Webbrowser
6. **Wissen** („Knowledge Sphere“) – Wissensatlas, 2D-Netzwerkdiagramm, Dokument-Fragen und Antworten und NotebookLM
7. **Einblicke** („Learning Insights“) – Lerneinblicke, Kompetenzfortschritte und Analysen

### Heute Arbeitsbereich und personalisierte Lernsitzungen

Auf dem **Dashboard** ordnet **Lernen starten** eine Sitzung lokal ein und öffnet die erste Aktivität. Verwenden Sie **Sitzung anpassen**, um „Ausgewogen“, „Freie Erkundung“, „Speichererhaltung“, „Prüfungsvorbereitung“, „Vertieftes Lernen“ oder „Benutzerdefiniert“ auszuwählen. Das Sitzungsbudget deckt die gesamte Sitzung ab. Jede Aktivität hat ihre eigene Zuordnung, die Sie über **Sitzungsoptionen** anpassen können. Wenn eine Aktivität vorzeitig beendet wird, kann der verbleibende Plan die freigewordene Zeit nutzen.

- **Flexibel** hält empfohlene Zeiten bereit. Free Exploration verwendet standardmäßig „Flexibel“ und startet in Ihrer Prioritätswarteschlange.
- **Geführt** zeigt die verbleibende Zeit an. An einer Aktivitätsgrenze können Sie weitermachen, verlängern, pausieren oder zur nächsten Aktivität wechseln.
- **Streng** speichert den Fortschritt und geht an der Aktivitätsgrenze weiter. Wenn das Gesamtbudget aufgebraucht ist, speichert Strict die aktuelle Aktivität und zeigt die Sitzungszusammenfassung an.

Ein zeitgesteuerter Überprüfungsblock zählt die von Ihnen abgegebenen Bewertungen. An der Grenze kann eine Flugbewertung beendet werden und eine unbeantwortete Karte bleibt fällig. Der nächste inkrementelle Block kann je nach Verfügbarkeit Lesevorgänge, Extrakte oder Medien aus der Warteschlange enthalten. Das Lesen und die Wiedergabe werden an der gespeicherten Position der Quelle fortgesetzt. Starten Sie die Podcast- oder Hörbuchwiedergabe über den Player der Sitzung, um absichtliches Zuhören im Hintergrund zu zählen.

Die Sitzungsuhr zählt das sichtbare Lesen und Überprüfen bis zum Erreichen des Inaktivitätsschwellenwerts oder bis zur aktiven sitzungseigenen Wiedergabe. Ausgenommen sind Pausen, Pausen, Leerlaufzeiten und Ruhepausen des Systems. Die aktive Lernzeit wird auch über eigenständige Lernoberflächen hinweg verfolgt – einschließlich Dokumentenlesern, Video-, Podcast- und Hörbuch-Playern (mit 2-facher Videowiedergabeabdeckung und Unterstützung für Hintergrundaudio), Focus Timer und Auszugs- oder Lernkartenerstellung – und einheitlichen Lernereignissen zugeordnet werden, ohne dass Bewertungen im Rahmen einer geführten Sitzung doppelt gezählt werden. Verwenden Sie die kompakten Sitzungssteuerelemente auf anderen Registerkarten, um anstehende Arbeiten anzuhalten, zurückzukehren oder zu überprüfen.

Jede geführte Sitzung wird während der Ausführung lokal mit SQLite versehen, wodurch der Konfigurations-Snapshot der Sitzung (Voreinstellung, Profil und Zeitrichtlinie) in dem Zustand erhalten bleibt, wie er zum Zeitpunkt des Sitzungsstarts vorhanden war. Wenn die App unerwartet geschlossen wird, erkennt das Dashboard die unterbrochene Sitzung und bietet an, sie fortzusetzen, ohne zuvor aufgezeichnete Aktivitäten doppelt zu zählen. Wenn eine Sitzung endet, werden in der Abschlusszusammenfassung die gesamte aktive Lernzeit, die Pausendauer, die Anzahl der abgeschlossenen Aktivitäten, die überprüften Karten und die Ergebnisse pro Aktivität (z. B. *Abgeschlossenes Material*, *Erreichte Aktivitätszeit*, *Erreichte Sitzungszeit*, *Vom Lernenden beendet* oder *Übersprungen*) sowie die Aktionen **Sitzungsdetails anzeigen** und **Analysen anzeigen** angezeigt. Durch das Verwerfen der Zusammenfassung wird die Sitzung niemals aus Ihrem Verlauf gelöscht.

Die Standarddauer, Inaktivität und den Zeitpunkt pro Profil finden Sie unter **Einstellungen → Lernen → Geführte Lernsitzungen**. Verwenden Sie **Warum wird mir das angezeigt?** im Dashboard, um die lokale Empfehlung zu überprüfen. Lernziele und KI-Anbieter sind optional.

### Ersteinrichtung

1. **Wählen Sie ein Design** – Navigieren Sie zu Einstellungen → Erscheinungsbild → Design
   - 147 integrierte Themes verfügbar (26 moderne, 121 Legacy)
   - Probieren Sie „Modern Dark“ oder „Material You“ für einen modernen Look

2. **Überprüfungseinstellungen konfigurieren** – Einstellungen → Lernen → Algorithmus
   - **Algorithmus**: FSRS-7 (Produktionsplaner)
   - **Gewünschte Erinnerung**: 90 % (Standard) – legt fest, wie gut Sie sich erinnern möchten
   - **Lernen pro Tag**: 20–50 Elemente empfohlen für Anfänger

3. **Kategorien einrichten** – Einstellungen → Kategorien
   - Erstellen Sie Kategorien für verschiedene Themen (z. B. „Programmierung“, „Wissenschaft“, „Sprachen“)
   - Mithilfe von Kategorien können Sie Ihre Lernmaterialien organisieren und filtern

### Ihr erstes Dokument

Lassen Sie uns Ihr erstes Dokument importieren:

1. Klicken Sie in der Seitenleiste auf **Dokumente**
2. Klicken Sie auf die Schaltfläche **Importieren** (oben rechts).
3. Wählen Sie Ihre Importmethode:
   - **Lokale Datei**: Wählen Sie eine PDF-, EPUB- oder Textdatei aus
   - **URL**: Fügen Sie eine beliebige Web-URL ein
   - **Arxiv**: Fügen Sie eine ID oder URL einer Forschungsarbeit ein
4. Warten Sie auf die Bearbeitung
   - Wenn die automatische Segmentierung in den Einstellungen aktiviert ist, wird das Dokument nach dem Import automatisch in Auszüge aufgeteilt

---

### Neuerungen im Reader und auf dem Desktop

- **Aus der Warteschlange lesen.** Mit der neuen Dokumentplanung gilt standardmäßig: **Alt+1** Später weiterlesen, **Alt+2** Vorerst überspringen, **Alt+3** Lesen abschließen, **Alt+4** Jetzt verfügbar, **Alt+5** Datum ändern. Die Tasten lassen sich unter **Einstellungen → Tastenkürzel** anpassen. Der Terminplan aktualisiert sich nach einer Leseaktion; Überspringen erzeugt keinen Termin. Lernkarten werden weiterhin separat bewertet.
- **Mit Kokoro vorlesen lassen.** Wählen Sie auf einem unterstützten Desktop unter **Einstellungen → Text-to-Speech** den Anbieter **Kokoro-82M (Local)**. Version 1.0 bietet 54 Stimmen. Hören Sie eine Stimme zur Probe an und starten Sie das Vorlesen im Reader. Plethora nutzt die gespeicherte Stimme beim Start der Wiedergabe, nicht schon beim Öffnen des Dokuments.
- **Die Browser-Version gezielt nutzen.** Desktop und Browser haben unterschiedliche Funktionen. Wenn die installierte Browser-App keine Dateien oder geteilten Inhalte öffnet, wählen Sie die lokale Datei über den Dateidialog. Lässt sich eine Webseite im Browser nicht abrufen, versuchen Sie es mit einer lokalen Kopie. Experimentelle Browser-Funktionen und native Werkzeuge sind nicht in jeder Version verfügbar.

---

## Dokumentenmanagement

### Formate importieren

| Formatieren | Beschreibung | Anwendungsfall |
|--------|-------------|----------|
| **PDF** | Tragbares Dokumentformat | Forschungsarbeiten, E-Books, Dokumentation |
| **EPUB** | Elektronische Veröffentlichung | Bücher, Artikel mit umfließendem Text |
| **Abschlag** | „.md“-Dateien | Technische Dokumentation, Hinweise |
| **HTML** | Webseiten | Artikel, Blogbeiträge |
| **Anki (.apkg)** | Anki-Deck-Paket | Von Anki migrieren |
| Ältere Lern-Apps | ZIP-Exporte | Von kompatiblen inkrementellen Lernsammlungen migrieren |
| **JSON (.json)** | Flashcard-Deck-Dateien | Decks mit Planungsdaten importieren |
| **URL** | Beliebiger Weblink | Online-Artikel, Blogs |
| **Arxiv** | Wissenschaftliche Arbeiten | Forschungsliteratur |
| **Screenshot** | Screenshot | Schnelle Aufnahmen aus jeder App |

### Dokumente importieren

#### Methode 1: Lokale Dateien

1. Klicken Sie auf **Dokumente** → **Importieren**
2. Wählen Sie **Lokale Datei**
3. Navigieren Sie zu Ihrer Datei und wählen Sie sie aus
4. Plethora wird:
   - Textinhalt extrahieren
   - Berechnen Sie die Lesezeit und die Wortzahl
   - Metadaten extrahieren (Titel, Autor usw.)
   - Wenn die automatische Segmentierung aktiviert ist (Einstellungen → Dokumente → Beim Import automatisch verarbeiten), wird das Dokument automatisch in Auszüge aufgeteilt

#### Methode 2: URL-Import

1. Kopieren Sie eine beliebige Web-URL
2. Klicken Sie auf **Dokumente** → **Importieren** → **URL**
3. Fügen Sie die URL ein
4. Klicken Sie auf **Importieren**
5. Plethora ruft den Inhalt ab und verarbeitet ihn

**Unterstützte Websites:**
- Nachrichtenartikel (die meisten großen Websites)
- Blogbeiträge
- Dokumentationsseiten
- Medium, Substack usw.

#### Methode 3: Arxiv-Papiere

1. Finden Sie einen Arxiv-Artikel (z. B. „https://arxiv.org/abs/2301.07041“)
2. Kopieren Sie die URL oder Papier-ID („2301.07041“).
3. Klicken Sie auf **Dokumente** → **Importieren** → **Arxiv**
4. Fügen Sie die URL oder ID ein
5. Zahlreiche Downloads:
   - Vollständiges PDF
   - Zusammenfassung
   - Autoren
   - Veröffentlichungsdatum
   - Referenzen

#### Methode 4: JSON-Deck-Import

Importieren Sie Karteikartenstapel aus JSON-Dateien, die Planungsdaten (Intervalle, Leichtigkeitsfaktoren, Überprüfungsverlauf) enthalten.

**Importieren über die Dateiauswahl:**

1. Klicken Sie auf **Dokumente** → **Importieren** → **JSON**
2. Wählen Sie Ihre „.json“-Deck-Datei aus
3. Plethora erstellt ein Deckdokument und importiert alle Karten, wobei Folgendes erhalten bleibt:
   - Terminplanung (Intervalle, Erleichterungsfaktoren, Fälligkeitstermine)
   - Überprüfungsverlauf (Wiederholungen, Ausfälle, Aufbewahrungsrate)
   - Kartenstatus (neu, überprüft oder gesperrt)

**Importieren per Drag and Drop:**

Ziehen Sie eine „.json“-Datei direkt in das App-Fenster. Wenn die Datei dem erwarteten Deckformat entspricht, wird sie automatisch importiert.

**JSON-Deckformat:**

Die Datei sollte ein flaches Objekt sein, das den Fragetext den Kartendaten zuordnet:

„json
{
  „Was ist das Kraftwerk der Zelle?“: {
    „Antwort“: „Die Mitochondrien.“,
    „Fachgebiet“: „Biologie“,
    „deck_name“: „Zellbiologie“,
    „ease_factor“: 2,6,
    „interval_days“: 7,
    „Wiederholungen“: 3,
    „due_at“: „2026-04-20T12:00:00Z“
  }
}
„

**Hinweise:**
- Jede „.json“-Datei erstellt ein Deck. Der Deckname stammt aus dem Feld „deck_name“.
- Importierte Karten verwenden standardmäßig den Plethora Classic-Algorithmus. Sie können den Algorithmus nach dem Import wechseln.
- Wenn Sie dieselbe Datei zweimal löschen, entstehen keine Duplikate – vorhandene Karten werden übersprungen.
- Karten mit der Markierung „known_pile: true“ werden als gesperrt importiert.

#### Ingestion Airlock & Chapter/H2 Pre-Chunking

Wenn Sie eingehende Browser-Clips oder lange Dokumente in **Überprüfung erforderlich** bereitstellen, klicken Sie auf **Airlock Triage**, um Material weiterzuleiten, bevor es Ihre aktive Warteschlange überflutet:
- **`[1]` Aktiver Kurs mit hoher Priorität (`P10`)**: Sofortige Warteschlange für dringendes Lernen.
- **`[2]` Evergreen Low-Priority (`P65`)**: Plant die Aufnahme in die normale inkrementelle Aufnahme ein.
- **`[3]` Nur-Referenz-Tresor (`P95`, archiviert)**: Speichert als Referenz/Suche, ohne in die fällige SRS-Warteschlange einzutreten.
- **`[C]` Pre-Chunk nach Kapitel / H2-Überschriften**: Teilt Markdown- (`## ` / `# `) oder HTML-Dokumente (`<h2>` / `<h1>`) in geordnete untergeordnete Abschnitte auf, die die ausgewählte Ebenenpriorität erben.

**Beispiel:** Beim Importieren eines Markdown-Artikels mit drei Abschnitten („## Consensus Basics“, „## Leader Election“, „## Log Replication“) mit aktivierter Option „Pre-Chunk by Chapter / H2 Headings“ und Drücken von „1“ werden drei betitelte Abschnitte mit der Priorität 10 erstellt.

### Dokumentbetrachter

Öffnen Sie nach dem Import ein beliebiges Dokument, um darauf zuzugreifen:

**Viewer-Funktionen:**
- **Seitennavigation**: Scrollen Sie durch Seiten/Abschnitte
- **Zoom**: Textgröße anpassen
- **Vollbild**: Ablenkungsfreies Lesen
- **Suchen**: Text im Dokument suchen
- **Inhaltsverzeichnis**: Zu Abschnitten springen (falls verfügbar)

**Anmerkungstools:**
1. **Text hervorheben**: Text auswählen → Hervorhebungsfarbe auswählen
   - Gelb: Wichtige Konzepte
   - Grün: Beispiele
   - Blau: Definitionen
   - Rot: Kritische Punkte
   - Lila: Verwandte Themen

2. **Extrakt erstellen**: Text auswählen → Klicken Sie auf die Schaltfläche „Extrahieren“.
   - Der Extrakt wird auf der Registerkarte „Extrakte“ angezeigt
   - Kann später in eine Karteikarte umgewandelt werden

3. **Notiz hinzufügen**: Text auswählen → Klicken Sie auf die Schaltfläche „Notiz“.
   - Hängen Sie Ihre Gedanken/Notizen an
   - Notizen erscheinen mit Auszügen

4. **Angedockter Split Q&A / Lückentext-Ersteller („Strg/Befehl + Umschalt + Q“)**:
   - Öffnet Fragen und Antworten oder die Erstellung von Lückentexten Seite an Seite mit dem Leser, anstatt die Passage zu blockieren.
   - Verwenden Sie **Auswahl in Frage einfügen** oder **Auswahl in Antwort einfügen**, um hervorgehobenen Text direkt in das aktive Feld zu ziehen.

5. **Priority Inheritance Chip & Chained Cloze (`C`)**:
   - Die Auswahlleiste zeigt die geerbte Priorität des Dokuments an („P<N>“). Halten Sie „Shift“ gedrückt und scrollen Sie über den Chip („Shift+Wheel“), um die Priorität um ±5 % zu verschieben.
   - Nach dem Erstellen eines Inline-Extrakts passt „ArrowUp“ / „ArrowDown“ seine Priorität für 4 Sekunden an.
   - Klicken Sie auf **[C] Lückentext**, um mit einem Tastendruck eine verkettete Lückentextkarte zu erstellen, ohne das Lesegerät zu verlassen.

6. **Auswahlverankerter sokratischer Spielraum („Strg/Befehl + J“) und elegante KI-Fallbacks**:
   - Markieren Sie eine Passage und drücken Sie „Strg/Befehl + J“ (oder klicken Sie auf **⌘J Socratic**), um einen Inline-KI-Thread zu öffnen, der mit Ihrem Zitat verknüpft ist.
   - Klicken Sie auf **Erklärung in Extrakt konvertieren** oder **In Flashcard konvertieren**, um jede KI-Erklärung mit einem Klick zu speichern.
   - Wenn Ihr lokaler oder Remote-LLM offline ist oder eine Zeitüberschreitung auftritt, behält **Graceful AI Fallback** Ihr Angebot und Ihre Eingabeaufforderung bei und bietet **Fallback auf manuelle Extraktion** oder **Wiederholen mit kleinerem Kontext (50 %)** an.

7. **Breakout-Ansicht für Tabelle, Mathematik und Code**:
   - Bewegen Sie den Mauszeiger über einen breiten „<table>“, eine „.katex-display“-Gleichung oder einen „<pre><code>“-Block oder fokussieren Sie ihn (in Markdown, EPUB oder Extracts) und klicken Sie auf **Breakout-Ansicht**, um ein isoliertes „0,5x–3,0x“-Schwenk- und Zoom-Modal zu öffnen („+“, „-“, „0“ zum Zurücksetzen, „Esc“ zum Schließen).

8. **U-Bahn-Minikarte**:
   - Schalten Sie **Subway Map** in der Seitenleiste „Auszüge“ ein, um Dokumentabschnitte und Auszüge farbcodiert nach Beherrschungsstatus anzuzeigen.

### Dokumentenorganisation

**Kategorien:**
- Ordnen Sie jedes Dokument einer Kategorie zu
- Filtern Sie Dokumente nach Kategorie
- Kategorien werden an Extrakte und Karten vererbt

**Tags:**
- Fügen Sie benutzerdefinierte Tags zu Dokumenten hinzu
- Verwenden Sie Tags für die kategorieübergreifende Organisation
- Beispiele: „#dringend“, „#Forschung“, „#Tutorial“.

**Suche:**
- Volltextsuche in allen Dokumenten
- Filtern Sie nach Kategorie, Tags und Datumsbereich
- Sortieren Sie nach Titel, Datum und Wortanzahl

---

## Das lernende System

### FSRS-7 verstehen

**FSRS-7** (Free Spaced Repetition Scheduler, Version 7) ist Plethoras Lernkartenplaner für die Produktion. Es erweitert frühere FSRS-Versionen um ein **Dual-Trace**-Speichermodell:

1. **Dual-Trace-Speicherstatus**: Jede Karte verfolgt zwei Stabilitätskurven – eine **langsame Spur** („Stabilität“) für die Beibehaltung über einen langen Zeitraum und eine **schnelle Spur** („Stabilität_schnell“) für die Abrufdynamik über einen kurzen Horizont. **Rückholbarkeit** wird aus einer Mischung beider Spuren berechnet, nicht aus einem einzelnen Stabilitätswert allein.
2. **Bruchzahl der verstrichenen Zeit**: Lücken am selben Tag und an mehreren Tagen zwischen Bewertungen werden präzise modelliert (nicht auf ganze Tage gerundet), sodass Intervalle nach kurzen Lücken genauer sind.
3. **34-Parameter-Modell**: Verwendet den FSRS-7-Gewichtungsvektor; Der persönliche Optimierer kann diese an Ihren Bewertungsverlauf anpassen, wenn Sie über genügend Daten verfügen.
4. **Vier-Tasten-Bewertungen**: Wieder / Schwer / Gut / Leicht (Bewertungen 1–4) mit Vorschauintervallen für jede Auswahl.

**Wichtige Kennzahlen:**
- **Stabilität** (langsamer Trace): Langzeitgedächtnisstärke (höher = stabiler)
- **Stabilität (schnell)** (schneller Trace): Rückrufdynamik mit kurzem Horizont gepaart mit dem langsamen Trace
- **Schwierigkeit**: Wie schwer der Gegenstand für Sie ist (Skala 1–10)
- **Abrufbarkeit**: Aktuelle Rückrufwahrscheinlichkeit (0–100 %), abgeleitet aus dem Dual-Trace-Modell

### SM-18 verstehen

**SM-18** ist der Planer der vorherigen Generation in der Familie. Es stellt eine bedeutende Weiterentwicklung gegenüber SM-2 dar und führt die Modellierung der Speicherstabilität und einen datengesteuerten Ansatz zur Intervallberechnung ein.

SM-18:

1. **Modelle, die exponentiell vergessen: Verwendet die Formel „R = 0,9^(t/S)“, um die Wiederauffindbarkeit zu berechnen – die Wahrscheinlichkeit, dass Sie sich an einen Gegenstand zum Zeitpunkt „t“ angesichts seiner Stabilität „S“ erinnern
2. **Verfolgt den Schwierigkeitsgrad unabhängig**: Behält einen Schwierigkeitswert „D ∈ [0, 1]“ für jedes Element bei, der mithilfe einer Formel für den nachlaufenden Durchschnitt aktualisiert wird, die mit jeder Wiederholung reaktionsfähiger wird
3. **Verwendet eine 3D-SInc-Matrix**: Sucht den Stabilitätserhöhungsfaktor aus einer 21×21×21-Matrix nach, indiziert nach gruppierter Schwierigkeit, Stabilität und Wiederauffindbarkeit – das ist der Kern der Intelligenz von SM-18
4. **Geht mit Fehlern elegant um**: Reduziert bei einem Fehler die Stabilität um den Faktor 0,87 (weiter dividiert durch die kumulierten Fehler) und setzt den Wiederholungszähler zurück, behält aber die Schwierigkeitsschätzung bei
5. **Berechnet Intervalle aus der Stabilität**: Leitet das nächste Überprüfungsintervall aus dem gewünschten Aufbewahrungsziel ab: „Intervall = S × ln(1-FI) / ln(0,9)“.

**Wichtige Kennzahlen:**
- **Stabilität (S)**: Wie lange eine Erinnerung bestehen bleibt, bevor sie verfällt (gemessen in Tagen)
- **Schwierigkeitsgrad (D)**: Ein Wert von 0 (am einfachsten) bis 1 (am schwierigsten), aktualisiert durch Trailing-Average-Blending nach jeder Überprüfung
- **Wiederauffindbarkeit (R)**: Aktuelle Rückrufwahrscheinlichkeit, berechnet als „0,9^(verstrichen/S)“.
- **SInc**: Der aus der Matrix mit 9.261 Einträgen ermittelte Stabilitätssteigerungsfaktor – wie stark die Stabilität nach jeder erfolgreichen Überprüfung zunimmt
- **Fehler**: Anzahl der Fehler, die die zukünftige Stabilität bei nachfolgenden Fehlern beeinträchtigen

### SM-20 und die Algorithmen-Arena verstehen

Die **SM-20**-Option von Plethora ist eine **Algorithmen-Arena** – eine unabhängige Ensemble-Implementierung, die auf jeder Karteikarte **fünf** Algorithmen mit räumlicher Wiederholung parallel ausführt und ihre Vorhersagen in einem Zeitplan zusammenfasst (im Gegensatz zu einem reinen Single-Kernel-SM-20-Modus). Die fünf Konkurrenten mit den Standardmischungsgewichten, bei denen sie beginnen:

| Steckplatz | Modell | Standardgewicht | Wie lernt man? |
|------|-------|---------------:|-------------|
| 1 | **SM-2** | 6% | Behoben |
| 2 | **SM-15** | 14 % | Kontinuierlich, bei jeder Bewertung |
| 3 | **SM-19** | 45 % | Kontinuierlich, bei jeder Bewertung |
| 4 | **SM-20** (der 35-Parameter-„M4“-Vergessenskurven-Kernel) | 25 % | Bei Bedarf über die Schaltfläche „Optimieren“ |
| 5 | **FSRS** | 10 % | Bei Bedarf über die Schaltfläche „Optimieren“ |

**So funktioniert die Mischung.** Jedes Modell erstellt unabhängig eine Stabilitätsschätzung für die Karte; Die Arena nimmt einen gewichteten Durchschnitt und leitet daraus das nächste Intervall ab. Die Gewichte sind nicht festgelegt – sie passen sich Ihnen an. Jedes Mal, wenn Sie eine Karte überprüfen, deren vorherige Überprüfung mindestens einen Tag zurückliegt, vergleicht die Arena die *vorherige* Vorhersage jedes Modells mit dem, was tatsächlich passiert ist (Sie haben sich daran erinnert oder vergessen) und verschiebt die Gewichtungen in Richtung derjenigen Modelle, die Sie am besten vorhergesagt haben. Kein Modell wird jemals vollständig eliminiert, sodass sich ein langsamer Starter erholen kann.

**Zwei Möglichkeiten, wie es lernt:**

1. **Automatisch bei jeder Überprüfung** – der SM-15-Optimierer und die SM-19-Matrizen werden sofort aktualisiert und die Mischungsgewichte verschieben sich. Dies beginnt mit Ihrer allerersten Bewertung. Sie können es sich unter „Einstellungen“ → „Lernen“ ansehen: Das Feld „Arena-Gewichtungen“ zeigt den aktuellen Prozentsatz jedes Modells und, sobald Sie genügend Bewertungen erhalten haben, eine **R-Metrik** (wie viel besser die gemischte Vorhersage abschneidet als SM-19 allein).
2. **Bei Bedarf, wenn Sie auf „Optimieren“ klicken – zwei der fünf Konkurrenten (der SM-20-Kernel und FSRS) können an Ihren persönlichen Bewertungsverlauf angepasst werden. Diese Anpassungen werden durch eine Mindestdatenmenge (ungefähr mehrere Hundert Bewertungen im Abstand von einem Tag) und eine ausgehaltene Validierungsprüfung gesteuert: Eine Anpassung wird nur dann akzeptiert, wenn sie die ausgelieferten Standardwerte für Bewertungen, die die Anpassung nicht gesehen hat, tatsächlich übertrifft. Bis dahin melden die Schaltflächen „Optimieren“ „Noch nicht genügend Überprüfungsverlauf“ und diese beiden Modelle verwenden weiterhin ihre Standardparameter.

**Warum es möglicherweise heißt, dass das Training noch nicht begonnen hat.** Nur Bewertungen, die mindestens **einen Tag auseinander liegen**, tragen ein Signal – erste Bewertungen und erneute Bewertungen am selben Tag sagen der Arena nichts (jedes Modell sagt richtig voraus, dass Sie sich daran erinnern werden), daher zählen sie nicht zur Gesamtpunktzahl. Wenn Sie nur eine Handvoll Karten haben, müssen Sie damit rechnen, dass die Arena-Gewichte in der Nähe ihrer Standardwerte bleiben und die R-Metrik ausgeblendet bleibt, bis diese Karten in Tagesintervallen zurückkommen. Dies ist zu erwarten und kein Fehler.

**Wichtige Kennzahlen:**
- **Stabilität (S)**: Die Schätzung jedes Modells, wie lange der Speicher bestehen bleibt (Tage); Die Arena vereint diese.
- **Schwierigkeit (D)**: Die Item-Schwierigkeitsschätzung jedes Modells.
- **Arena-Gewichte**: Die Live-Mischungsprozentsätze pro Modell, angezeigt in den Lerneinstellungen.
- **R-Metrik**: Relative Verbesserung der Mischung gegenüber SM-19 allein, berechnet über einen abnehmenden Zeitraum Ihrer Bewertungen.

**Wie sich SM-20 (Algorithm Arena) von FSRS-7 unterscheidet:**
- FSRS-7 ist der einzige Produktionsplaner und die einzige Option, die in den Lerneinstellungen angezeigt wird.
- SM-20 (Algorithm Arena) ist ein älteres experimentelles Ensemble, das fünf Algorithmen gegeneinander antreten lässt und Ihre eigenen Daten die Mischung auswählen lässt (während der reine SM-20-Modus nur den M4-Kernel direkt ausführt). Es verbleibt zu Forschungszwecken in der Codebasis, wird jedoch vor der Scheduler-Auswahl ausgeblendet.

#### Auswahl eines Speicherhorizonts nach einer SM-20-Rezension

Wählen Sie unter **Einstellungen → Lernen → Algorithmus-Arena → Nach jeder Bewertung** aus, wie viele Planungsdetails Sie wünschen:

- **Den Fluss beibehalten (empfohlen)** legt die gewichtete Auswahl von Arena sofort fest und geht zur nächsten Karte über. Dies ist die Standardeinstellung.
- **Show the Arena** pausiert nach einer berechtigten Bewertung und öffnet den **Memory Horizon**, wobei Ihre Antwort weiterhin sichtbar ist, während die fünf Modelle anzeigen, wo sie die nächste Bewertung platzieren würden.

Die gleiche kompakte Auswahl erscheint unterhalb der sechs SM-20-Bewertungssteuerungen, sodass die nächste Bewertung einen anderen Modus verwenden kann, ohne die Rezension zu verlassen. In beiden Modi werden dieselben fünf Sammlungsmodelle ausgeführt und trainiert. Diese Einstellung ändert sich nur unabhängig davon, ob Sie die endgültige Intervallauswahl treffen. Der Entscheidungsschritt bleibt auf normale SM-20-Lernkartenüberprüfungen beschränkt; Das Lesen von Dokumenten, der Cram-Modus, andere Algorithmen und der **Pure SM-20 Mode** behalten ihren bestehenden direkten Planungsablauf bei.

- **Arena Pick** ist standardmäßig ausgewählt. Es handelt sich um die gewichtete Empfehlung und ist in der Regel die beste Wahl, wenn die Arena entscheiden soll.
- Mit **SM-2, SM-15, SM-19, SM-20 und FSRS** können Sie sich für diesen Test bewusst an den genauen Vorschlag eines Modells halten. Die Wahl eines solchen Modells verleiht diesem Modell kein zusätzliches Stimmgewicht; Zukünftige Gewichte lernen weiterhin nur aus der Vorhersagegenauigkeit.
- **Benutzerdefiniert** akzeptiert einen Betrag und eine Einheit oder eine Position auf der logarithmischen Zeitlinse. Die angezeigten Grenzen schützen vor ungültigen Zeitplänen und das genaue Fälligkeitsdatum wird aktualisiert, bevor Sie es bestätigen.
- **Warum dieses Intervall** die Vorschläge, aktuellen Gewichte und das Arena-Sortiment erweitert. Der Bereich ist das von den fünf Modellen vorgeschlagene früheste bis späteste Intervall, kein Unsicherheits- oder Konfidenzintervall.

Es wird nichts festgeschrieben, bis Sie auf **Planen für …** klicken. Wenn die Vorschau veraltet ist oder das Speichern fehlschlägt, bleibt die Karte erhalten, wobei Ihre Note und Auswahl erhalten bleiben, sodass Sie es sicher noch einmal versuchen können. **Zurück zur Bewertung** verwirft die ausstehende Note und lässt Sie erneut wählen.

Tastatursteuerung bei geöffnetem Memory Horizon:

| Schlüssel | Aktion |
|-----|--------|
| `←` / `→` | Vorschläge in zeitlicher Reihenfolge erkunden |
| `1`–`5` | Wählen Sie SM-2, SM-15, SM-19, SM-20 oder FSRS |
| „A“ | Wählen Sie Arena-Auswahl |
| „M“ | Wählen Sie Benutzerdefiniert |
| „Enter“ oder „Leertaste“ | Bestätigen Sie den angezeigten Zeitplan |
| „Flucht“ | Zurück zur Bewertung |

Bei der freihändigen Audioüberprüfung bestätigt Plethora automatisch die Arena-Auswahl, sodass die Wiedergabe fortgesetzt werden kann, selbst wenn **Arena anzeigen** für die visuelle Überprüfung ausgewählt ist. Die Überprüfung bleibt wiederherstellbar, wenn die automatische Übergabe fehlschlägt.

### Dokumentleseplan (inkrementelles Lesen)

Die Lesefortsetzung plant, wann ein ganzes Dokument wieder in die Lesewarteschlange aufgenommen werden kann. Es handelt sich um eine Kalender- und Prioritätsrichtlinie, nicht um ein Speichermodell. Der von Ihnen gewählte Lernplaner verwaltet weiterhin Lernkarten und unabhängig bewertete Auszüge. Wenn Sie mit dem Lesen aufhören, gibt es keine Dokumentrückrufnote, kein FSRS-Stabilitätsupdate oder kein Lernkartentraining.

Wenn die Upgrade-Schaltfläche verfügbar ist, öffnen Sie **Warteschlange → Lesewarteschlange** und wählen Sie **Dokumentplanung aktualisieren**. Bestätigen Sie die lokale Sicherung und öffnen Sie dann eine neue Lesesitzung. Bibliotheken, die nicht aktualisiert wurden, zeigen möglicherweise weiterhin die alten Dokumentbewertungen an. Öffnen Sie nach dem Upgrade **Warteschlange → Zeitplan**, um gespeicherte Lesedaten anzuzeigen. Nach einer Leseentscheidung ist kein Neustart erforderlich.

#### Was die Aktionen des Lesers bewirken

- **Später weiterlesen**: Speichert Ihre Leseposition, sofern die Leseansicht sie erfassen kann, und markiert das Dokument zum Weiterlesen. Ein bereits eingetragener künftiger Lesetermin bleibt bestehen. Andernfalls gilt der Beginn des nächsten Tages in der aktuellen Zeitzone, nicht 24 Stunden nach dem Klick. Wiederholtes Weiterlesen verlängert das Intervall nicht automatisch.
- **Vorerst überspringen**: Das gespeicherte Datum und die Priorität bleiben unverändert. Die Markierung zum Weiterlesen wird entfernt, und bis zum Beginn des nächsten Tages wird das Dokument nicht automatisch vorgeschlagen. Bis zum Beginn des siebten Tages nach der Aktion wird es bei der Auswahl nach Priorität zurückgestellt. In der fairen Reihenfolge kann es früher erscheinen. Im Zeitplan entsteht kein neuer Termin.
- **Datum ändern**: Ersetzt das Datum, hebt sowohl die Sperre durch Überspringen als auch die vorübergehende Zurückstellung auf und markiert das Dokument zum Weiterlesen. Wählbar sind heute, morgen, in drei oder sieben Tagen oder, wenn angeboten, ein eigenes Datum. Heute hebt einen künftigen Termin sofort auf. Vergangene Daten sind nicht zulässig.
- **Fertig gelesen** / **Lesestatus wiederherstellen**: Behalten Sie das Dokument in Ihrer Bibliothek, schließen Sie es jedoch von automatischen Leseangeboten aus. Durch das Wiederherstellen des Lesevorgangs wird die Markierung „Fertig“ gelöscht, ohne dass das vorhandene Datum oder der Fortsetzungsstatus gelöscht wird.

#### Berechtigung, Zeitzonen und Priorität

Ein Dokument muss aktiv, in seinem Umfang und verfügbar sein und sowohl sein geplantes Datum als auch alle vorübergehenden Sperrfristen überschritten haben, bevor es automatisch angeboten werden kann. Erledigtes, archiviertes, entlassenes, suspendiertes oder entferntes Material ist ausgeschlossen. Wenn Sie die höchste Priorität haben, wird ein zukünftiges Dokument nicht in eine Nur-Fälle-Warteschlange verschoben. Das Öffnen eines Elements aus Ihrer Bibliothek ist nicht dasselbe wie das Annehmen eines automatischen Warteschlangenvorschlags.

Ein geplantes Datum besteht aus drei Teilen: dem gewählten Kalendertag, seiner Zeitzone und dem genauen Zeitpunkt, zu dem der Artikel berechtigt wird. Der Planer verwendet den ersten gültigen Zeitpunkt an diesem bürgerlichen Tag, auch bei Übergängen zur Sommerzeit. Der Kalender zeigt das gespeicherte Datum an, nicht die vorübergehende Sperrfrist. Ein manuelles Datum, das in der gewählten Zeitzone nicht existiert, wird abgelehnt.

#### Wie automatische Warteschlangenvorschläge bestellt werden

Im adaptiven Modus wechseln sich bei automatischen Dokumentvorschlägen Fortsetzen, faire Reihenfolge und Priorität ab. Das sind Auswahlrunden im Dokumentplaner; in einer gemischten Sitzung ist nicht zwangsläufig jedes dritte Element ein Dokument.

- **Fortsetzen:** Vorrang hat ein verfügbares, nicht zurückgestelltes Dokument mit einer noch ungenutzten Markierung zum Weiterlesen. Zuerst zählt die früheste Freigabezeit, dann die ältere Markierung. Andernfalls folgt die Auswahl nach Priorität und danach die faire Reihenfolge.
- **Faire Reihenfolge:** Wählt unter den verfügbaren Dokumenten dasjenige mit der ältesten Reihenfolgemarke, unabhängig von Priorität oder der siebentägigen Zurückstellung. So kommen auch Dokumente mit niedriger Priorität an die Reihe.
- **Priorität:** Wählt das verfügbare Dokument mit der höchsten gespeicherten Priorität von 0 bis 100. Bei Gleichstand entscheiden zuerst die älteste Reihenfolgemarke und dann die Dokument-ID. Zurückgestellte Dokumente konkurrieren hier nicht; ist kein Dokument verfügbar, gilt die faire Reihenfolge.

Die Reihenfolgemarke hält fest, wann ein Dokument zuletzt an der Reihe war. Vorschau, Vorladen oder ein fehlgeschlagenes Öffnen zählen nicht als Runde. Erst wenn sich das vorgeschlagene Dokument in der aktiven Leseansicht öffnen lässt, wird seine Marke erneuert und die Rotation fortgesetzt. Eine ungenutzte Markierung zum Weiterlesen wird verbraucht, unabhängig davon, welche Gruppe das Dokument ausgewählt hat.

**Strict Manual** sortiert verfügbare Elemente nach ihrer gespeicherten Priorität von 0 bis 100 und verwendet nicht die Rotation aus Fortsetzen, fairer Reihenfolge und Priorität. Bei Gleichstand entscheiden Fälligkeitsdatum, Elementtyp und ID. Filter und Datumsgrenzen gelten weiterhin. Der Modus ändert weder Lesetermine noch Lernkartenintervalle.

#### Rückgängig machen und ein Beispiel

Rückgängig stellt das betroffene Planungsfeld wieder her, sofern es seither unverändert ist. Die Leseposition und bereits erfasste Auswahlschritte bleiben bestehen.

Beispiel: Am Montag legt **Später weiterlesen** normalerweise Dienstag fest. Wenn Freitag bereits gewählt war, bleibt es bei Freitag. **Vorerst überspringen** ersetzt Freitag nicht durch Dienstag, sondern unterdrückt automatische Vorschläge für den Rest des Montags und stellt das Dokument vorübergehend zurück. Um Freitag vorzuziehen, wählen Sie in **Datum ändern** heute.

#### Die Mathematik des Leseplans

Für ein Dokument sei `p_i` seine gespeicherte Priorität, `g_i` sein geplanter Freigabezeitpunkt, `s_i` sein vorübergehender Skip-Hold, `q_i` sein vorübergehender Ausschluss aus der prioritätsbasierten Auswahl, `T_i` sein Rotationsticket und `r_i` seine unbenutzte Markierung für die Rückkehr zu einem Dokument. Verwenden Sie für eine Abwesenheitszeit die negative Unendlichkeit. Das Rotationsticket und die Markierung werden jeweils lexikografisch nach logischer Uhr, Gerätekennung und dann Sequenznummer sortiert. Es handelt sich nicht um Zeitstempel einer Wanduhr.

Sei `B_Z(d)` der erste Zeitpunkt am bürgerlichen Tag `d` in der Zeitzone `Z`. Für eine Aktion am lokalen Tag `d_0` behält „Fortfahren“ `g_i` bei, wenn es in der Zukunft liegt; Andernfalls wird `g_i` auf den Beginn des nächsten Tages gesetzt. Beim Überspringen bleiben `g_i` und die Priorität unverändert, die Markierung wird gelöscht und die Sperre und der Ausschluss werden wie folgt festgelegt. Datum ändern setzt `g_i` auf den ausgewählten Tag. Mit „Weiter“ und „Datum ändern“ werden beide vorübergehenden Einschränkungen gelöscht und eine neue Markierung erstellt.

$$\mathrm{Continue}:\ g_i^{\prime}=\begin{cases}g_i & g_i>t\\ B_Z(d_0+1) & g_i\le t\end{cases}$$

$$\mathrm{Skip}:\ (s_i^{\prime},q_i^{\prime})=(B_Z(d_0+1),B_Z(d_0+7))$$

Lassen Sie `a_i(t)` zum Zeitpunkt `t` wahr sein, wenn das Dokument aktiv, live, in diesem Warteschlangenbereich zulässig ist, keine ungelöste Reparatur aufweist und für diesen Lauf nicht gesehen oder als fehlgeschlagen markiert wurde. Berechtigung ist der untenstehende boolesche Ausdruck. Durch das Erreichen eines Datums werden keine Prioritätspunkte hinzugefügt.

$$E_i(t)=a_i(t)\ \land\ \bigl[t\ge\max(g_i,s_i)\bigr]$$

$$P_i(t)=E_i(t)\ \land\ [t\ge q_i]$$

Wählen Sie die erste nicht leere berechtigte Gruppe aus, die für die aktuelle Phase angezeigt wird. Nehmen Sie innerhalb dieser Gruppe das kleinste Tupel in lexikografischer Reihenfolge: Vergleichen Sie das erste Element, dann das zweite, wenn es gleich ist, und so weiter. `i` ist die Dokument-ID, der letzte entscheidende Faktor.

| Gruppe | Voraussetzung | Sortierschlüssel, aufsteigend |
| --- | --- | --- |
| Fortsetzen | Verfügbar, nicht zurückgestellt, Marke ungenutzt | `(g_i, r_i, i)` |
| Faire Reihenfolge | Verfügbar | `(T_i, i)` |
| Priorität | Verfügbar, nicht zurückgestellt | `(-p_i, T_i, i)` |

| Phase | Erste nicht leere Gruppe |
| --- | --- |
| R | Fortsetzen → Priorität → Faire Reihenfolge |
| F | Faire Reihenfolge |
| P | Priorität → Faire Reihenfolge |

$$R\to F\to P\to R$$

Eine erfolgreiche Aktivierung in der sichtbaren Leseansicht schaltet die Phase genau einmal weiter, vergibt eine neue Reihenfolgemarke und merkt das Dokument für diesen Lauf als gesehen. Eine ungenutzte Fortsetzungsmarke wird verbraucht, auch wenn die faire Reihenfolge oder die Priorität zur Auswahl geführt hat. Die Phase gilt pro Warteschlangenbereich. Eine Vorschau kann mehrere Schritte simulieren, speichert sie aber nicht. Eine fehlgeschlagene oder veraltete Aktivierung zählt nicht als Runde. Ein neuer Bereich beginnt mit R; ein neuer Lauf im selben Bereich setzt die Phase nicht zurück. Eine identische Wiederholung einer bereits bestätigten Anfrage schreitet nicht erneut voran.

#### Einen Warteschlangenlauf nachrechnen

Beispiel: Jetzt ist Dienstag um 09:00 Uhr. A hat einen fälligen Marker, B wurde am Montag übersprungen, C und D stehen bei 85 unentschieden und E ist erst am Donnerstag fällig. Zur besseren Lesbarkeit wird in der Ticketspalte nur die logische Uhr angezeigt. Die anderen Komponenten haben keinen Einfluss auf dieses Beispiel.

| Dokument | Priorität | Reihenfolgemarke | Lesefreigabe | Sperre endet | Prioritätsausschluss bis | Ungenutzte Fortsetzungsmarke |
| --- | --- | --- | --- | --- | --- | --- |
| A | 20 | 40 | Mo 00:00 | — | — | ja |
| B | 10 | 5 | — | Di 00:00 | nächster Mo 00:00 | nein |
| C | 85 | 30 | — | — | — | nein |
| D | 85 | 20 | — | — | — | nein |
| E | 100 | 1 | Do 00:00 | — | — | nein |

Ab R lautet die Reihenfolge **A → B → D → C**. A gewinnt über Fortsetzen. B ist am Dienstag wieder verfügbar und hat die älteste verbleibende Marke; die faire Reihenfolge wählt es trotz des vorübergehenden Prioritätsausschlusses. D und C haben dieselbe Priorität. D hat die ältere Marke und gewinnt in P. Im nächsten R gibt es keine ungenutzte Fortsetzungsmarke mehr. Die Auswahl fällt auf Priorität zurück und wählt C. E ist noch nicht verfügbar.

Vergleichen Sie in **Strict Manual** das folgende Tupel, anstatt die Stufen zu wechseln. Das Minuszeichen sortiert höhere Prioritäten zuerst. Ein fehlendes Datum ist bei dieser Sortierung positiv unendlich, daher wird bei gleicher Priorität an letzter Stelle sortiert. Dadurch werden weder die Berechtigung noch die Filter umgangen.

$$\bigl(-p_i,\operatorname{due}_i,\operatorname{type}_i,i\bigr)$$

### Bewertungssystem

Bewerten Sie bei Rezensionen jeden Artikel basierend auf Ihrer Erinnerung:

| Bewertung | Etikett | Beschreibung | Typisches Intervall |
|--------|-------|-------------|----|
| **1** | Wieder | Kompletter Blackout | ~10 Minuten |
| **2** | Hart | Mit großem Aufwand in Erinnerung geblieben | 1-2 Tage |
| **3** | Gut | Mit einigem Nachdenken erinnert | 5-7 Tage |
| **4** | Einfach | Der Rückruf war mühelos | 10-14 Tage |

**Vorschauintervalle:**
Vor der Bewertung zeigt Ihnen Plethora für alle vier Bewertungsoptionen genau an, wann jede Karte als nächstes erscheint. Nutzen Sie dies, um Ihren Zeitplan zu optimieren!

### Kartentypen

#### 1. Grundlegende Karteikarten
Einfache Vorder-/Rückseitenkarten

**Vorderseite:** Was ist die Hauptstadt von Frankreich?
**Rückseite:** Paris

**Am besten geeignet für:** Fakten, Definitionen, Vokabeln

#### 2. Lückentext löschen
Stil zum Ausfüllen der Lücken

**Text:** Die Hauptstadt von {{Frankreich}} ist Paris.

**Wird angezeigt als:** Die Hauptstadt von _____ ist Paris.

**Am besten geeignet für:** Kontextuelles Lernen, Beziehungen

#### 3. Frage-und-Antwort-Karten
Frage- und Antwortpaare

**F:** Erklären Sie den Unterschied zwischen TCP und UDP.
**A:** TCP ist verbindungsorientiert mit garantierter Zustellung; UDP ist verbindungslos und ohne Garantien.

**Am besten geeignet für:** Konzepte, Erklärungen

#### 4. Bildverdeckung
Teile eines Bildes ausblenden (Diagramme, Diagramme)

**Am besten geeignet für:** Anatomie, Karten, Diagramme

**Manuelle Erstellung:** Bewegen Sie den Mauszeiger über ein Bild in einem beliebigen Dokument und klicken Sie auf **Bildverdeckungskarte erstellen**, um den Verdeckungseditor zu öffnen. Zeichnen Sie einen Bereich, indem Sie über das Bild ziehen, verschieben Sie ihn dann durch Ziehen innerhalb des Bereichs, ändern Sie seine Größe über die Eckgriffe, beschriften Sie ihn im Bereichsbereich neu oder löschen Sie ihn (Schaltfläche oder Entf-Taste). Sie müssen mindestens eine Region zum Speichern haben – andernfalls wird das Speichern abgelehnt.

**KI-Vorschläge sind korrigierbar:** Wenn die KI Okklusionsregionen vorschlägt, wird der Editor mit diesen vorausgefüllt geöffnet. Passen Sie Regionen vor dem Speichern an, fügen Sie sie hinzu oder löschen Sie sie. Wenn das Modell unbrauchbare Bereiche zurückgibt, werden diese an das Bild geklammert und der Editor wird geöffnet, sodass Sie sie manuell zeichnen können – eine Karte mit null nutzbaren Bereichen wird niemals stillschweigend gespeichert.

### Karten erstellen

#### Aus Auszügen

1. Wählen Sie beim Lesen wichtigen Text aus
2. Klicken Sie auf **Extrahieren**, um einen Extrakt zu erstellen
3. Überprüfen Sie auf der Registerkarte **Extrakte** Ihre Extrakte
4. Klicken Sie in einem beliebigen Auszug auf **Karte erstellen**
5. Wählen Sie den Kartentyp (Lernkarte, Lückentext, Fragen und Antworten).
6. Bearbeiten Sie den Karteninhalt
7. Klicken Sie auf **Speichern**

Die Karte ist jetzt zur Überprüfung vorgesehen!

#### Manuelle Erstellung

1. Klicken Sie auf **Warteschlange** → **Element hinzufügen**
2. Wählen Sie den Kartentyp
3. Geben Sie den Inhalt für die Vorder-/Rückseite ein
4. Kategorie auswählen
5. Klicken Sie auf **Erstellen**

#### KI-gestützte Generation

Wenn Sie AI konfiguriert haben:

1. Wählen Sie einen Auszug oder Dokumentabschnitt aus
2. Klicken Sie auf **Karten generieren**
3. Die KI erstellt automatisch mehrere Karten
4. Überprüfen und bearbeiten Sie sie nach Bedarf
5. Speichern Sie die besten

---

## Deckmanager

Der **Deck Manager** ist eine Vollbildansicht zum Durchsuchen, Überprüfen und Bearbeiten Ihrer Lernkartendecks und ihrer Karten. Öffnen Sie es über die Schaltfläche **Deck Manager** auf der Review-Startseite.

### Decks durchsuchen

- Die linke Seitenleiste listet alle Ihre Decks mit Kartenanzahl und Fälligkeitsindikatoren auf.
- Klicken Sie auf ein Deck, um es zu erweitern – es wird jeweils nur ein Deck erweitert.
- Tag-Filter für jedes Deck werden als kleine Pillen unter dem Decknamen angezeigt.

### Kartenliste

Wenn ein Deck erweitert wird, erscheinen seine Karten in einer virtualisierten, scrollbaren Liste. Jede Kartenreihe zeigt:

- **Staatsabzeichen** – farblich gekennzeichnet: Blau (Neu), Orange (Lernen), Grün (Rezension), Rot (Neulernen)
- **Fragenvorschau** – bis zu 80 Zeichen
- **Fälligkeitsdatum** – relative Bezeichnung (Heute, Morgen, 5 Tage, überfällig)
- **Schwierigkeit** – 1–10 Mini-Fortschrittsbalken
- **Intervall** – aktuelles Überprüfungsintervall in Tagen
- **Bewertungsanzahl** – wie oft die Karte überprüft wurde
- **Leech-Anzeige** – gelbes Warnsymbol für Karten mit mehr als 5 Fehlern

### Sortieren und Filtern

**Sortieren** Sie Karten nach Fälligkeitsdatum, Status, Schwierigkeitsgrad, Intervall, Überprüfungsanzahl oder Versäumnissen. Klicken Sie erneut auf eine Sortierschaltfläche, um zwischen aufsteigend und absteigend umzuschalten.

**Filtern** nach:
- **Status** – Neu, Lernen, Überprüfen, Neulernen
- **Fälligkeitsstatus** – Heute fällig, überfällig, nicht fällig

**Suchen** Sie mithilfe der Suchleiste oben nach Fragetext oder Tag-Namen.

### Inline-Karteneditor

Klicken Sie auf eine beliebige Kartenzeile, um einen Inline-Editor darunter zu erweitern:

- Bearbeiten Sie **Frage**, **Antwort** und **Tags** direkt – kein Modal erforderlich.
- **Lückenkarten** zeigen den Lückentext mit hervorgehobenen Löschbereichen an.
- **Komplexe Kartentypen** (Multiple-Choice, Bildverdeckung) zeigen eine schreibgeschützte Vorschau mit einem Link „In Studio bearbeiten“.
- Umschalten zwischen **Suspend/Suspendierung aufheben** mit einem einzigen Klick.
- Änderungen werden mit **optimistischen Updates** gespeichert – die Benutzeroberfläche wird sofort aktualisiert und wird zurückgesetzt, wenn das Speichern fehlschlägt.

### Deck-Statistik-Panel

Die rechte Seitenleiste zeigt Statistiken für das erweiterte Deck:

- **Heute fällig** – Anzahl der Karten, die jetzt fällig sind
- **Retentionsrate** – geschätzt basierend auf der Stornoquote
- **Durchschnittlicher Schwierigkeitsgrad** – für alle Karten im Stapel
- **Blutegelanzahl** – Karten mit mehr als 5 Fehlern (klicken Sie, um nur nach Blutegeln zu filtern)
- **Aufschlüsselung nach Reifegrad** – gestapelte Leiste mit der Verteilung der Karten „Neu“, „Lernend“, „Jung“ und „Älter“.
- **7-Tage-Prognose** – Sparkline mit der prognostizierten Fälligkeitszahl für die nächste Woche
- **FSRS-Speicherzustand** – durchschnittliche Stabilität und Schwierigkeit mit einem farbcodierten Gesundheitsindikator

### Massenoperationen

Wählen Sie mithilfe der Kontrollkästchen mehrere Karten aus und verwenden Sie dann die Symbolleiste für Massenaktionen:

- **Suspendieren / Suspendieren aufheben** – Batch-Sperrung umschalten
- **Löschen** – ausgewählte Karten entfernen (mit Bestätigung)
- **Neu taggen** – Tags auf allen ausgewählten Karten gleichzeitig hinzufügen oder entfernen

### Tastaturkürzel

| Schlüssel | Aktion |
|-----|--------|
| „Flucht“ | Inline-Editor einklappen oder erweitertes Deck einklappen |

---

## Überprüfungsprozess

### Starten einer Überprüfungssitzung

1. Klicken Sie in der Seitenleiste auf **Überprüfen**
2. Sehen Sie sich die Karten an, die heute (und in Kürze) fällig sind.
3. Klicken Sie auf **Überprüfung starten**, um zu beginnen

### Review-Schnittstelle

**Kartenanzeige:**
- Vorderseite der Karte angezeigt (Frage oder Aufforderung)
- Drücken Sie die **Leertaste** oder klicken Sie, um die Antwort anzuzeigen
- Die Antwort erscheint unten

**Gemischte Überprüfungssitzungen (Karten + Dokumente):**
- Überprüfungssitzungen können **Lernelemente** und **Dokumente** umfassen, die zum Lesen anstehen.
- Wenn ein Dokument erscheint, können Sie es direkt von der Sitzungskarte aus öffnen.
- Verwenden Sie in einer aktualisierten Bibliothek die Lesesteuerung für ganze Dokumente und nicht die Bewertungsschaltflächen für Lernkarten. Lesetermine werden separat erfasst und trainieren den Lernkartenplaner nicht.

**Bewertungsschnittstelle:**
Nachdem Sie die Antwort angezeigt haben, erscheinen vier Bewertungsschaltflächen:

„
[Noch einmal] [Schwer] [Gut] [Leicht]
  ~10m ~2T ~7T ~14T
„

Jede Schaltfläche zeigt das **nächste Überprüfungsdatum** an – dies ist die Funktion **Vorschauintervall**!

**Wiederherstellungsaktionen (Überprüfungswarteschlangen-Inspektor):**
Verwenden Sie diese, wenn der Zeitplan eines Lernelements eine schnelle Änderung erfordert:

- **Intervalle komprimieren**: Die nächste Überprüfung näher bringen (kürzeres Intervall).
- **Intelligent neu planen**: Verschieben Sie den Artikel auf „Jetzt fällig“.
- **Downgrade-Häufigkeit**: Die nächste Bewertung wird verschoben (längeres Intervall).

Diese Aktionen gelten **nur für Lernelemente** und aktualisieren den Zeitplan sofort.

### Tastaturkürzel (Überprüfungsmodus)

| Schlüssel | Aktion |
|-----|--------|
| „Weltraum“ | Antwort anzeigen |
| `1` | Bewerten Sie „Noch einmal“ |
| `2` | Bewerten Sie „Schwer“ |
| `3` | Bewerten Sie „Gut“ (empfohlene Standardeinstellung) |
| `4` | Bewerten Sie „Einfach“ |
| `Strg+Enter` | Antwort anzeigen |
| „Strg+1/2/3/4“ | Bewerten, ohne Antwort anzuzeigen |
| „Esc“ | Sitzung pausieren/beenden |
| `Strg+E` | Aktuelle Karte bearbeiten (noch nicht implementiert) |
| `Strg+D` | Aktuelle Karte löschen (wird auch global für „Gehe zum Dashboard“ verwendet) |

### Sitzungsverwaltung

**Funktionen der Überprüfungssitzung:**
- **Fortschrittsbalken**: Zeigt die verbleibenden Karten an
- **Zeiterfassung**: Zeigt die Sitzungsdauer an
- **Pausen-Timer**: Optional werden alle N Karten unterbrochen
- **Sitzungslimits**: Legen Sie maximale Karten oder Zeit pro Sitzung fest

**Beenden einer Sitzung:**
- Klicken Sie auf **Fertig stellen**, wenn Sie fertig sind
- Oder legen Sie ein Limit fest (Einstellungen → Überprüfung → Sitzungslimits)
- Nicht abgeschlossene Karten bleiben für die nächste Sitzung fällig

### Überprüfungsstrategien

#### Tägliche Überprüfungsroutine

1. **Morgensitzung** (15-30 Min.)
   - Überprüfungskarten, die über Nacht fällig sind
   - Konzentrieren Sie sich auf schwierigere Gegenstände

2. **Abendsitzung** (15-30 Min.)
   - Bewertungskarten wurden tagsüber hinzugefügt
   - Erstellen Sie neue Karten aus dem Lesen

#### Rückstand verwalten

Wenn Sie viele Karten fällig haben (>100):

1. **Konzentrieren Sie sich auf neue Karten**: Beschränken Sie die Überprüfung auf 20–30/Tag
2. **Filter verwenden**: Überprüfung nach Kategorie (nicht überfordern)
3. **Cram Sessions**: Nachholsitzungen am Wochenende
4. **Bindung anpassen**: Vorübergehend auf 85 % senken (weniger Bewertungen)

#### Umgang mit „Again“-Karten

Mit „Wieder“ bewertete Karten erscheinen schnell wieder (10 Min.). Strategien:

- **Sofortiges Umlernen**: Überprüfen Sie die Karten innerhalb derselben Sitzung noch einmal
- **Separate Sitzung**: Überprüfen Sie die Karten später am Tag noch einmal
- **Verständnisprobleme**: Bei vielen Gegenstimmen ist die Karte möglicherweise schlecht geschrieben

---

## Warteschlangenverwaltung

### Die Warteschlange verstehen

Die **Warteschlange** enthält alle zur Überprüfung geplanten Elemente, sortiert nach:

- **Fälligkeitsdatum**: Elemente, die früher fällig sind, werden zuerst angezeigt
- **Priorität**: Vom Benutzer festgelegte Priorität (0-100)
- **Kategorie**: Themenbereich
- **Kartentyp**: Karteikarte, Lückentext usw.

### Warteschlangenansichten

#### Due Ansicht
Zeigt heute fällige und überfällige Elemente, sortiert nach Fälligkeitszeit

#### Geplante Ansicht
Zeigt alle geplanten Artikel an, einschließlich zukünftiger Bewertungen

#### Neue Ansicht
Zeigt neu erstellte Karten an, die noch nicht überprüft wurden

#### Automatische Verschiebung
Aktivieren Sie in den Lerneinstellungen **Bei Sitzungsbeginn automatisch verschieben**, um berechtigte überfällige Elemente neu zu planen, wenn Plethora eine neue App-Sitzung startet. Es wird einmal pro Sitzung ausgeführt, verteilt Elemente über die nächsten 30 lokalen Kalendertage und zeigt eine nicht blockierende Zusammenfassung an. Überprüfungsverlauf und Speicherstatus bleiben erhalten; manuelle Verschiebung Alles bleibt verfügbar.

### Warteschlangenoperationen

**Filterung:**
- Nach Kategorie (z. B. „Nur Programmierung anzeigen“)
- Nach Kartentyp (z. B. „Nur Lückentextkarten anzeigen“)
- Nach Prioritätsbereich (z. B. „Priorität 80+ anzeigen“)

**Sortierung:**
- Fälligkeitsdatum (Standard)
- Priorität
- Schwierigkeit
- Zufällig (zur Abwechslung)

**Massenaktionen:**
1. Mehrere Elemente auswählen (Kontrollkästchen)
2. Aktion auswählen:
   - **Kategorie ändern**: In eine andere Kategorie wechseln
   - **Priorität festlegen**: Priorität für Massenaktualisierungen
   - **Sperren**: Vorübergehend aus Bewertungen ausblenden
   - **Löschen**: Dauerhaft entfernen

### Auszüge lesen

Extraktzeilen in der Warteschlange öffnen einen speziellen **Extraktleser** – der Betreff ist der eigene Text des Extrakts, nicht sein Quelldokument. Mit dem Reader können Sie:

- Lesen Sie den vollständigen Inhalt des Auszugs (Rich-HTML, wenn er erhalten bleibt, andernfalls Nur-Text).
- **Bewerten** Sie es (Erneut / Schwierig / Gut / Leicht) – die Warteschlange wird sofort mit dem neuen Zeitplan aktualisiert, ein Neuladen ist nicht erforderlich
- **Open-Source-Dokument**, um auf der markierten Karte des Auszugs zurück in den Dokument-Viewer zu springen. Wenn das Quelldokument nicht mehr geladen werden kann, wird die Schaltfläche mit einer Erklärung deaktiviert
- **Geister-Kontext-Einblick (Alt-Taste gedrückt halten)**: Halten Sie die Alt-Taste gedrückt (oder klicken Sie auf die Umschalttaste für den Kontext-Einblick), während Sie einen Auszug überprüfen, um eine Vorschau der umliegenden Absätze aus dem übergeordneten Dokument anzuzeigen, ohne die Warteschlange zu verlassen
- **Triage-Leiste am Ende eines Artikels**: Verwenden Sie am Ende eines Auszugs schnelle Triage-Aktionen („Behalten“, „Verschieben“, „Archivieren“), um abgeschlossene oder minderwertige Passagen zu entsorgen

### Warteschlangensitzungsmodi, Hygiene und mobile Ergonomie

- **Zen vs. Architect Density (`Strg/Befehl + \`)**: Schalten Sie global zwischen dem **Zen**-Modus (saubere Lese-/Überprüfungsoberfläche mit ausgeblendeter Planungstelemetrie) und dem **Architekten**-Modus (vollständige FSRS-Stabilität, Schwierigkeit und Intervalltelemetrie sichtbar) um.
- **Unified Session Header & Provenance Pill**: Wechseln Sie zwischen **Adaptive** und **Streng manuelle** Bestellung direkt im Sitzungsheader und klicken Sie auf das Provenance Pille, um zum Quelldokument des Artikels zu springen.
- **Timebox-Playlists und Abschlussring**: Starten Sie begrenzte Sitzungen (**15 m**, **45 m** oder **10 m Pendler**) aus der Warteschlangen-Bildlaufansicht und verfolgen Sie den Fortschritt mit dem 0–100 %-Abschlussring.
- **Triage Compost Sweep**: Öffnen Sie das Modal „Compost Sweep“ in der Warteschlangen-Bildlaufansicht, um veraltete verschobene Elemente mithilfe von „[J]“, „[K]“, „[L]“ und „[Backspace]“ schnell zu selektieren.
- **Inline-Leech-Refactor-Assistent**: Karteikarten mit „4+“ Fehlern zeigen automatisch ein Refactor-Banner an, das **Aufteilen in einfachere Lückentexte**, **Umschreiben über lokale KI** oder **Herabstufen in Leseextrakt** anbietet.
- **Ergonomie der mobilen Warteschlange**: Verwenden Sie bei Telefonlayouts den Schalter **Commute Audio Queue**, das einhändige **Bottom Thumb-Arc**-Dock („Again“/„Schwer“/„Gut“/„Einfach“ und „Boost Priority (-10)“/„Defer (+10)“) und **tippen Sie zweimal auf einen beliebigen Vorschauabsatz**, um ihn direkt in Ihrem Desktop-Posteingang zu erfassen.

### Prioritätssystem

Jedes Dokument, jeder Auszug und jede Karte befindet sich irgendwo in einer **einzigen Rangliste** – eine Warteschlange, alle Elementtypen zusammen. Priorität hat dieses Ranking. Durch das Festlegen der Priorität für ein Element wird Plethora mitgeteilt, wo in Ihrer Sammlung es hingehört, und es wird nicht mit einer Bewertung versehen.

**Priorität ist eine Position, keine Bezeichnung.**

Dies ist das Prioritätswarteschlangenmodell und der Grund dafür, dass sich die Zahlen so verhalten, wie sie es tun. Wenn Sie einen Gegenstand auf 70 % setzen, wird er auf den Punkt 70 % an der Spitze Ihrer Sammlung verschoben – über etwa 70 % von allem, was Sie besitzen, unter die obersten 30 %. Nichts anderes wird neu nummeriert; Der Artikel wird einfach hineingesteckt.

Legen Sie für jedes Element eine Priorität von 0 bis 100 fest:

- **90-100**: Vor fast allem anderen – die Handvoll Dinge, die Sie zuerst wollen
- **70-80**: Oberer Teil der Sammlung
- **50-60**: Mitte der Packung (Standardeinstellung für neues Material)
- **20-40**: Unterer Teil – lesen Sie ihn später
- **0-10**: Am Ende der Warteschlange – Referenz, Archiv, irgendwann

**Die Wichtigkeitsbewertung von 1–5.** In einigen Ansichten wird neben einem Element auch eine kompakte Wichtigkeitsbewertung von **1–5** angezeigt. Diese Zahl ist nur Ihr 0–100 %-Schieberegler, der in fünf Bänder unterteilt ist – **5 ist der höchste Wert** (der Bereich von 81–100 %), 1 ist der niedrigste. Ein Dokument, das auf 100 % eingestellt ist und „Priorität 5“ anzeigt, zeigt also den *oberen* Rand der Skala und nicht den fünften Platz. Die Bewertung 1–5 enthält keine Informationen über den Schieberegler hinaus; Der Schieberegler selbst (und die Live-Anzeige *Position X von N*) ist immer die Quelle der Wahrheit.

**Ihre Prozentsätze bewegen sich von selbst, und das ist richtig.**

Da ein Prozentsatz „so weit oben in der Sammlung *im Moment*“ bedeutet, verschiebt er sich, wenn sich die Sammlung um ihn herum ändert. Importieren Sie 500 neue Artikel und bewerten Sie die Hälfte davon hoch, und ein unberührtes altes Dokument wird einen niedrigeren Prozentsatz als letzte Woche anzeigen – nicht weil Sie es herabgestuft haben, sondern weil sich jetzt mehr Material darüber befindet. Sein tatsächlicher Platz in Ihrer Lesereihenfolge bleibt im Vergleich zu allem, was bereits dort war, unverändert.

Eine feste Zahl würde Sie hier stillschweigend belügen: „70“ in einer 100-Elemente-Sammlung und „70“ in einer 10.000-Elemente-Sammlung würden behaupten, dasselbe zu bedeuten, beschreiben aber völlig unterschiedliche Positionen. Der Prozentsatz verrät Ihnen die Wahrheit über Ihre Sammlung in der heutigen Form.

**Position X von N.**

Öffnen Sie das Prioritäts-Popup für ein beliebiges Element und es zeigt seinen Live-Rang unter dem Schieberegler an – *Position 1* ist das wichtigste Element in Ihrer Sammlung, *Position N* das geringste. Öffnen Sie es nach einem großen Import erneut und Sie werden sehen, wie sich die Position ändert. Diese Anzeige wird jedes Mal neu angezeigt, wenn Sie sie öffnen.

**Keine zwei Artikel teilen sich einen Platz.**

Wenn Sie mehrere Elemente auf den gleichen Prozentsatz festlegen, werden sie nicht an einem Punkt gestapelt – jedes wird direkt nach dem letzten platziert, sodass die Warteschlange eine strikte Reihenfolge beibehält. Durch die Masseneinstellung von 200 Dokumenten auf 60 % werden alle 200 in der Nähe von 60 % angeordnet, sodass die Warteschlange später willkürlich unterbrochen werden muss, anstatt einen 200-Wege-Gleichstand zu schaffen.

**Prioritätsplanung:**
Artikel mit höherer Priorität werden in gemischten Bewertungen häufiger angezeigt. Priorität bestimmt die *Wichtigkeit* – was Sie zuerst erreichen, wenn mehr Material als Zeit vorhanden ist. Sie unterscheidet sich von der FSRS-Planung, die den *Zeitpunkt* regelt – wann ein bestimmter Artikel das nächste Mal fällig ist. Eine Karte mit niedriger Priorität, die stark überfällig ist, kann immer noch vor einer Karte mit hoher Priorität auftauchen, die gestern überprüft wurde.

**Extrakte erben von ihrem Dokument.** Ein neuer Extrakt beginnt mit der Priorität seines Quelldokuments, und eine Änderung der Priorität des Dokuments wirkt sich auf die Extrakte aus, die noch den alten Wert haben. Sobald Sie die Priorität eines Extrakts manuell festlegen, stoppt die Vererbung und behält seinen eigenen Platz.

### Verhalten beim Sortieren und Neuordnen von Warteschlangen

Wenn Sie verstehen, wie die Warteschlange Artikel anordnet und warum sich Positionen ändern, können Sie Ihren Lernablauf optimieren:

1. **FSRS-Planung und dynamische Prioritätsbewertung**:
   - Adaptive Warteschlangen können Speicherparameter wie Fälligkeitsdatum, Intervall, Stabilität und Schwierigkeit für Rückrufelemente verwenden. Bei aktualisierten ganzen Dokumenten wird stattdessen die Lesefortsetzung verwendet: Wenden Sie zunächst die Berechtigung an und wählen Sie dann ein Dokument mithilfe der Leserotation aus. **Strict Manual** sortiert geeignete Artikel nach gespeicherter Priorität.
   - Eine Überprüfung der Karteikarte kann die Speicherschätzungen ändern. Eine Entscheidung zum Lesen eines Dokuments aktualisiert die Leseabsicht oder Berechtigung, ohne dass eine Gedächtnisüberprüfung erstellt wird.

2. **Gewichtete Auswahl-Randomisierung**:
   - Die Überprüfungs-Engine wendet beim Abrufen von Elementen aus dem Backend einen subtilen Algorithmus mit gewichtetem Abfall an (standardmäßig „Zufälligkeit = 0,3“). Dadurch bleiben Elemente mit ähnlichen Prioritäten ganz oben, während gleichzeitig eine leichte Abwechslung eingeführt wird, um eine Ermüdung der Warteschlange zu vermeiden.

3. **Statussynchronisierung**:
   - Das Durchführen von Aktionen zur Änderung der Warteschlange (z. B. Archivieren eines Dokuments, Massenbearbeitungspriorität oder Ändern von Tags) löst eine Hintergrundaktualisierung aus, wenn Sie zur Warteschlangenansicht zurückkehren, um Ihre Liste mit dem Backend-Datenbankstatus abzugleichen.
   - Passive Ansichtsänderungen oder Tab-Wechsel sorgen für eine stabile lokale Reihenfolge, ohne unerwartete Neuanordnungen auszulösen.


### Neural Review („Go neural“)

Die neuronale Überprüfung ist ein optionaler, explorativer Modus, der vom Konzept *Learn: Go neural* inspiriert ist. Anstatt Ihre Prioritätswarteschlange der Reihe nach abzuarbeiten, erstellt es eine neue Überprüfungssequenz, indem es die Aktivierung von einem einzigen Ausgangspunkt aus verteilt – dem Artikel, den Sie gerade lesen – und alles, was damit zusammenhängt, an die Oberfläche bringt. Dies ist der Modus, zu dem Sie greifen sollten, wenn Sie einem Thread durch Ihre Sammlung folgen möchten, anstatt sich durch das zu quälen, was fällig ist.

**So verwenden Sie es.** Klicken Sie beim Lesen im Scroll-Modus in der oberen Leiste auf **Neural wechseln**. Die Sitzung wechselt zu einer Ausbreitungs-Aktivierungswarteschlange, die beim aktuellen Dokument, der aktuellen Karte oder dem aktuellen Auszug angesiedelt ist. Die Positionstafel wird violett und zeigt „Neuronale Überprüfung · N verbleibend“ an. Klicken Sie auf **Beenden**, um zu genau der Stelle zurückzukehren, an der Sie sich in Ihrer Lektüre befanden – die neuronale Überprüfung verändert niemals Ihre Prioritätswarteschlange oder Terminplanung. Wenn die Warteschlange zur Neige geht, wird sie automatisch mit dem gerade abgeschlossenen Element wieder aufgefüllt.

**Lernkarten und Auszüge erfordern immer noch eine Bewertung, um voranzukommen**, genau wie im normalen Scroll-Modus, sodass eine neuronale Sitzung weiterhin zur Planung beiträgt. Dokumente können frei weitergegeben werden.

**Wie es entscheidet, was „zusammenhängt“.** Die Aktivierung breitet sich vom Samen aus über fünf Arten von Verbindungen in dieser Reihenfolge aus:

1. **Konzeptgruppen (Tags).** Elemente, die ein Tag mit dem Startwert teilen, werden als Konzept-Peers behandelt. Tagging ist daher doppelt nützlich: Es gruppiert Elemente für die Suche *und* speist die neuronale Überprüfung. Ein nicht getaggtes Element hat keine Konzept-Peers.
2. **Verweise zwischen Elementen.** Explizite Querverweislinks, sofern vorhanden.
3. **Nachkommen.** Die Kinder des Samens im Wissensbaum – die Auszüge und Karten innerhalb eines Dokuments, die Karten innerhalb eines Extrakts.
4. **Semantische Ähnlichkeit.** Wenn Sie Ihre Sammlung für RAG indiziert haben (Einstellungen → Einbettungen & RAG → Sammlung indizieren), werden bei der neuronalen Überprüfung auch Dokumente angezeigt, deren Inhalt dem Seed einbettungsähnlich ist. Weitere ähnliche Dokumente erscheinen früher. Wenn Sie nicht indexiert haben, bleibt diese Quelle einfach still – die anderen vier funktionieren immer noch.
5. **Elternteil und Geschwister.** Das Elternteil des Seeds (das Dokument, in dem ein Auszug lebt) und seine Geschwister (andere Auszüge im selben Dokument, andere Karten im selben Auszug sowie Dokumente in der Nähe).

Engere Verbindungen – ein direktes Kind, ein nahezu identisches Dokument, ein gemeinsam genutztes Tag – tauchen früher in der Warteschlange auf. Wenn die erste Welle weniger als zwanzig Elemente hervorbringt, dehnt sich die Aktivierung nach außen über die Nachbarn der neu erreichten Elemente aus, bis die Warteschlange voll ist oder nichts weiter erreichbar ist.

**Tipps:**
- Markieren Sie Elemente, die Sie gemeinsam erkunden möchten – das Tag wird zu einem Konzept, auf das eine neuronale Überprüfung durch die Gruppe folgt.
- Indizieren Sie Ihre Sammlung, um die semantische Entdeckung freizuschalten; Ohne sie basiert die neuronale Überprüfung allein auf der Baumstruktur und den Tags.
- Die neuronale Überprüfung ist in Bezug auf Ihre normale Warteschlange schreibgeschützt. Benutzen Sie es frei; Es ändert sich nichts an Ihrer Prioritätsbestellung oder den Fälligkeitsterminen.


### Intelligente Warteschlangen und adaptives Ranking (DAQE)

Smart Queues in Plethora kombinieren zwei komplementäre Systeme: **Gespeicherte Warteschlangen** (die filtern, *welche* Elemente zu einer Lernsitzung gehören) und **Adaptives Ranking** (unterstützt von der Dynamic Adaptive Queue Engine oder **DAQE**, das die optimale *Reihenfolge* berechnet, in der Kandidatenelemente erscheinen).

#### Gespeicherte Warteschlangen (Filterung und Umfang)

Erstellen Sie individuell fokussierte Warteschlangen, indem Sie Ihre Sammlung nach Kategorie, Elementtyp, Bewertung oder Prioritätsbereich filtern:

**Beispielwarteschlangen:**
- „Heutiger Fokus“: Fällige Karten aus der Hauptkategorie
- „Quick Review“: Einfache Karten, Priorität < 50
- „Deep Dive“: Harte Karten aus der Forschungskategorie
- „Prüfungsvorbereitung“: Alle Karten in der Kategorie „Biologie“.

**Erstellen einer gespeicherten Warteschlange:**
1. Klicken Sie in der Ansicht „Warteschlange“ auf das Dropdown-Menü „Gespeicherte Warteschlangen“ in der Kopfzeile (oder klicken Sie in der Symbolleiste auf „Gespeicherte Warteschlangen“).
2. Klicken Sie auf **Neue Warteschlange...** (oder klicken Sie auf **Sitzung anpassen** und wählen Sie **Als neue Warteschlange speichern**).
3. Legen Sie Ihre gewünschten Filter fest (Kategorien, Tags, Artikeltypen, Prioritätsschwellenwerte, Sitzungsdauer).
4. Geben Sie einen Namen ein und speichern Sie die Warteschlange.

**Gespeicherte Warteschlangen wechseln und verwalten:**
- Wechseln Sie sofort zwischen gespeicherten Warteschlangen, indem Sie die Dropdown-Auswahl **Gespeicherte Warteschlangen** im Warteschlangenkopf, die Symbolleistenschaltfläche **Gespeicherte Warteschlangen** oder die Befehlspalette („Strg/Befehl+K“ → nach Ihrer Warteschlange suchen) verwenden.
- Klicken Sie im Dropdown-Menü auf **Warteschlangen verwalten...**, um Warteschlangen umzubenennen, zu löschen oder Ihre Standardwarteschlange festzulegen.

---

Wählen Sie **Streng manuell** unter **Einstellungen → Intelligente Warteschlangen → Warteschlangen-Bestellmodus**, um berechtigte Artikel nach ihrer gespeicherten Priorität von 0–100 zu sortieren. Gleiche Prioritäten werden nach Fälligkeitszeitpunkt und dann nach Artikeltyp und ID geordnet. Die Filter „Gespeicherte Warteschlange“ und „Optimale Sitzungszusammensetzung“ steuern weiterhin, welche Elemente angezeigt werden können. Die explizite Priorität Null ist der niedrigste Wert. Wenn die automatische Wiederherstellung aktiviert ist, hält Strict Manual bis zu 50 aktive Elemente ausstehend und schützt Prioritäten von 70 und höher, selbst wenn diese die Kapazität überschreiten.

#### Adaptives Ranking (Dynamic Adaptive Queue Engine)

Während Filter über die *Mitgliedschaft* entscheiden (was in die Sitzung aufgenommen wird), entscheidet das adaptive Ranking über die *Reihenfolge* (was Sie jetzt lesen sollten).

Anstatt Elemente ausschließlich nach Überfälligkeitsstatus oder einer statischen Prioritätszahl zu ordnen, bewertet Adaptive Ranking Kandidatenelemente in Echtzeit nach Gedächtnisdringlichkeit, Ausrichtung auf Ihr aktuelles Lernziel, kognitiver Energieanpassung, Themenverschachtelung und vergangenen Lesereibungen.

> [!IMPORTANT]
> **Adaptives Ranking regelt nur die Reihenfolge, niemals die Planung.**
> Knöpfe und Voreinstellungen ändern niemals die FSRS-Stabilität, den Schwierigkeitsgrad, das Intervall, die Abrufbarkeit oder die Fälligkeitstermine. Die Planer bestimmen immer noch, *wann* ein Artikel zurückgegeben werden soll; Das adaptive Ranking entscheidet einfach darüber, welches fällige Element in Ihrer aktuellen Sitzung zuerst erscheint.

##### Die 5-Term-Composite-Scoring-Formel

Bei jeder Neusortierung der Warteschlange berechnet DAQE einen deterministischen zusammengesetzten Score $S(i)$ für jedes Kandidatenelement:

$$S(i) = w_{\text{srs}} \cdot R_{\text{srs}}(i) + w_{\text{Ziel}} \cdot M_{\text{Relevanz}}(i) + w_{\text{fit}} \cdot M_{\text{Energie\_fit}}(i, K_{\text{Energie}}) - w_{\text{interleave}} \cdot P_{\text{interleave}}(i, H_{\text{recent}}) - w_{\text{Reibung}} \cdot P_{\text{Reibung}}(i)$$

Jeder Term wird auf das Einheitsintervall $[0, 1]$ normalisiert, bevor seine Gewichtung angewendet wird, wodurch verhindert wird, dass ein einzelner Faktor stillschweigend dominiert:

1. **Speicherdringlichkeit ($R_{\text{srs}}$)** beträgt $0,8T + 0,2P$, wobei $T$ die zeitliche Dringlichkeit und $P$ das adaptive Prioritätssignal ist. Desktop DAQE verwendet den Prioritätsstatus des Elements in der Bibliothek, sofern verfügbar, und kann auf den gespeicherten Schieberegler oder die alte Bewertung zurückgreifen. Strict Manual verwendet den gespeicherten Wert 0–100 für die Darstellung.
   - **Leserotation** (Dokumente und Auszüge) verwendet das Fälligkeitsdatum. Neue Artikel beginnen mit neutraler Dringlichkeit. Zukünftige Elemente haben keine zeitliche Dringlichkeit.
   - **Recall** (Lernkarten) berücksichtigt auch die vom Planer geschätzte Abrufbarkeit. Bei einer fälligen Karte hat die zeitliche Dringlichkeit den höheren Wert aus Rückrufrisiko und überfälliger Bereitschaft.
   - Die Überfälligkeitsbereitschaft wächst mit den verstrichenen Tagen reibungslos. Vierzehn Tage ist die Zeitkonstante der Kurve. Am 14. Tag gibt es keinen Cutoff.
2. **Zielrelevanz ($M_{\text{relevance}}$)**:
   Misst die thematische Ausrichtung auf Ihr aktives **Sitzungsziel** (z. B. *„Grundlagen und Verschränkungsbeweise des Quantencomputings“*). Bewertet in drei Stufen:
   - *Stufe 1 (gemessen)*: Kontinuierliche 0–1-Bewertung aus einem verbundenen KI-Entscheidungsmodell („evaluateScore“).
   - *Stufe 2 (geschätzt/standardmäßig)*: Lokale lexikalische Schlüsselwortübereinstimmung zwischen dem Ziel- und Elementtext, wenn kein Entscheidungsmodell aktiv ist.
   - *Stufe 3 (Tag-Affinität)*: Tag-basierte Relevanzmischung, wenn kein Ziel angegeben ist.
   - Absorbiert auch *Cluster-Promotion-Boosts*, die Sie erhalten, wenn Sie sich aktiv mit verwandtem Material im selben Wissenscluster beschäftigen. Wenn kein Ziel oder Signal vorhanden ist, meldet der Begriff eindeutig *Nicht gemessen* (0,0).
3. **Energy Fit ($M_{\text{energy\_fit}}$)**:
   Misst die Nähe zwischen der kognitiven Komplexität eines Gegenstands und Ihrem Zielenergieniveau $K_{\text{Energie}}$ ($1\text{--}5$):
   $$M_{\text{energy\_fit}} = 1 - \frac{|\text{ItemComplexity}(i) - K_{\text{energy}}|}{4}$$
   Die Elementkomplexität wird durch das Entscheidungsmodell (*Surface Skim* = 1, *Medium Analysis* = 3, *Deep Foundational* = 5) klassifiziert oder deterministisch nach Elementtyp vorgegeben (Dokument = 4, Extract = 3, Flashcard = 2).
   *Fatigue Downshift*: Wenn Ihre Lesegeschwindigkeit in den letzten 30 Tagen unter 40 % des Ausgangswerts fällt (über 5 $ Sitzungen), verschiebt DAQE das effektive Energieziel automatisch nach unten zu leichterem Material, um kognitivem Burnout vorzubeugen.
4. **Topic Variety Penalty ($P_{\text{interleave}}$)**:
   Berechnet thematische und semantische Ähnlichkeit anhand des aktuellen Überprüfungsverlaufsfensters ($H_{\text{recent}}$). Eine höhere „InterleavingDiversity“ bestraft Elemente, die Tags oder Konzepte mit Elementen teilen, die Sie gerade überprüft haben, und fördert so die Verwendung von Interleaving. Für Elemente ohne Themenüberschneidung wird keine Strafe erhoben.
5. **Widerstandsstrafe ($P_{\text{Reibung}}$)**:
   Sammelt Widerstandspunkte aus aufgezeichneten Interaktionen:
   - Wiederholte Verschiebungen (+jeweils 0,10, begrenzt auf 4)
   - Schnelle Sprünge (+jeweils 0,10, begrenzt auf 4)
   - Abgebrochene Bewertungen (+jeweils 0,15, begrenzt auf 3)
   - Leerlaufdominanz (Leerlaufverweildauer übersteigt 50 % der Gesamtzeit ohne Interaktion, trägt bis zu +0,35 bei)
   Elemente, die Sie wiederholt meiden, werden sanft herabgestuft, wodurch sich Möglichkeiten ergeben, sie zu behalten oder zu teilen. Für nicht gemessene Artikel fallen keine Strafen an.

---

##### Die sechs Ranking-Regler

Sie können jede Dimension der Ranking-Formel in **Einstellungen → Intelligente Warteschlangen** oder über das Modal **Sitzung anpassen** feinabstimmen:

| Knopf | Reichweite | Standard | Zweck |
|---|---|---|---|
| **Speicherdringlichkeit** (`srsDecayWeight`) | „0,00“–„1,00“ | `0,40` | Wie stark überfällige und gefährdete Artikel nach oben gezogen werden. |
| **Zielrelevanz** (`goalRelevance`) | „0,00“–„1,00“ | `0,30` | Wie stark Elemente, die Ihrem aktiven Sitzungsziel entsprechen, nach vorne gezogen werden. |
| **Energieziel** (`energyTarget`) | `1`–`5` (Ganzzahl) | `3` | Ihre angestrebte kognitive Tiefe (1 = leichtes Überfliegen, 5 = dichte Primärquellen). |
| **Themenvielfalt** (`interleavingDiversity`) | „0,00“–„1,00“ | `0,20` | Wie stark sich wiederholende Themen verdrängt werden, um Abwechslung zu fördern. |
| **Beschneiden** (`pruningAggressiveness`) | „0,00“–„1,00“ | `0,10` | Wie aggressiv übersprungene und verschobene Elemente bestraft werden. |
| **Abwesenheits-Timeout** (`afkIdleTimeoutMs`) | `15`–`120` s | `45` s | Inaktivitätsschwellenwert, bevor die Verweilverfolgung pausiert und die Zeit als inaktiv markiert. |

Jede Schieberegleranpassung wird sofort wirksam, ohne dass eine Schaltfläche „Übernehmen“ erforderlich ist.

---

##### Kuratierte Voreinstellungen

Presets sind vorkonfigurierte Vektoren der sechs Regler. Sie können die Voreinstellungen über das Dropdown-Menü der Warteschlangen-Symbolleiste oder in den Einstellungen wechseln:

- **Deep Work Sprint**: Energieziel „4“, Zielrelevanz „0,50“, Themenvielfalt „0,10“. Maßgeschneidert für die gezielte Untersuchung dichter Primärquellen mit minimalem Themenwechsel.
- **Müde/mobiles Pendeln**: Energieziel „2“, Gedächtnisdringlichkeit „0,20“, Themenvielfalt „0,40“. Zeigt kurze, reibungslose Artikel und abwechslungsreiche Themen zum Lesen auf dem Weg zur Arbeit oder für energiesparende Sitzungen an.
- **Rücksichtslose Triage**: Beschneiden „0,60“, Erinnerungsdringlichkeit „0,40“. Bringt vermiedene und verschobene Elemente in den Vordergrund und erzwingt eine klare Entscheidung: behalten, in kleinere Auszüge aufteilen oder löschen.
- **Ausgewogene Entdeckung**: Erinnerungsdringlichkeit „0,35“, Zielrelevanz „0,25“, Themenvielfalt „0,25“, Beschneiden „0,15“, Energieziel „3“. Eine ausgewogene Vorgabe, die Bindung, Ziele und Vielfalt in Einklang bringt.

*Ehrlichkeit der Namensnennung*: Die Benutzeroberfläche zeigt den voreingestellten Namen nur an, wenn Ihre Regler genau mit seiner Definition übereinstimmen. Wenn Sie einen Schieberegler bewegen, wechselt das Abzeichen sanft, um benutzerdefinierte Einstellungen anzuzeigen.

---

##### Entscheidungsmodelle und Local-First-Datenschutz

Wählen Sie unter **Einstellungen → Intelligente Warteschlangen** einen Entscheidungsdienst. Die Warteschlange wird zunächst lokal sortiert. Der Dienst kann den Leseaufwand für eine begrenzte Vorauswahl einschätzen. Die lokale Zielbewertung wird nur dann durch eine Modellbewertung ersetzt, wenn Sie den Dokumentkontext für genau diesen Dienst und dieses Modell in der aktuellen App-Sitzung erlauben.

Mit Freigabe sendet Plethora das Sitzungsziel, den Dokumenttitel und einige begrenzte Textpassagen aus dem Original, darunter passende Stellen zum Ziel. Die Datei selbst, Markierungen, Notizen und Karteninhalte werden nicht gesendet. Von KI ausgeschlossene Dokumente werden übersprungen. Rein lokale Dokumente bleiben auf dem Gerät. Externe Dienste erfordern eine gesonderte Freigabe und HTTPS. Gibt es keine geeigneten Textstellen oder enthält sich das Modell, bleibt die lokale Zielbewertung bestehen. Fälligkeitstermine ändern sich nicht.

Wählen Sie **Laya Vega (long context)** und klicken Sie auf **Download & start**, um das Modell einzurichten. Beim ersten Start werden rund 1,84 GB Modelldaten und bei Bedarf die Laufzeitumgebung geladen. Die Dateien werden geprüft und wiederverwendet. Geben Sie den Dokumentkontext separat frei. Der Server läuft auf diesem Gerät und wird beim Beenden von Plethora gestoppt.

Für das lesergestützte Laya-0.5-Modell verwenden Sie **My local model server**, einen Laya-Server auf diesem Gerät mit installierten Vega- und Reader-Gewichten und die Modell-ID `vega`. Das verwaltete Laya-Profil nutzt weiterhin das kleinere klassische Modell.

---

##### Verweiltelemetrie und die adaptive Lernschleife

Plethora erfasst die **aktive Verweilzeit** statt der passiven Bildschirmzeit:
- Bei Inaktivität über das konfigurierte Zeitlimit hinaus (z. B. 45 Sekunden) wird die Nachverfolgung auf „Leerlauf“ umgestellt und die Leerlaufsperre wird rückwirkend aufgehoben, sodass verhindert wird, dass versehentliches Verlassen des Fensters Ihre Messwerte in die Höhe treibt.
- Sammelt Interaktionsnachweise wie erstellte Extrakte, Scroll-Traversierungstiefe und Exit-Aktionen (*extract-created*, *next-item*, *postpone*, *dismiss*, *re-prioritize*).

Die Hintergrundlernschleife nutzt diese Telemetrie zur Anpassung ohne Feinabstimmung des Modells:
- **Cluster-Werbung**: Wenn Sie längere Zeit ($\ge 1$ min) damit verbringen, Auszüge oder Hervorhebungen zu erstellen, werden die Sammlung und der semantische Themencluster des Artikels gefördert, wodurch relevantes Wissen schneller ans Licht kommt.
- **Widerstandsempfehlungen**: Ein Element, das $\ge 3$ Mal übersprungen wird, erhält einen **Split Candidate**-Vorschlag (der Sie auffordert, es aufzuschlüsseln). Ein Element mit einer Leerlaufzeit von $>50\%$ und keiner Interaktion erhält eine **Automatische Herabstufung**-Empfehlung. Bei beiden handelt es sich um benutzerorientierte Vorschläge. Beides ändert Ihre Artikel nicht automatisch.

---

##### Erklärbare Punkteaufschlüsselung

Keine Punktzahl in Plethora ist eine Black Box. In der Warteschlangenliste oder im Reader:
- Klicken Sie auf die Rangdetails oder das Positionsabzeichen eines beliebigen Elements (oder tippen Sie auf dem Mobilgerät auf das Zeilenmenü), um **Warum diese Position** anzuzeigen.
- Zeigt die zusammengesetzte Punktzahl $S(i)$ neben jedem der 5 Begriffe und ihren vorzeichenbehafteten Gewichtungen an.
- Für jeden Begriff wird ein Ehrlichkeitsstatusabzeichen angezeigt:
  - **GEMESSEN**: Direkt berechnet aus Live-Telemetrie oder Entscheidungsmodellauswertung.
  - **GESCHÄTZT**: Abgeleitet von deterministischen Heuristiken (z. B. Elementtypkomplexität).
  - **NICHT GEMESSEN**: Eingangssignal nicht verfügbar; hat sauber 0 beigetragen, ohne die Warteschlange zu verzerren.
- Wenn ein Ermüdungs-Herunterschalten aufgetreten ist, zeigt die Anzeige explizit Ihr effektives Energieziel neben dem ursprünglich festgelegten Ziel an.

---

##### Sitzungsziele verwalten

So legen Sie ein temporäres Lernziel für einen Lernblock fest:
1. Öffnen Sie die **Warteschlange** und klicken Sie auf **Sitzung anpassen** (oder auf das Schiebereglersymbol).
2. Geben Sie Ihr Ziel in die Eingabe **Sitzungsziel** ein (bis zu 200 Zeichen, z. B. *„Kardiovaskuläre Physiologie & Hämodynamik“*).
3. Alternativ können Sie auf einen Ihrer **Letzte Ziele**-Chips klicken, um ein vorheriges Ziel erneut anzuwenden.
4. Die Warteschlange wird sofort neu geordnet, um aktuell relevante Dokumente, Auszüge und Karteikarten nach vorne zu bringen.

### Tag-Aware Scheduling (TAS)

Tag-Aware Scheduling fügt der Überprüfungswarteschlange semantische Intelligenz hinzu.
Wenn in den Einstellungen aktiviert, führt TAS zwei Nachbearbeitungsdurchgänge durch
Ihre fälligen Posten, ohne die zugrunde liegenden SM-20/FSRS-Intervalle zu ändern:

- **Voraussetzungs-Gating**: Blockiert Elemente, deren Tag-Voraussetzungen nicht erfüllt sind
  hat den konfigurierten Reifeschwellenwert erreicht.  Grundlegendes Material ist
  stabilisiert, bevor fortgeschrittene Themen angezeigt werden.
- **Interferenz-Jitter**: Trennt Elemente, die Tags mit hoher Kohärenz teilen
  durch ein minimales Zeitfenster, wodurch semantische Interferenzen während der Überprüfung reduziert werden.

TAS ist **Opt-in** und **nicht-destruktiv** – Sie können es jederzeit deaktivieren
, um zur Standard-Warteschlangenreihenfolge zurückzukehren.  Blockierte oder verspätete Artikel bleiben erhalten
ihre ursprünglichen Fälligkeitstermine und -intervalle.

#### TAS aktivieren

1. Öffnen Sie **Einstellungen → Tag-basierte Planung**.
2. Schalten Sie **TAS aktivieren** ein.
3. Aktivieren/deaktivieren Sie optional die Funktionen **Interferenz** und **Voraussetzungen**.
   Subsysteme unabhängig voneinander.
4. Passen Sie jeden Schieberegler nach Ihren Wünschen an.

| Einstellung | Reichweite | Standard | Beschreibung |
|---|---|---|---|
| Mindestabstand | 0–24 Std. | 4 Std. | Stunden zwischen Elementen, die ein Tag mit hoher Kohärenz teilen |
| Kohärenzschwelle | 0,50–1,00 | 0,75 | Nur Tags mit Kohärenz ≥ this werden getrennt |
| Fälligkeitsverhältnis | 0,50–1,00 | 0,70 | Anteil der Elemente in einem Voraussetzungs-Tag, die ausgereift sein müssen |

#### Voraussetzungen einrichten

Mit den Tag-Voraussetzungen können Sie die Reihenfolge steuern, in der Themen angezeigt werden:

1. Öffnen Sie **Tag Management** (über das Medienfenster oder die Bibliothekssymbolleiste).
2. Klicken Sie oben auf die Schaltfläche **Voraussetzungen**.
3. Klicken Sie auf einen Tag-Namen, um ihn zur Bearbeitung auszuwählen.
4. Überprüfen Sie im Editorbereich die Tags, die **vorher** gelernt werden müssen.
   Die Elemente dieses Tags können in der Warteschlange angezeigt werden.
5. Klicken Sie auf **Voraussetzungen speichern**.

Das **Abhängigkeitsdiagramm** auf der rechten Seite visualisiert Beziehungen – Pfeile
Punkt vom Voraussetzungs- zum abhängigen Tag.  Zirkuläre Abhängigkeiten sind
erkannt und zum Zeitpunkt der Speicherung abgelehnt.

> **Hinweis**: Tags werden automatisch von Ihren vorhandenen Artikeln synchronisiert.
> Wenn ein Tag nicht angezeigt wird, markieren Sie zunächst einige Elemente und öffnen Sie dann Tag erneut
> Verwaltung – TAS erkennt und registriert sie.

#### Die Warteschlange lesen

Wenn TAS aktiv ist, wird im Warteschlangenkopf das Abzeichen „TAS aktiv“ angezeigt
mit Anzahl der bereitstehenden und gesperrten Artikel.

| Abzeichen | Mittel |
|---|---|
| 🟡 „Warten auf „Tag“-Reife (45 %)“ | Blockiert – ein vorausgesetztes Tag ist nur zu 45 % ausgereift |
| 🔵 „Verzögert, um Störungen mit „tag“ zu vermeiden“ | Verzögert – ein Element mit einem Tag mit hoher Kohärenz wurde kürzlich geplant |

#### Elemente erzwingen

Sie können TAS für einzelne Artikel überschreiben:

- Klicken Sie neben einem blockierten oder verzögerten Element auf den Link **Anzeige erzwingen**
  um es sofort zur aktuellen Überprüfungssitzung hinzuzufügen.
- Die Überschreibung ist nur sitzungsbezogen – das Element wird anhand von TAS erneut bewertet
  Regeln in der nächsten Sitzung.

#### Wie Kohärenz berechnet wird

Kohärenz misst, wie semantisch die Elemente eines Tags sind:

1. Verwenden Sie **Compute Semantic Graph** aus der Warteschlangenansicht.  Dies erfordert
   ein konfigurierter Einbettungsanbieter (OpenAI, Ollama, Cohere, OpenRouter).
2. Titel, Inhalt und Tags jedes Elements werden an den von Ihnen gewählten LLM gesendet
   Anbieter und ein Einbettungsvektor wird gespeichert.
3. Nach der Einbettung berechnet TAS automatisch den **Schwerpunkt** jedes Tags.
   (mittlerer Vektor aller Elemente mit diesem Tag) und **Kohärenz** (Durchschnitt
   paarweise Kosinusähnlichkeit dieser Elemente).
4. Kohärenzwerte werden im Tag-Management neben jedem Tag angezeigt.

Tags ohne Einbettungen werden als Kohärenz = 0 – Nein behandelt
Für diese Tags wird Interferenz-Jitter angewendet.

#### Tag-Reife

Ein Tag ist für einen Artikel **ausgereift**, wenn die SM-20/FSRS-Stabilität dieses Artikels vorliegt
erfüllt oder überschreitet den „maturityThreshold“ des Tags (Standard 0,8).  Die
Das Gesamtreifeverhältnis beträgt „matureCount / itemCount“.

- Fortschrittsbalken im Voraussetzungseditor zeigen den aktuellen Status jedes Tags an
  Fälligkeitsverhältnis.
- Voraussetzungs-Gating verwendet zur Entscheidung das konfigurierte „maturityRatio“.
  ob ein Voraussetzungs-Tag „erfüllt“ genug ist, um abhängig zu sein
  Tags zur Überprüfung.

#### Tipps

- **Beginnen Sie nur mit den Voraussetzungen**. Halten Sie Interferenz-Jitter ausgeschaltet, bis
  Sie haben die Einbettungspipeline ausgeführt und verfügen über Kohärenzwerte.
- **Granulare Tags verwenden**. `calculus.limits` → `calculus.derivatives` ist
  effektiver als ein breites „Infinitesimalrechnung“-Tag.
- **Beobachten Sie die Blockrate**. Wenn viele Artikel blockiert sind, verringern Sie die Laufzeit
  Verhältnis oder vereinfachen Sie das Voraussetzungsdiagramm.
- **Force-Show ist Ihr Sicherheitsventil**. Wenn TAS zu aggressiv ist für a
  Wenn Sie ein bestimmtes Element verwenden, erzwingen Sie die Anzeige – es werden keine zugrunde liegenden Planungsdaten beschädigt.

---

## Sprachenlernen

Verwenden Sie Plethora, um eine Sprache zu lernen, während Sie lesen, ansehen und rezensieren. Die Sprachfunktionen funktionieren über Dokumente, Videos, die Warteschlange und Lernpläne hinweg: Sie erstellen ein **Sprachprofil**, werfen einen Blick auf Wörter, wenn Sie ihnen begegnen, bitten einen **KI-Tutor** um Hilfe, üben mit **Schattieren, Diktat, Aussprache und Schreiben** und lassen sich von **Lernerbeweisen** vorschlagen, woran Sie als Nächstes arbeiten sollten.

### Sprachenlernen aktivieren

1. Öffnen Sie **Einstellungen → Sprachenlernen** und aktivieren Sie **Sprachenlernen**.
2. Öffnen Sie die Registerkarte **Sprachenlernen** und erstellen Sie ein **Sprachprofil**: Wählen Sie Ihre Zielsprache, Ihre Basissprache und eine geschätzte Kompetenz.
3. Konfigurieren Sie einen KI-Anbieter in den Einstellungen (Cloud oder lokal) – die Tutor-, Übersetzungs- und Schreibmodi benötigen einen. Sprachmodi (Shadowing, Diktat, Aussprache) benötigen zusätzlich einen Spracherkennungsanbieter (z. B. Groq) und eine Mikrofonberechtigung.

Profile steuern alles unten: Der KI-Lehrer passt sich an Ihren Wortschatz an und Dictionary Peek verfolgt Ihren Wissensstand pro Wort.

### Wörterbuch-Einblick

Wählen Sie ein beliebiges Wort oder eine beliebige Phrase in einem Dokument, Transkript oder Video aus:

- Das Popover **Language Peek** zeigt die Definition, Übersetzung, Aussprache und (sofern verfügbar) ein Satzbeispiel.
- **Memorize** sendet das Wort als Sprachentwurf an **Flashcard Studio**.
- **Extract** speichert es als Lernextrakt; **Wiedergabe** gibt den Originalton wieder, wenn eine ausgerichtete Aufnahme vorhanden ist.

### KI-Tutor

Der Tutor ist ein Konversationsassistent, der Ihr Niveau und den Text, den Sie studieren, versteht.

**Eine Tutorsitzung starten:**
- In einem Dokument: Wählen Sie einen Satz aus und wählen Sie dann **Tutor** (oder **Explain**) aus dem Auswahlmenü.
- Tippen Sie im Wörterbuch-Einblick auf **Erklären** des Wortes.
- In einem Video: Verwenden Sie die Schaltfläche **Tutor** für den aktuellen Satz.
- In der Warteschlange: Videoextrakt-Clips zeigen einen **Nachhilfelehrer fragen**-Chip.

**Modi:** Erklären, Rollenspiel, Umschreiben, Grammatik, Aussprache, Kollokation, Übersetzen, Minimalpaar, Konversation, Korrektur und Übung. In jeder Antwort wird angegeben, wie sie erstellt wurde – **geerdet** (aus Ihrem Quellmaterial), **generiert** oder **allgemein** – und welchen Datenschutzpfad sie verwendet hat (lokal oder Cloud; Cloud-Analyse erfordert Ihre Zustimmung).

**Sitzungsverlauf:** abgeschlossene Lehrerantworten werden in einem lokalen **Lehrerverlauf**-Bereich (die neuesten 50) gespeichert. Von dort aus können Sie eine einzelne Sitzung **löschen**, **alles löschen** oder den Verlauf als JSON-Datei **exportieren**. Das Löschen oder Exportieren wirkt sich nur auf Ihren lokalen Verlauf aus – Anbieterdaten werden nie geändert.

**Abbrechen und erneuter Versuch:** Stoppen Sie eine Antwort während des Vorgangs mit **Abbrechen**; Führen Sie dieselbe Anfrage mit **Retry** noch einmal aus.

### Übungsmodi

Der Bereich **Üben** (Registerkarte „Sprachenlernen“) bietet:

- **Schattierung** – nach nativem Audio wiederholen. Die Sitzung verwendet den Original-Audioclip aus dem Text oder Video, den Sie studiert haben, sofern einer verfügbar ist, und greift ansonsten auf Text-to-Speech zurück.
- **Diktieren** – Hören Sie zu und geben Sie ein, was Sie hören, und verwenden Sie dabei denselben Original-Audiobereich.
- **Aussprache** – Vergleichen Sie Ihre Aufnahme mit der Zielaussprache.
- **Schreiben** – Antworten schreiben und Korrekturen erhalten.
- **Sprachgespräch** – chatten Sie laut mit dem Tutor.

Versuche werden im Übungs-Hub unter **Letzte Versuche** angezeigt.

### Video- und Medienausrichtung

In einem Video erhält jeder Satz eine eigene Kontrollzeile: **Wiederholung**, **Schleife**, **Auto-Pause**, **Übersetzen**, **Mein**, **Tutor** und **Üben**. Replay bevorzugt den **Originalton** an der genauen Satzposition; Wenn die Aufzeichnung fehlt, veraltet, mehrdeutig oder nicht vertrauenswürdig ist, wird auf Text-to-Speech zurückgegriffen. **Meine** erstellt einen Karteikartenentwurf, der den **Medienbereich** des Clips beibehält, sodass die Karte genau merkt, wo im Video sie herkommt. Bei Übungsstarts wird derselbe Bereich wiederverwendet, sodass bei Schatten- und Diktataufnahmen der richtige Clip abgespielt wird.

### Flashcard Studio

Sprachentwürfe kommen in Flashcard Studio aus **Memorize** (Wörterbuch-Einblick), **Mine** (Video) und Sprachübungen an. Entwürfe behalten ihre **Herkunft** – das Quelldokument oder Video, den genauen Medienbereich und das Sprachprofil –, sodass Sie eine Karte immer dorthin zurückverfolgen können, wo Sie sie gefunden haben.

### Studienpläne

Studienpläne gehen Hand in Hand mit dem Sprachenlernen:

1. Verknüpfen Sie beim Erstellen oder Bearbeiten eines Plans ein **Sprachprofil** (und legen Sie optional eine Zielkompetenz und einen Sprachschwerpunkt fest).
2. Öffnen Sie den Plan und suchen Sie nach dem Bereich **Lernendevidenz**. Es vergleicht die Ziele des Plans mit Ihren tatsächlichen Lerndaten und empfiehlt die nächsten Schritte:
   - **Vokabularabdeckung** – wenn sich die Begriffe eines Ziels kaum mit Ihrem bekannten Vokabular überschneiden.
   - **Übungsauffrischung** – wenn Sie in den letzten zwei Wochen nur wenige akzeptierte Übungsversuche hatten.
   - **Flashcard-Mining** – wenn Ihre sprachgebundene Flashcard-Sammlung noch klein ist.
3. Jede Empfehlung verfügt über eine Schaltfläche **Sprachenlernen öffnen**, die direkt zur Registerkarte Sprachenlernen führt.

---

## Studienpläne und geführte Lesepfade

Verwandeln Sie Ihre Bücher, Artikel und Transkripte in einen strukturierten, objektiven Lehrplan mit **Studienplänen** und **Geführten Lesepfaden**.

### Studienwarteschlangen-, Listen- und Diagrammansichten

Wechseln Sie auf der Registerkarte **Lehrplanübersicht** eines beliebigen Studienplans zwischen drei komplementären Ansichten:

- **Warteschlange**: Ihre schrittweise **Lernwarteschlange**, die die nächste empfohlene Leseaufgabe („Weiterlernen“), die geschätzte Lesezeit, anstehende Aufgaben, blockierte Voraussetzungen und abgeschlossene Elemente hervorhebt.
- **Liste**: Durchsuchen und bearbeiten Sie Lehrplanknoten, Lernziele und verknüpfte Lesepassagen.
- **Grafik**: Visualisieren Sie die Abhängigkeiten der Voraussetzungen über Themen hinweg in einem interaktiven Lehrplandiagramm.

### Einen Lernpfad erstellen und anpassen

1. Öffnen Sie einen Studienplan und wählen Sie unter **Lehrplanübersicht** die Ansicht **Warteschlange** aus.
2. Klicken Sie auf **Studienpfad generieren** (oder **Studienpfad neu erstellen**, nachdem Sie Quellen oder Ziele bearbeitet haben).
3. Plethora analysiert die Struktur Ihrer ausgewählten Quelldokumente – filtert automatisch Inhaltsverzeichnisse, Bibliografien und gelegentliche Erwähnungen heraus – und ordnet jedes Lernziel kohärenten, nach Voraussetzungen geordneten Lesesegmenten zu.
4. Klicken Sie auf **Vorschau anzeigen und Spur bearbeiten**, um die Herkunft des Segments zu überprüfen, alternative Passagen auszutauschen, die manuelle Reihenfolge anzupassen, Elemente zurückzustellen oder irrelevante Übereinstimmungen zu melden.

### Geführter Lesemodus

Wenn Sie auf **Geführtes Lesen starten** klicken, wird die zugewiesene Passage direkt im Dokument-Viewer mit einer speziellen Seitenleiste **Geführtes Lesen** geöffnet:

- **Zugewiesene Grenzen und Kontext**: Zeigt die Start-/Endabschnittsmarkierungen, die geschätzte Dauer und den Grund an, warum dieses Segment für das Lernziel ausgewählt wurde.
- **Fortschrittsverfolgung**: Verfolgt Ihren Lesefortschritt innerhalb des zugewiesenen Bereichs (Sie können jederzeit über die Grenzen hinaus weiterlesen).
- **Warteschlangennavigation („Vorherige“ / „Weitere“)**: Wechseln Sie direkt zwischen den Leseaufgaben in Ihrem Studienplan, indem Sie die Steuerelemente **Vorherige** / **Nächste** (oder **Weiter: \<Thema\>**) verwenden, ohne zur Registerkarte „Studienpläne“ zurückzukehren.
- **Notizen, Auszüge & Socratic Tutor**: Erfassen Sie beim Lesen Notizen/Auszüge oder öffnen Sie das permanente **Assistenten**-Panel (dessen Konversationen pro Dokument und Video gespeichert werden).

### Multiple-Choice-Verständnisprüfungen

Nachdem Sie eine Leseaufgabe abgeschlossen haben, klicken Sie auf **Lesung beenden → Verständnis prüfen**, um einen einfachen **Verständnistest (formativ)** zu öffnen:

- **Standardmäßig Multiple Choice**: Stellt eine Multiple-Choice-Frage mit 4 Optionen („A“–„D“) dar, die auf der Passage basiert, die Sie gerade gelesen haben (KI-generiert, wenn ein Anbieter konfiguriert ist, mit einem deterministischen Offline-/datenschutzsicheren Fallback).
- **Flexible Fragewinkel**: Wechseln Sie zwischen *Erklären Sie mit Ihren eigenen Worten*, *Anwenden auf ein neues Beispiel*, *Unterscheiden Sie verwandte Ideen*, *Dem Argument nachgehen*, *Erkennen Sie ein Missverständnis* und *Quellenbasierte Synthese*, oder klicken Sie auf **Neue Frage**.
- **Optionaler schriftlicher Modus**: Klicken Sie jederzeit auf **Meine eigene Antwort schreiben**, wenn Sie lieber eine Erklärung in freier Form eingeben möchten.
- **Sofortiges Feedback und nächste Aufgabe**: Wenn Sie Ihre Antwort überprüfen, wird die richtige Option hervorgehoben, die Begründung erläutert und eine Schaltfläche **Weiter: \<Thema\>** angezeigt, um direkt zur nächsten Leseaufgabe zu gelangen. Formative Prüfungen verändern niemals Ihre formalen Prüfungsnoten oder FSRS-Lernkartenintervalle.

### Gezielte Sanierungs- und Bewertungsberechtigung

- **Gezielte Korrektur**: Nicht geschlossene Lernlücken werden automatisch als Korrekturelemente in Ihrer Studienwarteschlange angezeigt und verweisen auf die erforderlichen Konzepte oder die entsprechende Passage.
- **Bewertungsberechtigung**: Verfolgen Sie die Bereitschaft für formelle Studienplanbewertungen gemäß den Richtlinien **Geführt**, **Offen** oder **Test-Out**.

### Lektionen und Einstiegstest

Öffne einen Entwurf oder einen veröffentlichten Plan, wähle ein Thema und klicke auf **Start lesson** (Lektion starten). Die Lektion öffnet sich in einer breiten Ansicht. Verknüpftes Material kannst du über **View source** anzeigen oder über **Pin source** anheften. Schreibe deine Begründung oder nutze, falls angeboten, **Practice with choices**. Die Fragen richten sich nach Thema und Lernziel. Mit **Check starting point** kannst du freiwillig eine Voraussetzung oder, falls keine verfügbar ist, das aktuelle Thema prüfen. Erkennt der Tutor eine Lücke in deiner Begründung, erklärt er das Konzept und stellt eine neue Aufgabe ohne Hinweise. Richtiges Raten reicht nicht als Verständnisnachweis. Unfertige Tests und Lernnachweise bleiben auf diesem Gerät und können künftige Übungen beeinflussen. Sie ändern weder offizielle Bewertungen noch den Abschlussstatus eines Themas. Lässt sich der Test nicht öffnen, prüfe das konfigurierte Modell und die verknüpfte Quelle. Versuche es erneut oder gehe mit **Keep studying** zur Lektion zurück. Bei einer Zeitüberschreitung versuche es später erneut oder wähle ein anderes konfiguriertes Modell.


Wähle nach der Erklärung **Try a variation**, um das Gelernte ohne Hinweise auf eine neue Situation anzuwenden. Besteht noch eine Lücke, wähle **Practice this prerequisite** oder **Practice this idea**. Wenn deine Begründung zeigt, dass du das Konzept verstanden hast, schlägt Plethora die nächste verknüpfte Voraussetzung vor oder kehrt mit **Continue to the lesson** zur ursprünglichen Aufgabe zurück. Dafür musst du den themenbezogenen Tutor nicht öffnen.
Für textbasierte Betreuung in Lernplänen merkt sich Plethora deine Zustimmung auf diesem Gerät, solange Modell, Endpunkt und Anfragebudget gleich bleiben. Das gilt für freigegebene Lektionstexte und Begründungen, die du für Feedback absendest. Ein anderes Modell oder ein anderer Endpunkt erfordert eine neue Zustimmung. Unter **Check starting point** kannst du gespeicherte Zustimmungen mit **Forget saved lesson model approvals** löschen.

**Gemischte Wiederholung.** Tests zum Ausgangspunkt legen Themen auf diesem Gerät in die Warteschlange des Lernplans. Offene Themen kommen am nächsten Tag zurück; bei erfolgreichem Abruf wächst der Abstand. Starte die gemischte Wiederholung in der Planübersicht oder im Editor, wenn Themen fällig sind. Eine neue Aufgabe fragt nach deiner Antwort und Begründung, ohne das Konzept zu nennen. Das Modell wird erst beim Erstellen eines Problems oder beim Absenden der Antwort aufgerufen. Du kannst eine Aufgabe später fortsetzen oder morgen wiederholen. Noten und Datenschutzeinstellungen bleiben unverändert.

**Persönliche Voraussetzungen.** Öffne im Lernplan **Lehrplanübersicht → Graph**, wähle ein Thema und klappe **Persönliche Voraussetzungen** auf. Fordere Vorschläge an, prüfe Begründung und Belegstelle und behalte sinnvolle Verbindungen. Gespeicherte Verbindungen erscheinen im Graphen und helfen bei Einstiegschecks; Ergebnisse anderer Lektionen desselben Plans können wiederverwendet werden. Du kannst die Verbindungen jederzeit entfernen. Lehrplan, Noten und andere Geräte bleiben unverändert. Bibliotheksbasierte Pläne benötigen aktuelle Quellen; Vorschläge aus reinem Modellwissen sind als ungeprüft gekennzeichnet. Graphvorschläge benötigen eine eigene Zustimmung für die Cloud, da sie weitere Thementitel enthalten. Einstiegschecks und gemischte Wiederholungen teilen die Zustimmung bei gleichem Modell, Endpunkt und Budget.

**Mit einem Ziel beginnen.** Beschreibe im Lernplan, was du verstehen möchtest, und öffne eine passende Lektion. Das Ziel wird weder gespeichert noch gesendet. Unter **Einstieg prüfen** kannst du bei mehreren Voraussetzungen einen Schwerpunkt wählen. Bei einer belegbaren Lücke kann die Lektion vor einer neuen Variante einen freiwilligen Kurzcheck zum fehlenden Konzept anbieten.

**Argumentation aus früheren Lektionen.** Nach einer erfolgreichen quellenbasierten Variante kannst du eine Aussage, deine Begründungsschritte und die Belegstelle speichern. Öffne in einer späteren Lektion **Argumentation aus früheren Lektionen**, um sie anzusehen oder gezielt einzubeziehen. Wenn du es erlaubst, kann die Notiz in anderen Plänen mit derselben verifizierten Quelle erscheinen. Sie bleibt auf diesem Gerät und ändert keine Noten.

**Eigenständiges Üben und Nebenfragen.** Wähle im Graphen ein Thema für offene Übungsfragen, ohne Noten oder Wiederholungstermine zu ändern. Diktierte Antworten kannst du vor dem Absenden prüfen. Deine Sicherheitseinschätzung ist freiwillig. Nebenfragen haben pro Schritt ein eigenes Gespräch; der Lösungsschlüssel wird nicht gesendet. Für Cloud-Nebenfragen ist eine eigene Zustimmung erforderlich.

**Mit einem freien Lernziel beginnen.** Öffne die freie Lerneinheit in den Lernplänen und beschreibe, was du lernen möchtest. Du kannst Material einfügen und den vorgeschlagenen Lernweg prüfen oder überarbeiten. Bestehende Lernpläne und Noten bleiben unverändert. Modellwissen ist nicht dasselbe wie eine geprüfte Bibliotheksquelle.

**Den Argumentationsgraphen erweitern.** Du kannst erlauben, dass erfolgreiche quellenbasierte Checks den Graphen auf diesem Gerät erweitern. Begründungen bleiben mit Aussagen und Belegstellen verbunden. Dadurch wird keine zusätzliche Modellanfrage ausgelöst. Du kannst Einträge prüfen, löschen oder für andere Pläne mit derselben geprüften Quelle freigeben.

**Diktieren unter Linux.** Das AppImage verwendet die Audioaufnahme von PipeWire und ein installiertes lokales Whisper-Modell. Wähle ein Mikrofon als Systemeingang. Fehlen die Audio-Werkzeuge oder ein lokales Sprachmodell, ist Diktieren nicht verfügbar. Der Ton bleibt auf dem Gerät; du prüfst den Text vor dem Absenden.

### Eine Textstelle üben

Markiere im Reader eine passende Textstelle und wähle **Practice this passage** (in der kompakten Leiste **Practice**), danach **Generate practice**. Sage das Ergebnis voraus, lies die Erklärung und löse eine Variante. Markiert das PDF fremden Text mit, wähle einen kleineren Ausschnitt. Fehlen Belege für die Übung, wähle eine längere, passendere Stelle. Prüfe vor einer Cloud-Freigabe die übermittelten Daten und das Ausführungsbudget. Du kannst die Freigabe für dieses Modell und diesen Endpunkt auf diesem Gerät speichern oder über **Forget saved model approval** widerrufen. Sie deckt nicht das Senden deiner optionalen schriftlichen Begründung für Rückmeldungen ab. **Esc** oder ein Klick außerhalb des Dialogs führt zum Reader zurück.

### Diagramme in Antworten und PDF-Abbildungen

Stell im **Assistant**, in **Fragen** oder bei einem unterstützten Tutor im Lernplan eine normale Frage. Das Modell kann ein Diagramm ergänzen, ohne dass du darum bittest. **Expand diagram** vergrößert es. Möglich sind Abläufe, Beziehungsgraphen, Kraftdiagramme für schiefe Ebenen, quadratische Funktionsgraphen und 2D-Molekülstrukturen. Frag etwa „Wie sieht Aspirin aus?“ und wähle **Look up structure**. Plethora sendet nur den Namen der Verbindung an PubChem, nicht den Chat oder das Dokument, und zeigt den Quelldatensatz neben der Struktur. Plethora zeichnet die geprüfte Struktur nach Möglichkeit als skalierbare SVG-Grafik; andernfalls kennzeichnet die App das PubChem-Referenzbild. Wähle bei mehreren Treffern den passenden Datensatz. Einige gängige Strukturen sind offline verfügbar; weitere brauchen eine Verbindung und einen verwendbaren PubChem-Datensatz. Ohne Treffer wird keine Struktur geraten. Prüfe generierte Diagramme und Gleichungen anhand der Quelle.

Wähle in der PDF-Werkzeugleiste **Explain figure** und ziehe auf einer Seite einen Rahmen um die Originalabbildung. Prüfe den Ausschnitt, wähle ein aktiviertes Modell mit Bildverarbeitung und fordere die Erklärung an. Nummerierte Pfeile sind optional. Ein unterstütztes Ollama-Bildmodell auf dem Gerät hält den Ausschnitt lokal. Beim Klick auf **Send crop and explain** erhält das Cloud-Modell nur den gezeigten Ausschnitt. Reine Textmodelle werden nicht angeboten. Ist Ollama noch beschäftigt, brich ab und versuche es später erneut. Von KI ausgeschlossene Dokumente sind gesperrt; Nur-lokal-Regeln blockieren Cloud-Modelle.

**SVG: Diagramme direkt lesen und exportieren.** Fragen Sie unter **Fragen**, im **Assistant** oder in einem unterstützten Lernplan-Tutor: „Zeige, wie die binäre Suche den Suchbereich eingrenzt.“ Das 2D-Diagramm erscheint direkt in der Antwort, ohne **Zeig es mir**. Über **Expand** öffnen Sie die größere Ansicht. Wenn verfügbar, exportieren **SVG** und **PNG** eine Vektor- bzw. Rastergrafik.

**Interaktives 3D: das Objekt aus anderen Blickwinkeln betrachten.** Fragen Sie: „Zeige zwei spiegelbildliche tetraedrische Moleküle mit H, F, Cl und Br. Lass mich beide drehen, um zu sehen, warum sie sich nicht zur Deckung bringen lassen.“ Ist eine Szene verfügbar, wählen Sie **Zeig es mir** neben der passenden Textstelle. Ziehen Sie zum Drehen der Ansicht, zoomen Sie und probieren Sie die Bedienelemente der Szene aus. Nicht jede Frage braucht Tiefe oder Bewegung; dann reichen ein 2D-Diagramm oder Text.

**Eine Textstelle visualisieren.** Markieren Sie einen Absatz und wählen Sie per Rechtsklick **Visualize (3D / Diagram)**. Probieren Sie es mit einem Abschnitt darüber, wie die Neigung der Erde den Sonneneinfall im Jahresverlauf verändert. Mit **Esc** kehren Sie zur Textstelle zurück. Hier entsteht eine neue Illustration; **Explain figure** in der PDF-Werkzeugleiste erklärt dagegen eine vorhandene Abbildung.

**Das Modell einmal auswählen.** Wählen Sie unter **Einstellungen → KI** → **Default AI model** einen eingerichteten Anbieter mit Modell für Fragen und den Assistant-Chat. Die Schritte unter **Interactive 3D** übernehmen es normalerweise über **Use default**. Wählen Sie nur bei Bedarf ein anderes Modell für einen einzelnen Schritt. Die Bildprüfung braucht ein bildfähiges Modell; manche anderen KI-Werkzeuge haben eigene Einstellungen.

**Was die Diagrammprüfung leistet.** Plethora kann ein Diagramm lokal prüfen und, sofern Einstellungen und Zustimmung es erlauben, ein Bildmodell zur Prüfung und Korrektur einsetzen. Bei strenger Prüfung kann das Diagramm ausgeblendet bleiben, wenn keine Prüfung möglich ist oder es nicht besteht. Die Textantwort kann trotzdem verfügbar sein. Eine Online-Prüfung kann das gerenderte Bild und zugehörigen Text an den Anbieter senden und dessen Kontingent nutzen. Sie garantiert keine wissenschaftliche Richtigkeit.

**PDF-Ausschnitte und Nutzungslimits.** Auf dem Desktop kann ein bildfähiges Modell Ihres ChatGPT-Tarifs den Ausschnitt ohne separaten API-Schlüssel erklären. Prüfen Sie die Vorschau: Zur Erklärung wird nur der Ausschnitt gesendet, nicht das ganze PDF oder der umgebende Text. Meldet ChatGPT ein Limit, bleibt der Ausschnitt sichtbar. Über **Manage ChatGPT usage** prüfen Sie Ihr Kontingent; Plethora wechselt nicht automatisch den Anbieter.

### Optionale Sprachprofile

Bei aktiviertem Sprachenlernen sind die Sprachprofil-Einstellungen im Plan zunächst eingeklappt. Wähle **None** und speichere, um das Profil vom Plan zu trennen. Zum Ausblenden in allen Plänen deaktiviere **Show language-learning tools in readers** unter **Einstellungen → Sprachenlernen**.

---

## Analysen und Fortschrittsverfolgung

### Dashboard-Übersicht

Die Registerkarte **Analytics** vereint geführte Lernsitzungen, Wiederholungsprüfungen in Abständen, inkrementelles Lesen, Medienwiedergabe, Focus-Timer-Sitzungen und Lernpläne in einem einzigen lokal ausgerichteten Analysearbeitsbereich. Verwenden Sie die obere Filterleiste, um zwischen sieben Abschnitten zu wechseln – **Übersicht**, **Lernsitzungen**, **Erinnerung und Rezensionen**, **Lesen und Medien**, **Studienpläne** und **Gewohnheiten und Ziele** sowie **Einblicke ins Lernen** – und jede Ansicht nach voreingestelltem Datum aufzuteilen (**Heute**, **Gestern**, **Letzte 7 Tage**, **Letzte 30 Tage**, **Letzte 90 Tage**, **Dieses Jahr**, **Alle Zeiten** oder **Benutzerdefiniert**).

**Heutige Horizont- und Studienpläne-Brücke:**
- **Top-Down-Meilensteine**: Zeigt aktive Studienpläne, bevorstehende Lehrplanthemen und ausstehende Beurteilungen mit einem 1-Klick-Starter für **Lebenslauf-Meilensteine** an.
- **Bottom-Up Organic Discovery**: Zeigt fällige FSRS-Bewertungen und Auszüge mit hoher Priorität mit einem 1-Klick-Launcher **Warteschlangensitzung starten** an.
- **Schwache Konzepte in die Warteschlange einfügen**: Klicken Sie auf einer beliebigen Wissenslückenkarte auf **Schwache Konzepte in die Warteschlange einfügen**, um einen Auszug mit hoher Dringlichkeit („Priorität 8“) und eine verknüpfte Karteikarte aus der zugrunde liegenden Quellpassage zu erzeugen.

**Wichtige Kennzahlen und Kennzahlenherkunft:**
- **Aktive Lernzeit**: Monotone, überlappende aktive Lerndauer über geführte Sitzungen und eigenständige Oberflächen hinweg (ohne Leerlaufzeit, Pausen und Schlaflücken)
- **Heute fällige Karten**: Nummer wartet auf Überprüfung
- **Gesamtkarten**: Alle Karten im System
- **Rückruf-/Retentionsrate**: Erinnerungsrate (wenn im ausgewählten Bereich keine bewerteten Bewertungen vorhanden sind, zeigt Plethora *Nicht verfügbar* an, anstatt „0 %“ zu erfinden)
- **Studiensträhne**: Aufeinanderfolgende Aktivitätstage
- **Gelernte Karten**: Gesamtzahl der erstellten Karten

### Lernsitzungen und Geschichte

Im Abschnitt **Lernsitzungen** wird ein dauerhafter, durchsuchbarer Verlauf Ihrer geführten Lernsitzungen gespeichert:

- **Sitzungsliste und Filterung**: Filtern Sie historische Sitzungen nach Datumsbereich, Voreinstellung, Lebenszyklusstatus (abgeschlossen, vorzeitig beendet, unterbrochen oder beendet) oder Suchabfrage.
- **Aufschlüsselung der Sitzungsdetails**: Klicken Sie auf eine beliebige Sitzung (oder wählen Sie **Sitzungsdetails anzeigen** aus einer Zusammenfassung des Sitzungsabschlusses), um geplante vs. aktive, pausierte und Pausendauern, die eingefrorene Voreinstellung und den Snapshot der Timing-Richtlinien, Abschlussgründe und Fortschritt pro Aktivität, direkte Links zu zugrunde liegenden Dokumenten oder Decks sowie einen Vergleich mit Ihren historischen Sitzungen zu überprüfen.

### Aktivitätsdiagramme und Lesen/Medien

**Übersicht und Aktivitätsdiagramme:**
- **30-Tage-Aktivitäts- und Bewertungs-Heatmap**: Balkendiagramm und Kalender-Heatmap mit täglichen Bewertungen und aktiver Lernzeit, farbcodiert nach Bewertung (Wieder/Schwer/Gut/Einfach)
- **Lernkurve**: Liniendiagramm, das die Gesamtzahl der Karten und das Wachstum der Wissensdatenbank im Laufe der Zeit zeigt
- **Lesen und Medien**: Fasst die aktive Zeit und den Fertigstellungsfortschritt für Dokumente, Auszüge, Videoplayer, Podcasts, Hörbücher und Focus Timer-Sitzungen zusammen
- **Studienpläne**: Verfolgt den Abschluss von Lehrplanmeilensteinen, Bewertungsergebnisse und den Fortschritt des geführten Lesens

### Speicher- und Rezensionsstatistik

**Bewertungsstatistiken:**
- Gesamtzahl der abgeschlossenen Bewertungen und Verteilung der Bewertungen (Wieder / Schwer / Gut / Leicht)
- Bewertungen pro Tag, Woche oder Monat
- Deduplizierte Abrechnung: Bewertungen, die im Rahmen einer geführten Sitzung abgeschlossen wurden, werden sowohl für die Zusammenfassung dieser Sitzung als auch für Ihren gesamten Bewertungsverlauf ohne Doppelzählung berücksichtigt

**Kartenstatistiken:**
- Gesamtzahl der Karten nach Kategorie und Typ (Lernkarte, Lückentext, Fragen und Antworten, Bildverdeckung)
- Neue vs. ausgereifte Karten, Knowledge Health und das **Leech Dashboard**

**Scheduler-fähige Algorithmusmetriken (FSRS / SM-20):**
- Durchschnittliche Stabilität und Schwierigkeit
- Vorhergesagte Abrufbarkeits- und Vergessenskurve
- **Prognosesimulator**: Arbeitsaufwand für die bevorstehende Überprüfung des Projekts

### Kategorieaufschlüsselung

Leistung nach Themenbereich anzeigen:

- Karten pro Kategorie
- Retentionsrate pro Kategorie
- Aktivitätsniveau pro Kategorie
- Identifizieren Sie Stärken/Schwächen

### Gewohnheiten, Ziele und Erfolge

**Versionierte Ziele festlegen:**
1. Öffnen Sie **Analytics** → **Gewohnheiten und Ziele**
2. Legen Sie tägliche/wöchentliche Ziele für zu überprüfende Karten, aktive Lernminuten oder abgeschlossene Sitzungen fest
3. Bei der historischen Zielerreichung wird die zu jedem vergangenen Datum aktive Zielversion berücksichtigt, sodass die Änderung eines Ziels heute die frühere Einhaltung nicht neu schreibt
4. Verfolgen Sie Fortschrittsindikatoren und Konsistenzstreifen

**Studienstränge:**
- Aufeinanderfolgende Tage mit qualifizierender Lernaktivität
- Aktuelle und längste Streaks werden auf dem Dashboard angezeigt

### Personalisierte Lerneinblicke

Der Abschnitt **Learning Insights** generiert offline deterministische Beobachtungen aus Ihrem lokalen Lernverlauf, ohne Daten an externe Server zu senden:

- **Sechs umschaltbare Kategorien**: Filtern Sie Erkenntnisse nach **Fortschritt**, **Gedächtnis**, **Gewohnheiten**, **Gleichgewicht**, **Studienpläne** und **Ziele**.
- **Stichprobengröße und Validitäts-Gating**: Einblicke zeigen Konfidenzniveaus und Stichprobenzahlen an („n=...“) und werden automatisch unterdrückt, wenn der Verlauf zu klein ist (z. B. weniger als 5 geführte Sitzungen oder 20 bewertete Bewertungen), um irreführende Schlussfolgerungen zu vermeiden.
- **Verwerfen und Einstellungen**: Einzelne Einblicke verwerfen oder ganze Kategorien jederzeit deaktivieren. (Optionale Schlaf- und zirkadiane Korrelationen bleiben im separaten Health Vault unter **Schlaf-Tracking und Lerneinblicke** isoliert.)

### Dateneigentum, Export und Datenschutz

Alle Lernanalysen werden lokal und offline ausgeführt. Über **Analytics** → **Übersicht** (**Dateneigentum, Export und Datenschutz**) oder **Analytics** → **Exportieren** können Sie:

1. **JSON exportieren** oder **CSV exportieren**: Laden Sie ein vollständiges Analysepaket für den aktiven Datumsbereich und die Filter herunter (oder exportieren Sie druckbare zusammenfassende **PDF**-Berichte).
2. **Sitzungsverlauf löschen**: Löschen Sie gespeicherte Aufzeichnungen geführter Sitzungen und aktiver Zeitintervalle, ohne dass sich dies auf Ihre „review_results“ oder Ihren Planerstatus auswirkt.

---

## Schlaf-Tracking und Lerneinblicke

Verknüpfen Sie Ihren Schlafverlauf, Ihre zirkadianen Rhythmen und Ihre physiologische Telemetrie direkt mit Ihrer Lernleistung auf der Registerkarte **Learning Insights** (zugänglich über das HeartPulse-Symbol in der Desktop-Symbolleiste oder über die mobile Navigation).

Inspiriert von Dr. Piotr Woźniaks klassischem SleepChart in SuperMemo modernisiert Plethora die Schlaf- und zirkadiane Verfolgung, indem es objektive Schlafbeobachtungen mit räumlicher Wiederholungsspeicherung (FSRS-7), Lesesitzungen und der Beherrschung von Lernplänen kombiniert.

### Dashboard und interaktives Schlafdiagramm

Das **Schlafdiagramm** visualisiert Ihren Schlaf- und Lernverlauf auf einer einheitlichen, mehrmonatigen interaktiven Zeitleiste:

- **Biologische Verankerung des Aufwachdatums**: Schlafepisoden sind am biologischen Aufwachdatum (Zeitzone und Sommerzeit-sicher) verankert, wodurch sichergestellt wird, dass der Nachtschlaf und die Mittagsschläfchen dem richtigen kognitiven Tag zugeordnet werden.
- **Schlafstadien und Nickerchen**: Zeigt detaillierte Schlafstadien (Tiefschlaf, REM-Schlaf, Leichtschlaf und Wachschlaf) sowie Nickerchen am Tag und Schlafunterbrechungen an.
- **Überlagerungen von Lernsitzungen**: Überlagert Sitzungen zur Durchsicht von Lernkarten, Lesesitzungen und Bewertungsversuche direkt auf der Zeitleiste und zeigt genau an, wann Sie im Verhältnis zu Ihren Schlafblockaden und Ihrer zirkadianen Phase gelernt haben.
- **Datumsprüfung und Konfliktlösung**: Klicken Sie auf einen beliebigen Tag, um detaillierte Messwerte, Schlafphasenaufschlüsselung, Quellenherkunft und etwaige Diskrepanzen zwischen mehreren Geräten zu prüfen.

### Zirkadiane und Schlafintelligenz

Plethora analysiert die Qualität und das Timing des Schlafs, ohne dass eine klinische Ausrüstung erforderlich ist:

- **Sleep Regularity Index (SRI)**: Misst die tägliche Konsistenz Ihres Schlafplans (berechnet die Wahrscheinlichkeit, dass Sie sich im Abstand von 24 Stunden im gleichen Zustand befinden – schlafend vs. wach). Eine höhere Regelmäßigkeit korreliert stark mit einer stabilen kognitiven Leistung.
- **Borbély-Zwei-Prozess-Modell**: Zeigt eine explorative, nichtklinische Wachsamkeitssimulation an, die homöostatischen Schlafdruck (Prozess S) und zirkadiane Wachsamkeit (Prozess C) kombiniert, um Ihre natürlichen Spitzenlernfenster und zirkadianen Einbrüche hervorzuheben.
- **Schlafdauer und -schuld**: Verfolgt die Gesamtschlafmenge im Vergleich zu Ihrem Ausgangswert, um akuten Schlafmangel und Erholung zu überwachen.
- **Physiologische Erholung**: Visualisiert die Herzfrequenzvariabilität über Nacht (HRV mit getrennter RMSSD- und SDNN-Verfolgung) und die Ruheherzfrequenz (RHR), um die autonome Erholung und Bereitschaft widerzuspiegeln.

### Lernleistung und Gedächtniskorrelation

Anstatt davon auszugehen, dass Korrelation gleich Kausalität ist, wendet Plethora konservative statistische Methoden an, um zu bewerten, wie sich Ihr Schlaf auf die Gedächtnisleistung auswirkt:

- **FSRS-7-Recall-Residuen**: Für jede Flashcard-Überprüfung berechnet Plethora „observed_recall – vorhergesagte_retrievability“ chronologisch vor der Bewertung. Dadurch wird der physiologische Effekt des Schlafes vom Alter der Karte und den inhärenten Schwierigkeiten isoliert.
- **Antwortlatenz**: Analysiert die winsorisierte Protokolllatenz, um die Rückrufgeschwindigkeit und den Abrufaufwand in verschiedenen Schlafzuständen zu messen.
- **Confounder-bereinigte Analyse**: Kontrollen für tageszeitliche zirkadiane Rhythmen („sin“/„cos“), Kartenschwierigkeit und vorherige 24-Stunden-Lernarbeitsbelastung mittels multipler Regression innerhalb einer Person.
- **Evidence Inspector**: Klicken Sie auf **Inspect Evidence** für ein beliebiges persönliches Muster, um Stichprobengrößen, tageweise geclusterte Block-Bootstrap-Konfidenzintervalle und die Steuerung der Benjamini-Hochberg-False-Discovery-Rate (FDR) zu überprüfen. Plethora markiert ausdrücklich Assoziationen, bei denen die Daten unzureichend sind, anstatt voreilige Schlussfolgerungen zu ziehen.
- **Study Plan Health Insights Card**: Eingebettete Gesundheitszusammenfassungen werden in den Ansichten „Study Plan Progress“ und „Home“ angezeigt und zeigen, wie Ihre Schlafregelmäßigkeit und -dauer mit den Meilensteinen des Lehrplans und der Prüfungsleistung übereinstimmen.

### Datenquellen und tragbare Verbindungen

Plethora unterstützt ein umfassendes Spektrum an Datenerfassungsoptionen – von manueller Nachverfolgung ohne Wearables bis hin zu Wearable-Ökosystemen mit mehreren Geräten:

- **Kein Wearable erforderlich (manuelle Protokollierung)**: Klicken Sie auf **Schlaf protokollieren**, um den Schlaf manuell aufzuzeichnen (Schlafzeit, Weckzeit, Qualitätsbewertung und optionale Phasen).
- **Interaktive Beispieldaten**: Klicken Sie auf **Beispieldaten**, um den gesamten Funktionsumfang mithilfe eines temporären, synthetischen Datensatzes zu erkunden, der in einen In-Memory-Tresor geladen wird, ohne Ihre realen Datensätze zu ändern.
- **Dateiimport und -export**: Schlaf- und Gesundheitsdatensätze aus Apple Health („export.xml“), Plethora Health JSON oder CSV-Tabellen importieren. Exportieren Sie Ihre Daten als Standard-JSON/CSV oder als passwortgeschütztes verschlüsseltes Paket („.plethora-health.enc“ mit PBKDF2 und AES-256-GCM).
- **Native Mobile Bridges**: Verbinden Sie unter iOS **Apple HealthKit**; Verbinden Sie auf Android **Android Health Connect** für eine automatisierte, inkrementelle Hintergrundsynchronisierung.
- **Cloud Wearable-Anbieter**: Direkte OAuth 2.0 PKCE-Anschlüsse für **Oura Ring** (Cloud API v2), **WHOOP** (Entwickler-API v2) und **Google Health** (v4, deckt Pixel Watch und Fitbit ab).
- **Quellenpriorität**: Wenn mehrere Geräte dasselbe Ruhefenster aufzeichnen (z. B. Apple Watch und Oura Ring), dedupliziert Plethora Datensätze basierend auf der Priorität Ihres bevorzugten Anbieters, die in den Einstellungen konfiguriert ist.

### Local-First-Datenschutzarchitektur

Gesundheitsdaten sind sensibel und unterliegen einer strikten lokalen Isolierung:

- **Dedicated Health Vault**: Gespeichert in einer separaten SQLite-Datenbank auf dem Gerät (`<app_data_dir>/health/health.db`), physisch isoliert von der Hauptbibliotheksdatenbank (`plethora.db`).
- **Zero Cloud & AI Egress**: Gesundheitsdatensätze werden niemals in Plethora-Backups, semantische Chunk-Indizierung oder AI/LLM-Eingabeaufforderungskontexte einbezogen.
- **Safe Vault-Löschung**: Löschen Sie einzelne Einträge oder führen Sie eine vollständige Vault-Löschung mit Datenbankkomprimierung unter **Einstellungen → Integrationen → Gesundheit & Wearables** durch.

---

## Einstellungen und Anpassung

### Darstellungseinstellungen

#### Themen
- **147 integrierte Themen**: 26 moderne kuratierte Themen und 121 Legacy-Themen (dunkel und hell)
- **Live-Vorschau**: Theme-Änderungen sofort sehen
- **Benutzerdefinierte Designs**: Erstellen Sie Ihre eigenen Farbschemata

**Themenoptionen:**
- Modern Dark (Standard dunkel)
- Material You (Material Design 3)
- Aurora-Licht
- Eisblau
- Nocturne Dark, Snow, Cartographer, Focus und viele mehr ...

#### Benutzerdefinierte Theme-Erstellung

1. Einstellungen → Erscheinungsbild → Design anpassen
2. Farben anpassen:
   - Primärfarbe
   - Hintergrundfarbe
   - Textfarbe
   - Akzentfarben
3. Als benutzerdefiniertes Design speichern
4. Themen zum Teilen exportieren/importieren

#### Anzeigeoptionen
- **Dense-Modus**: Mehr Inhalte pro Bildschirm anzeigen
- **Schriftfamilie**: Wählen Sie aus 65 integrierten Schriftarten in 5 Kategorien:
  - Sans-Serif (25): Inter, Poppins, Montserrat, Space Grotesk und mehr
  - Serif (5): Merriweather, Playfair Display, Lora, Crimson Text, Bitter
  - Monospace (31): JetBrains Mono, Fira Code, Source Code Pro und mehr
  - Display (2): Comic Neue, Major Mono Display
  - System (4): System UI, System Serif, System Sans, System Mono
- **Schriftgröße**: Textgröße anpassen
- **Kartenanimation**: Animationen aktivieren/deaktivieren
- **Vorschauintervalle anzeigen**: Zeigt die nächsten Überprüfungstermine an

### Lerneinstellungen

#### Algorithmusauswahl

Plethora plant Flashcard-Überprüfungen mit **FSRS-7**, dem Production Spaced-Repetition-Algorithmus. In den Lerneinstellungen wird FSRS-7 als einziger Planer angezeigt. Ältere Algorithmen (SM-18, SM-20, Plethora Classic) bleiben für Recherche und Migration kompiliert, werden jedoch vor der Auswahl ausgeblendet.

**FSRS-7 (Produktion):**
- Dual-Trace-Speichermodell (langsame + schnelle Stabilitätsspuren)
- Teilweise verstrichene Zeitplanung für Überprüfungen am selben Tag
- 34-Parameter-Modell mit optionaler persönlicher Optimierung
- Vier-Tasten-Bewertungen mit Vorschauintervallen

#### Parameter

**Gewünschte Retention:** 0,70 - 0,95
- **90 %** (Standard): Gleicht Aufbewahrung und Überprüfungslast aus
- **85 %**: Weniger Bewertungen, etwas weniger Bindung
- **95 %**: Maximale Bindung, mehr Bewertungen

**Lernen pro Tag:** 10–100
- **20** (Standard): Für die meisten Benutzer verwaltbar
- **50**: Für intensive Lernphasen
- **10**: Geringe Rezensionslast

**Bewertung pro Tag:** 50 - 500
- **200** (Standard): Angemessenes Tageslimit
- **500**: Zum Beseitigen von Rückständen
- **50**: Leichte Rezensionstage

#### Intervalleinstellungen

**Neue Kartenintervalle:**
- Abschlussintervall (gute Bewertung): 1-10 Tage
- Einfaches Intervall: 3-21 Tage
- Mindestintervall: 1 Tag

**Maximales Intervall:**
- Begrenzen Sie die längsten Intervalle (Standardeinstellung: 365 Tage).
- Verhindert, dass Karten zu weit im Voraus geplant werden

**Intervallobergrenze für längere Inhalte im alten Planer:**
- Die dauerabhängige Intervallobergrenze gilt für den Bewertungsfluss für ältere Dokumente. Dies gilt nicht nach dem Upgrade auf Reading Continuation; Ganze Dokumente folgen dann den Kalenderregeln, die im Abschnitt „Zeitplan für das Lesen von Dokumenten“ beschrieben sind.

#### Persönlicher Lerncoach & optionale Motivation

Konfigurieren Sie unter **Einstellungen → Lernen → Persönlicher Lerncoach**, wie proaktiv Plethora Lernvorschläge anzeigt:

- **Coach-Proaktivität**:
  - **Aus (nur auf Abruf)**: Keine proaktiven Anstupser; Vorschläge manuell öffnen.
  - **Sanft (dezente tägliche Anleitung)**: Leichte tägliche Anleitung (Standard).
  - **Ausgewogen (Sitzungs- und Lücken-Nudges)**: Sitzungsempfehlungen und Aufforderungen zu Wissenslücken.
  - **Proaktiv (aktive Taktung und Abhilfe)**: Aktive Taktung und gezielte Abhilfevorschläge.
  - Proaktive Nudges werden bei Einzeluntersuchungen automatisch unterdrückt.
- **Optionale Motivationshinweise**: Zwischen Fortschrittsreflexionen bei geringem Druck und Konsistenzmeilensteinen umschalten (standardmäßig deaktiviert).

### Überprüfen Sie die Einstellungen

#### Sitzungslimits

**Zeitlimits:**
- Maximale Sitzungsdauer (Minuten)
- Pausenintervalle
- Automatisches Ende nach Limit

**Kartenlimits:**
- Maximale Anzahl an Karten pro Sitzung
- Separates Limit für neue Karten
- Wieder Kartenlimit

#### Bewertungsoptionen

**Bewertungsverknüpfungen:**
- Passen Sie Tastaturkürzel an
- Standardbewertung festlegen (Leertaste)
- Bewertungsverknüpfungen aktivieren/deaktivieren

**Automatischer Vorlauf:**
- Nach der Bewertung automatisch zur nächsten Karte wechseln
- Verzögerung vor dem automatischen Vorlauf (Sekunden)

### Allgemeine Einstellungen

#### Automatisch speichern
- Speicherintervall (Sekunden)
- Sparen Sie bei der Kartenbewertung
- Beim Tab-Wechsel speichern

#### Aktuelle Dokumente
- Max. aktuelle Artikel (5-50)
- Löschen Sie aktuelle Dokumente

#### Standardkategorie
- Kategorie für neue Artikel festlegen
- Kann pro Artikel überschrieben werden

#### Statistik
- Verfolgen Sie die Überprüfungszeit
- Verfolgen Sie die Anzahl der Karten
- Aktualisierungsintervall (Echtzeit vs. periodisch)

### Sichern und Wiederherstellen

Diese Ausgabe synchronisiert Ihre Bibliothek nicht automatisch zwischen Geräten. Verwenden Sie **Sichern und Wiederherstellen**, um eine lokale Kopie Ihrer Bibliothek zu übertragen.

Plethora bietet ein vollständiges Sicherungs- und Wiederherstellungssystem zum Schutz Ihrer Lerndaten und zur Migration zwischen Geräten.

#### Vollständige App-Sicherung

**Was gesichert wird:**
- **Einstellungen**: Alle Präferenzen, Themen, Lernparameter
- **Dokumente**: Alle importierten Dokumente mit Metadaten
- **Auszüge**: Alle Highlights und extrahierten Inhalte
- **Lernelemente**: Alle Lernkarten, Lückentexte, Frage-und-Antwort-Karten
- **Planungsdaten**: Speicherzustände des Algorithmus (Stabilität, Schwierigkeit, Intervalle), Fälligkeitstermine
- **Sammlungen**: Alle Sammlungen und Dokumentenzuordnungen
- **UI-Status**: Seitenleistenstatus, Designeinstellungen
- **Optional**: Tatsächliche Dokumentdateien (PDFs, EPUBs usw.)

**Erstellen eines Backups:**

1. Gehen Sie zu **Einstellungen → Import/Export → Vollständige App-Sicherung**
2. Klicken Sie auf **Sicherung und Wiederherstellung öffnen**
3. Wählen Sie **Backup exportieren**
4. Fügen Sie eine optionale Beschriftung hinzu (z. B. „Vor der Neuformatierung des PCs“).
5. Wählen Sie aus, ob Dokumentdateien einbezogen werden sollen:
   - **Nur Metadaten**: Kleinere Datei (~KB-MB), Dateien separat erneut importieren
   - **Dateien einschließen**: Größere Datei (~MB-GB), vollständige eigenständige Sicherung
6. Klicken Sie auf **Backup exportieren** und speichern Sie die Datei „.incrementum“.

**Dateiformat:**
- Erweiterung: `.incrementum`
- Format: JSON mit Header-Kommentar
- Benennung: `incrementum-backup-[label]-[date]-[time].incrementum`

**Wiederherstellung aus Backup:**

1. Gehen Sie zu **Einstellungen → Import/Export → Vollständige App-Sicherung**
2. Klicken Sie auf **Sicherung und Wiederherstellung öffnen**
3. Wählen Sie **Backup importieren**
4. Wählen Sie Ihre „.incrementum“-Datei
5. Sehen Sie sich den Inhalt des Backups in der Vorschau an:
   - Anzahl der Dokumente
   - Anzahl extrahieren
   - Anzahl der Lernelemente
   - Anzahl der Sammlungen
   - Ob Dateien enthalten sind
6. Importoptionen konfigurieren (optional):
   - **Was importiert werden soll**: Wählen Sie bestimmte Datentypen aus
   - **Duplikatbehandlung**: Überspringen, Ersetzen oder Zusammenführen
   - **Dateien importieren**: Ob Dokumentdateien wiederhergestellt werden sollen
7. Klicken Sie auf **Backup importieren**
8. Warten Sie, bis der Import abgeschlossen ist (Fortschritt wird angezeigt).

**Strategien zum Umgang mit Duplikaten:**
- **Überspringen**: Bereits vorhandene Elemente überspringen (in den meisten Fällen empfohlen)
- **Ersetzen**: Vorhandene Elemente mit Sicherungsversionen überschreiben
- **Zusammenführen**: Neue Kopien aller Elemente erstellen (kann Duplikate erstellen)

**Anwendungsfälle:**

| Szenario | Empfohlener Ansatz |
|----------|-------|
| **Auf neuen Computer migrieren** | Mit Dateien exportieren, auf neuem Rechner importieren |
| **Backup vor größeren Änderungen** | Schnelle Nur-Metadaten-Sicherung |
| **Sync zwischen Geräten** | Export-/Import-Workflow |
| **Sammlungen teilen** | Bestimmte Sammlungen exportieren |
| **Alte Daten archivieren** | Exportieren und langfristig lagern |
| **Wiederherstellen nach Neuformatierung** | Vollständiges Backup mit Dateien importieren |

**Wichtige Hinweise:**
- **Terminerhaltung**: Alle Planungsdaten (Stabilität, Schwierigkeit, Fälligkeitstermine) für alle Algorithmustypen werden exakt beibehalten
- **Dateipfade**: Beim Importieren ohne Dateien müssen Sie die Originaldokumente erneut importieren. Plethora ordnet sie anhand des Inhalts-Hashs zu und stellt die Metadaten wieder her
- **Versionskompatibilität**: Backups sind aufwärtskompatibel, funktionieren aber möglicherweise nicht mit älteren App-Versionen
- **Speicher**: Bewahren Sie Backups sicher auf – sie enthalten Ihre persönlichen Lerndaten

#### Legacy-Backup-Optionen

**Automatische Backups:**
- Backup-Frequenz (täglich, wöchentlich)
- Maximal aufzubewahrende Backups (5–50)
- Backup-Speicherort

**Manuelle Sicherung:**
- Einstellungen → Backup → Backup erstellen
- Standort wählen
- Beinhaltet alle Daten und Einstellungen

**Wiederherstellen:**
- Einstellungen → Backup → Wiederherstellen
- Sicherungsdatei auswählen
- Wiederherstellung bestätigen (aktuelle Daten werden ersetzt)

### Tastaturkürzel

#### Globale Verknüpfungen

| Verknüpfung | Aktion |
|----------|--------|
| `Strg+K` | Befehlspalette öffnen |
| `Strg+P` | Befehlspalette öffnen (alternativ) |
| `Strg+,` | Öffnen Sie die Einstellungen |
| `Strg+D` | Gehen Sie zum Dashboard |
| `Strg+Q` | Zur Warteschlange gehen |
| `Strg+R` | Rezension starten |
| `Strg+O` | Dokument öffnen |
| `Strg+N` | Dokument importieren (alternativ) |

#### Anpassung

1. Einstellungen → Tastenkombinationen
2. Wählen Sie die Aktion zur Neuzuordnung aus
3. Drücken Sie die neue Tastenkombination
4. Änderungen speichern

**Auf Standardeinstellungen zurücksetzen:** Klicken Sie auf die Schaltfläche „Alle zurücksetzen“.

### Integrationseinstellungen

#### Anki-Integration

**Einrichtung:**
1. Einstellungen → Integrationen → Anki
2. Konfigurieren Sie die AnkiConnect-URL (Standard: „http://localhost:8765“).
3. Testen Sie die Verbindung
4. Aktivieren Sie die bidirektionale Synchronisierung

**Synchronisierungsoptionen:**
- Bei der Kartenerstellung mit Anki synchronisieren
- Synchronisierungsintervalle von Anki
- Deck-Mapping (Plethora-Kategorie → Anki-Deck)
- Tag-Synchronisierung

#### Obsidian-Integration

**Einrichtung:**
1. Einstellungen → Integrationen → Obsidian
2. Legen Sie den Tresorpfad fest
3. Vorlage konfigurieren
4. Aktivieren Sie die Synchronisierung

**Synchronisierungsfunktionen:**
- Exportieren Sie Karten in Obsidian-Notizen
- Importieren Sie Notizen als Karten
- Integration täglicher Notizen
- Bidirektionale Tag-Synchronisierung

#### NotebookLM-Integration

Verwenden Sie NotebookLM in Plethora, um zu recherchieren, Studienartefakte zu generieren und überprüfbare Auszüge zu speichern.

**Einrichtung:**
1. Einstellungen → Funktionen → **NotebookLM** aktivieren
2. Einstellungen → Integrationen → **NotebookLM**
3. Klicken Sie auf **Verbinden** und wählen Sie den Anbieter („mock“ zum Testen, „cli“ für Live-NotebookLM).
4. Wählen Sie ein aktives Notizbuch aus oder erstellen Sie es

**Notizbücher erstellen:**
- Klicken Sie auf **Neues Notizbuch** (Seitenleiste oder leerer Zustand) und geben Sie einen Titel in das In-App-Dialogfeld ein
- Der Titel wird beim ersten Klick an NotebookLM gesendet – kein zweiter Versuch erforderlich
- Während ein Notizbuch erstellt wird, zeigt die Schaltfläche einen Spinner an und ist deaktiviert; Misserfolge tauchen als Toast auf, anstatt stillschweigend nichts zu tun
- Beim Erstellen aus dem leeren Zustand wird das neue Notizbuch automatisch ausgewählt, sodass Ihre nächste Aktion dafür ausgeführt wird

**Was Sie tun können:**
- Stellen Sie Fragen im NotebookLM-Chat direkt von Plethora aus
- Führen Sie Rechercheaufforderungen durch (webgestützte Notebook-Recherche)
- Artefakte generieren:
  - Karteikarten
  - Quiz
  - Bericht (Briefing-Dokument)
  - Studienführer
  - Mindmap
  - Datentabelle
  - Slide Deck (Format: ausführlich/Präsentator, Länge: Standard/kurz)
  - Infografik (Ausrichtung, Detaillierungsgrad und Stiloptionen)
  - Audioübersicht
  - Videoübersicht
- Vorschau der Artefakte in der App:
  - Text/strukturierte Artefakte (Bericht, Studienführer, Mindmap, Datentabelle) werden in speziellen Viewern gerendert
  - Audio- und Videoübersichten werden inline über die Mediaplayer der App abgespielt
  - Infografiken werden als Bilder angezeigt
  - Foliendecks werden als PDFs angezeigt
- Synchronisieren Sie generierte Karteikarten/Quizelemente mit der Plethora-Überprüfungswarteschlange

**Artefaktaktionen (im Viewer):**
- **Kopieren** – kopiert den Artefaktinhalt in Ihre Zwischenablage
- **Als Markdown kopieren** – kopiert den Markdown-Export (Text und strukturierte Artefakte)
- **In Bibliothek speichern** – importiert das Artefakt als Dokument in die aktuelle Sammlung; Bereits gespeicherte Artefakte melden dies, anstatt sie zu duplizieren
- **Exportieren** – speichert das Artefakt als Markdown-Datei über den nativen Speicherdialog (JSON/HTML-Export ist in den Studio-Jobdetails verfügbar)

**Artefakte in die Bibliothek importieren:**
- Berichte und Studienhandbücher werden als Markdown-Dokumente importiert und stehen für die Warteschlange und Extraktion bereit
- Mind Maps und Datentabellen werden als strukturierte Dokumente importiert, die für den Betrachter interaktiv bleiben
- Audioübersichten werden als Elemente im Podcast-Stil importiert; Videoübersichten als Videoelemente
- Import von Foliendecks als PDF-Dokumente; Infografiken werden als Bilddokumente importiert und auch zur **Bildregistrierung** hinzugefügt (nach Inhalt dedupliziert, sodass beim erneuten Speichern keine Duplikate entstehen).
- Importierte Artefakte landen im Stammverzeichnis der Sammlungsbibliothek und können zu den gleichen Bedingungen wie andere Bibliothekselemente in die Warteschlange aufgenommen werden

**Quellen hinzufügen:**
- Fügen Sie eine **URL**, einen **YouTube**-Link, einen eingefügten **Text**, eine lokale **Datei** hinzu oder wählen Sie ein Dokument aus Ihrer **Bibliothek** aus.
- Bibliotheksdokumente werden über dieselbe Aufnahmepipeline angehängt und zeigen den Status „Ausstehend“ an, bis NotebookLM die Verarbeitung abgeschlossen hat
- Bereits angehängte Dokumente werden erkannt, sodass Sie keine Duplikate hinzufügen

**Chat-Antworten als Auszüge speichern:**
1. Öffnen Sie den NotebookLM-Workspace-Chat
2. Klicken Sie in einer beliebigen Assistentenantwort auf **Als Extrakt speichern**
3. Optional: Markieren Sie zuerst einen Teil der Antwort, um nur den ausgewählten Text zu speichern
4. Plethora erstellt einen mit NotebookLM verknüpften Extrakt mit Thread-/Quellenmetadaten
5. Gespeicherte Antworten werden mit der Markierung „bereits gespeichert“ angezeigt, um Duplikate zu vermeiden

**Fragen und Antworten zu Dokumenten + NotebookLM-Workflow:**
1. Öffnen Sie ein Dokument in Plethora
2. Verwenden Sie **Dokument-Fragen und Antworten** mit dem NotebookLM-Recherchemodus
3. Bearbeiten/verfeinern Sie den generierten Antworttext inline
4. Erstellen Sie Auszüge aus der verfeinerten Antwort
5. Generieren Sie Lernkarten/Lückentexte/Fragen und Antworten aus diesen Auszügen

**Fehlerbehebung:**
- Wenn in der Artefaktvorschau angezeigt wird, dass das Medium nicht verfügbar ist, warten Sie, bis die NotebookLM-Generierung abgeschlossen ist, und öffnen Sie das Artefakt erneut.
- Wenn ein Video, Audio, eine Infografik oder ein Dia-Deck nicht angezeigt wird, öffnen Sie das Artefakt erneut. Video/Audio und Infografiken versuchen es automatisch über einen alternativen Medienpfad erneut. Diadecks bieten die Option „Mit alternativem Viewer öffnen“, wenn sie nicht geladen werden.
- Wenn Sie den CLI-Anbieter verwenden, stellen Sie sicher, dass der NotebookLM-Sidecar/CLI in Ihrem Build verfügbar ist.
- Wenn Sie den Anbieter gewechselt haben oder die Authentifizierung abgelaufen ist, stellen Sie die Verbindung unter Integrationen → NotebookLM erneut her.

#### Abschnittserwähnungen (`#`)

Geben Sie im Assistenten (oder in Flashcard Studio) „#“ ein, um einen Teil eines Dokuments in Ihrer Frage oder Eingabeaufforderung zu erwähnen.

- Dokumente mit Überschriften oder einer PDF/EPUB-Gliederung listen wie bisher ihre Abschnitte auf.
- Ein einfacher importierter Artikel ohne Überschriften erhält einen **abgeleiteten Abschnittsindex**: Absätze werden in beschriftete Segmente gruppiert, sodass das Popup bei einem Dokument mit lesbarem Text nie leer ist.
- Wenn Sie im Dokument Text **ausgewählt** haben, wird Ihre Auswahl als erster Eintrag angezeigt. Wenn Sie sie auswählen, wird genau der ausgewählte Text als Kontext angehängt (bei Bedarf auf das Kontextbudget gekürzt, mit einem Hinweis).
- Wenn das Dokument keinen extrahierbaren Text enthält, wird dies im Popup explizit angezeigt, anstatt eine leere Liste anzuzeigen.

#### Integration von Gesundheit und Wearables

Verwalten Sie tragbare Verbindungen, Datenquellenpriorität und lokalen Tresorspeicher:

1. Navigieren Sie zu **Einstellungen → Integrationen → Gesundheit & Wearables**.
2. **Local Health Vault**: Überprüfen Sie die Speichergröße der Datenbank, die Anzahl der Datensätze und das Datum der letzten Optimierung.
3. **Anbieter verbinden**: Verbinden Sie unterstützte native Plattformen (Apple HealthKit auf iOS, Health Connect auf Android) oder Cloud-Anbieter (Oura, WHOOP, Google Health).
4. **Quellenpriorität**: Ordnen Sie die Prioritätsreihenfolge Ihrer angeschlossenen Quellen an, um zu steuern, welcher Anbieter Vorrang hat, wenn überlappende Schlafdaten aufgezeichnet werden.
5. **Datenübertragung**: Lokale Gesundheitsdateien importieren oder passwortverschlüsselte „.plethora-health.enc“-Backups exportieren.
6. **Vault löschen**: Löschen Sie alle lokalen Gesundheits- und Schlafdatensätze vollständig mit automatisierter SQLite-Komprimierung.

#### MCP-Server

**Model Context Protocol (MCP)-Server:**

Verbinden Sie bis zu 3 MCP-Server für KI-gestützte Funktionen:

1. Einstellungen → AI → MCP-Server
2. Server-URL hinzufügen
3. Konfigurieren Sie die Authentifizierung
4. Funktionen aktivieren:
   - Smartcard-Generierung
   - Zusammenfassung des Inhalts
   - Unterstützung bei Fragen und Antworten
   - Automatisches Tagging

### AI-Einstellungen

#### QA-Anbieter

Konfigurieren Sie KI-Anbieter für die Kartengenerierung:

**Unterstützte Anbieter:**
- OpenAI (GPT-4, GPT-3.5)
- Anthropisch (Claude)
- Ollama (lokale Modelle wie Llama, Mistral, Qwen)
- OpenRouter (Zugriff auf viele Modelle, einschließlich kostenloser Stufen)
- llama.cpp / vLLM (jedes GGUF-Modell über OpenAI-kompatible API)
- Benutzerdefinierte API-Endpunkte

**Einstellungen pro Anbieter:**
- API-Schlüssel
- Modellname
- Temperatur (Kreativität)
- Max. Token
- Systemaufforderung

#### Apple Intelligence auf dem Gerät (Mac und iPhone)

Auf unterstützten Apple-Geräten kann Plethora viele KI-Funktionen mithilfe von **Apple Foundation Models** ausführen – dem integrierten geräteinternen Sprachmodell von Apple. Dies ist unabhängig von Cloud-Anbietern (OpenAI, Ollama usw.) und **erfordert keinen API-Schlüssel**.

**Was es ist:** Textgenerierung auf dem Gerät für Aufgaben wie intelligentes Markieren, Zusammenfassen, Generieren von Lernkarten und Antworten auf Fragen aus der Bibliothek.

**Was es nicht ist:** Apple Foundation Models transkribiert **keine** Videos oder Audio, liest **keinen** Text vor (TTS) und analysiert **keine** Fotos. Verwenden Sie für diese Jobs die **Audiotranskription**- und **TTS**-Einstellungen von Plethora.

**Anforderungen:**
- **Mac:** macOS 26 oder höher, Apple Silicon, Apple Intelligence in den Systemeinstellungen aktiviert
- **iPhone / iPad:** iOS 26 oder höher, Apple Intelligence aktiviert, kompatibles Gerät

**So schalten Sie es ein:**
1. Öffnen Sie **Einstellungen → AI-Anbietereinstellungen**
2. Scrollen Sie zu **On-Device AI**
3. Aktivieren Sie **On-Device AI bevorzugen**
4. Überprüfen Sie, ob **Foundation Models** (oder **Apple Intelligence**) **Bereit** anzeigt.

Wenn Plethora bereit ist, verwendet Plethora automatisch die Apple AI auf dem Gerät für unterstützte Aufgaben. Sie fügen Apple nicht zur Cloud-Anbieterliste hinzu.

**Was Sie mit Apple AI auf dem Gerät tun können:**

| Funktion | Funktioniert es auf dem Gerät? |
|---------|----|
| Intelligentes Tagging | Ja |
| Eine Passage zusammenfassen / erklären | Ja |
| Fragen Sie die Bibliothek (Antworten aus Ihrer Bibliothek) | Ja |
| Karteikarten aus Text generieren | Ja |
| Kernpunkte extrahieren, Fragen studieren | Ja |
| Hinweise zur Studiorezension | Ja |
| Videos oder Hörbücher transkribieren | Nein – verwenden Sie **Einstellungen → Audiotranskription** |
| Text laut vorlesen (TTS) | Nein – verwenden Sie **Einstellungen → Text-to-Speech** |
| Bilder beschreiben / OCR | Nein – verwenden Sie OCR- oder Vision-Funktionen |

**Datenschutz:**
- Die Verarbeitung bleibt standardmäßig **auf Ihrem Gerät**
- **Cloud-Fallback zulassen** ist standardmäßig deaktiviert. Wenn die KI auf dem Gerät eine Aufgabe nicht ausführen kann, sendet Plethora Ihre Inhalte **nicht** stillschweigend an einen kostenpflichtigen Cloud-Anbieter
- Sie können Cloud-Fallback aktivieren, wenn Sie möchten, dass Plethora es erneut mit Ihrem konfigurierten Cloud-Anbieter versucht, wenn die KI auf dem Gerät nicht verfügbar ist

**Wenn der Status nicht „Bereit“ ist:**

| Status | Was es bedeutet | Was Sie ausprobieren sollten |
|--------|---------------|-------------|
| Bereit | KI auf dem Gerät ist verfügbar | Beginnen Sie mit der normalen Nutzung von KI-Funktionen |
| Herunterladen… | Systemmodell wird noch installiert | Warten Sie und tippen Sie dann unter On-Device AI | auf **Aktualisieren**
| Deaktiviert | Apple Intelligence ist ausgeschaltet | Aktivieren Sie Apple Intelligence in den Systemeinstellungen |
| Nicht förderfähig | Gerät oder Region unterstützt es nicht | Verwenden Sie stattdessen einen Cloud- oder lokalen Anbieter |
| Nicht unterstütztes Betriebssystem | macOS/iOS unter Version 26 | Aktualisieren Sie Ihr System oder nutzen Sie einen anderen Anbieter |

**Tipp:** Lange Dokumente werden automatisch verarbeitet – Plethora teilt sie in Stücke auf, die in das Kontextfenster auf dem Gerät passen, und kombiniert dann die Ergebnisse. Sie müssen dies nicht konfigurieren.

#### Windows-KI auf dem Gerät (Windows 11)

Auf dem Windows-Desktop kann Plethora KI-Aufgaben **auf Ihrem PC** ausführen, ohne Ihre Bibliotheksinhalte an OpenAI, Anthropic oder andere Cloud-APIs zu senden, die Sie separat konfigurieren. Windows bietet zwei komplementäre Pfade auf dem Gerät:

1. **System On-Device AI** – integrierte Windows AI APIs für Textaufgaben und OCR, wenn Ihr PC und Ihre Windows-Version diese unterstützen
2. **Foundry Local** – ein optionaler OpenAI-kompatibler lokaler Server, den Sie selbst installieren (funktioniert auf vielen GPUs, einschließlich Hardware ohne Copilot+ NPU)

Diese Pfade sind von Cloud-Anbietern getrennt und **verwenden Sie nicht Ihren OpenAI-API-Schlüssel**, es sei denn, Sie aktivieren Cloud-Fallback.

**Was es ist:** Textgenerierung auf dem Gerät für intelligentes Markieren, Zusammenfassen von Passagen, Ideen für Lernkarten, Antworten auf Fragen aus der Bibliothek und Workflow-Verknüpfungen – plus **Windows-System-OCR** ​​für gescannte PDFs und Bilder, wenn diese Option unter **Einstellungen → Dokumente → OCR** ​​aktiviert ist.

**Was es nicht ist:** System On-Device AI transkribiert **keine** Audio- oder Videodaten (verwenden Sie **Einstellungen → Audiotranskription**), liest Text **nicht** laut vor (verwenden Sie **Einstellungen → Text-to-Speech**) und läuft **nicht** auf jedem Windows-PC. Copilot+ NPU-Funktionen (Phi Silica Text AI und Windows System OCR) erfordern Hardware und Windows-Builds, die viele Gaming-PCs nicht erfüllen – **Foundry Local**, **Tesseract** oder ein Cloud-Anbieter bleiben dort die praktischen Optionen.

**Anforderungen:**
- **Windows 11 Version 24H2 oder höher** (Build 26100+) für System-On-Device-KI-Statusprüfungen
- **Paketidentität** bei der Installation registriert (Plethoras Windows-Installationsprogramm registriert automatisch eine spärliche MSIX-Identität; wenn die Registrierung fehlschlägt, bleibt die System-On-Device-KI inaktiv)
- **Copilot+ / NPU-Klasse-Hardware** für das Phi Silica-Sprachmodell von Microsoft – viele diskrete GPUs (z. B. ältere GeForce-Karten) können Tier-1-Text-KI nicht nutzen, selbst wenn Foundry Local gut funktioniert
- **Foundry Local:** jeder Windows-PC, auf dem Sie die Foundry Local-Laufzeitumgebung installieren und aktivieren

**So schalten Sie es ein:**
1. Öffnen Sie **Einstellungen → AI-Anbietereinstellungen**
2. Scrollen Sie zu **On-Device AI**
3. Aktivieren Sie **On-Device AI bevorzugen**
4. Überprüfen Sie die Statuszeilen **System On-Device AI** und **Foundry Local**

Wenn **On-Device AI bevorzugen** aktiviert ist, versucht Plethora zuerst System On-Device AI unter Windows und dann Foundry Local, falls aktiviert, vor Ihrem konfigurierten Cloud-Anbieter – es sei denn, **Cloud-Fallback zulassen** ist deaktiviert. In diesem Fall bleiben Fehler auf dem Gerät.

**Was Sie tun können:**

| Funktion | System-On-Device-KI | Gießereilokal |
|---------|-------|---------------|
| Intelligentes Tagging | Wenn bereit | Wenn Laufzeit + Modell bereit sind |
| Eine Passage zusammenfassen / erklären | Wenn bereit | Wenn bereit |
| Fragen Sie die Bibliothek | Wenn bereit | Wenn bereit |
| Karteikarten aus Text generieren | Wenn bereit | Wenn bereit |
| OCR beim Import / PDF (Windows-System-OCR) | Wenn OCR bereit ist | Nein – verwenden Sie Tesseract oder Cloud OCR |
| Audio oder Video transkribieren | Nein | Nein |
| Text laut vorlesen (TTS) | Nein | Nein |

**Dokumente → OCR:** Wenn **Windows-System-OCR** ​​unter **Einstellungen → Dokumente → OCR** ​​angezeigt wird, wählen Sie es direkt aus oder aktivieren Sie **Windows-System-OCR bevorzugen**, um es automatisch für den Import und die PDF-OCR zu verwenden, sofern verfügbar. Es verwendet denselben Windows-KI-Stack wie oben und greift bei Nichtverfügbarkeit auf Tesseract oder den von Ihnen gewählten OCR-Anbieter zurück.

**Datenschutz:**
- **Bevorzugen Sie KI auf dem Gerät.** Leitet unterstützte Aufgaben zuerst an Back-Ends auf dem Gerät weiter
- **Cloud-Fallback zulassen** ist standardmäßig deaktiviert – Plethora sendet Ihre Bibliotheksinhalte **nicht** stillschweigend an kostenpflichtige Cloud-APIs, wenn die KI auf dem Gerät ausfällt
- Foundry Local behält Rückschlüsse auf Ihrem Computer; Es wird nur Ihr konfigurierter lokaler Endpunkt kontaktiert

**Wenn der Status nicht „Bereit“ ist:**

| Status | Was es bedeutet | Was Sie ausprobieren sollten |
|--------|---------------|-------------|
| Verfügbar / Bereit | Funktion ist bereit | KI-Funktionen normal nutzen; **Diagnose** öffnen, wenn immer noch etwas fehlschlägt |
| Herunterladbar / Herunterladen | Windows AI-Modell noch nicht installiert | Warten Sie auf die Windows Update- oder Modellinstallation und tippen Sie dann auf **Aktualisieren** |
| Paketidentität fehlt | Sparse MSIX nicht registriert | Plethora neu installieren oder reparieren; Überprüfen Sie spärliche MSIX-Pfade in **Diagnose** |
| Eingeschränkter Zugriff verweigert | Phi Silica benötigt eine Microsoft LAF-Freischaltung | Nur erweiterte Einrichtung; nicht erforderlich für Foundry Local |
| Nicht unterstützte Hardware | Dem PC fehlt die erforderliche NPU für diese Windows-KI-Funktion | Aktivieren Sie **Foundry Local**, verwenden Sie einen Cloud-Anbieter oder verwenden Sie Tesseract für OCR |
| Nicht unterstütztes Betriebssystem | Windows-Build unter 24H2 | Aktualisieren Sie Windows oder verwenden Sie Foundry Local/Cloud |

Öffnen Sie **Einstellungen → On-Device AI → Diagnostics** unter Windows für Paketidentität, Bridge-Verfügbarkeit, OCR-Bereitschaftsstatus und Foundry Local-Endpunktintegrität.

**Tipp:** Auf einem Gaming-PC mit einer starken GPU, aber ohne Copilot+ NPU ist **Foundry Local** normalerweise der realistische KI-Pfad auf dem Gerät. Der System-KI-Status auf dem Gerät ist immer noch nützlich, um zu sehen, warum Phi Silica oder Windows System OCR auf Ihrer Hardware nicht verfügbar sind.

#### Automatische Generierung

**Kartenerstellung:**
- Aktivieren Sie die automatische Generierung aus Extrakten
- Anzahl der Karten pro Auszug
- Qualitätsschwelle
- Manuelle Genehmigung erforderlich

**Zusammenfassung:**
- Lange Auszüge automatisch zusammenfassen
- Zusammenfassungslänge (kurz, mittel, lang)
- In den Karteninhalt einbeziehen

#### Kontextfenster

**Token-Limits:**
- Max. Token pro Anfrage (Antwortlänge)
- Kontext aus verwandten Karten
- Länge des Dokumentausschnitts

**Lokale Modelle (Ollama):**
- **Kontextfenster** ist die Laufzeit-KV-Cache-Größe, die als „num_ctx“ gesendet wird (wie viel Eingabeaufforderung + Antwort passen). Beginnen Sie bei 8.000–16.000 Uhr; Höhere Werte verbrauchen mehr GPU/RAM.
- **Max. Antworttokens** ist eine separate Obergrenze für die generierte Länge („num_predict“). Es ist nicht das Kontextfenster.
- Die automatische Auflösung erfolgt auf einen praktischen Wert zwischen 4K und 16K – niemals auf das theoretische Maximum des Modells.
- Cloud-Anbieter verwenden weiterhin nur die Einstellung „max-response“ für die Ausgabelänge.

---

## Erweiterte Funktionen

### Wissensgraph

Visualisieren Sie Zusammenhänge zwischen Ihrem Wissen:

**2D-Grafikansicht:**
- Knoten: Dokumente, Auszüge, Karten
- Kanten: Beziehungen (gleiche Kategorie, Tags, Referenzen)
- Zwangsgesteuertes Layout
- Interaktive Navigation

**3D-Wissensbereich:**
- Immersive 3D-Visualisierung
- Drehen, zoomen, schwenken
- Farbcodiert nach Kategorie
- Klicken Sie auf Knoten, um Inhalte anzuzeigen

**Eigenschaften:**
- Suchen und filtern
- Markieren Sie verwandte Elemente
- Als Bild exportieren
- Identifizieren Sie Wissenslücken
- **Heatmap-Modi**: Wechseln Sie zwischen **Standard**, **Abrufbarkeit/Blutegel** (purpurrot für Blutegel mit „4+“ Fehlern, Bernstein für niedrige Abrufbarkeit, Smaragd für gesunde Abrufbarkeit) und **Extraktdichte** (gefärbt durch die Anzahl unverarbeiteter Extrakte).
- **Umschalt+Ziehen mit Lasso in die Warteschlange**: Halten Sie die Umschalttaste gedrückt und ziehen Sie ein Auswahlfeld über Knoten auf der 2D-Leinwand, um sie auszuwählen, und **Cram starten** oder **Fokussierte Bewertung erstellen** aus der schwebenden Aktionsleiste.
- **Kompetenznachweisprüfer**: Zeigen Sie die Konzeptbeherrschung in fünf Beweisdimensionen an (**Belichtung**, **Verständnis**, **Aufbewahrung**, **Anwendung** und **Übertragung**). „Unbekannt“- und „Unzureichende Beweise“-Zustände werden nie als nachgewiesene Beherrschung dargestellt, Unsicherheitsgründe und nur lokal/KI-ausgeschlossene Badges werden explizit angezeigt und selbst deklarierte Level bleiben von verifizierten Beweisen getrennt.

### RSS-Reader

Lernen Sie von Ihren Lieblings-Feeds:

#### Newsletter-Verzeichnis

Entdecken und abonnieren Sie beliebte Newsletter direkt in Plethora:

**Zugriff auf das Newsletter-Verzeichnis:**
1. Klicken Sie auf die Registerkarte **RSS**
2. Klicken Sie in der Kopfzeile auf das **Newsletter-Symbol** (📬).
3. Durchsuchen Sie kuratierte Newsletter nach Kategorie

**Newsletter-Kategorien:**
- **Technologie**: Tech-News, Programmierung, KI
- **Wissenschaft**: Forschung, Entdeckungen, wissenschaftliche Erkenntnisse
- **Finanzen**: Investieren, Märkte, persönliche Finanzen
- **Business**: Unternehmertum, Strategie, Firmenaufbau
- **Gesundheit**: Wellness, Medizin, gesundes Leben
- **Lebensstil**: Kultur, Reisen, Essen, persönliche Entwicklung
- **Politik**: Politik, Governance, aktuelle Ereignisse
- **Kunst und Literatur**: Bücher, Kunst, Musik, kreatives Schreiben
- **Bildung**: Lernen, Lehren, akademische Erkenntnisse
- **Crypto & Web3**: Neuigkeiten zu Blockchain, DeFi und Kryptowährungen

**Newsletter abonnieren:**
1. Durchsuchen Sie das Verzeichnis oder suchen Sie nach einem Newsletter
2. Klicken Sie in einem beliebigen Newsletter auf **Abonnieren**
3. Der Feed wird automatisch zu Ihren RSS-Abonnements hinzugefügt
4. Neue Ausgaben werden in Ihrem RSS-Reader angezeigt

**Newsletter-Feed-Erkennung:**

Plethora kann RSS-Feeds von beliebten Newsletter-Plattformen automatisch erkennen:

- **Substack**: Fügen Sie „/feed“ zu jeder Substack-URL hinzu
  - Beispiel: „https://author.substack.com“ → „https://author.substack.com/feed“.
- **Beehiiv**: Erkennt automatisch den „/feed“-Endpunkt
- **Ghost-Blogs**: Erkennt den Endpunkt „/rss/“ automatisch
- **Buttondown**: Fügen Sie „/feed“ zur Newsletter-URL hinzu
- **Generisch**: Erkennt RSS-Feeds automatisch aus HTML-Tags „<link>“.

**Schnelles Abonnieren über URL:**
1. Kopieren Sie eine beliebige Newsletter-URL
2. Klicken Sie auf der Registerkarte „RSS“ auf **Feed hinzufügen**
3. Fügen Sie die URL ein
4. Plethora erkennt den RSS-Feed automatisch
5. Klicken Sie zum Abonnieren auf **Feed hinzufügen**

**Suchen von Newsletter-RSS-Feeds:**

Die meisten Newsletter-Plattformen veröffentlichen RSS-Feeds:

| Plattform | RSS-Feed-Muster | Beispiel |
|----------|----|---------|
| Unterstapel | `https://[author].substack.com/feed` | `https://stratechery.substack.com/feed` |
| Beehiiv | `https://[newsletter].beehiiv.com/feed` | `https://banklesshq.beehiiv.com/feed` |
| Geist | `https://[blog].ghost.io/rss/` | `https://blog.ghost.io/rss/` |
| Knopfleiste | `https://buttondown.email/[name]/feed` | `https://buttondown.email/newsletter/feed` |

**Unterstützte Plattformen:**
- Substack (die meisten Newsletter)
- Beehiiv
- Geisterblogs
- Buttondown
- ConvertKit
- Revue
- Mittlere Veröffentlichungen
- WordPress-Sites (allgemein)

**Newsletter-Abonnements importieren/exportieren:**
- **OPML-Import**: Import aus anderen RSS-Readern
- **OPML-Export**: Sichern Sie Ihre Newsletter-Abonnements
- Share subscriptions between devices

#### Feed-Management

1. Klicken Sie auf die Registerkarte **RSS**
2. Klicken Sie auf **Feed hinzufügen**
3. Geben Sie die Feed-URL ein
4. Aktualisierungsintervall festlegen
5. Aktivieren Sie den automatischen Import in die Warteschlange

**Feed-Funktionen:**
- Automatische Umfrage für neue Artikel
- Import articles as documents
- Wichtige Punkte automatisch extrahieren
- Erstellen Sie Karten aus Feeds

**Empfohlene Feeds:**
- Nachrichtenseiten (BBC, CNN usw.)
- Blogs in Ihrem Bereich
- Forschungszeitschriften
- Tech-News (Hacker News, Ars Technica)

### YouTube-Integration

**Videoimport:**
1. YouTube-URL kopieren
2. Als Dokument importieren
3. Plethora ruft ab:
   - Video metadata
   - Transkript (falls vorhanden)
   - Kapitelinformationen
   - Kommentare (optional)

**Funktionen des Transkripts:**
- Vollständiges Transkript durchsuchbar
- Erstellen Sie Auszüge aus dem Transkript
- Transkript mit Video synchronisieren
- Erstellen Sie Karten mit Zeitstempeln

**Video Features Panel:**
- Öffnen Sie die Schaltfläche **Panels** im Video-Viewer
- Registerkarten für Lesezeichen, Kapitel, Transkript
- Lesezeichen speichern Zeitstempel für schnelle Sprünge
- Kapitel können von YouTube abgerufen werden

**Videoauszüge:**
1. Öffnen Sie **Panels** → **Video-Extrakte**
2. Klicken Sie auf **Neu**
3. Set start/end, a title, and optional transcript text
4. Wählen Sie **Zur Überprüfungswarteschlange hinzufügen**, um den Clip sofort in Frage zu stellen, oder wählen Sie aus
   **Beginnen Sie mit der Überprüfung an einem späteren Datum**, um den Artikel bis dahin nicht in der Warteschlange zu haben
5. Speichern Sie, um einen wiederverwendbaren Clip zu erstellen

Ein gespeicherter Ausschnitt erscheint sofort im Extraktbedienfeld des Quellvideos und in
die Registerkarte **Extrakte** der Symbolleiste. Der Status lautet **Neu**, **Gesehen · Nicht bewertet**,
oder **Überprüft**, plus Angabe, ob es sich in der Warteschlange befindet. Das Öffnen eines Warteschlangenelements versucht
das Segment und markiert es. Wird erst angezeigt, nachdem die Wiedergabe bestätigt wurde. Bewertung der
Extrakt ändert nur den Zeitplan dieses Extrakts. **Aus der Warteschlange entfernen** behält die
Gespeicherter Clip und sein Überprüfungsverlauf, und **Jetzt überprüfen** erstellt einen für die Zukunft geplanten
Clip sofort förderfähig.

**SponsorBlock-Integration:**
- Überspringt automatisch gesponserte Segmente in YouTube-Videos, lokalen Videos und Hörbüchern.
  Verwendung von von der Community übermittelten Daten von sponsor.ajay.app
- On by default; Für ein übersprungenes Segment wird eine Benachrichtigung mit dem Namen seiner Kategorie angezeigt.
  with an **Undo** that returns to the start of the segment

**SponsorBlock konfigurieren:** [Einstellungen] → [Integrationen] → **SponsorBlock**
- **SponsorBlock aktivieren** – wenn diese Option deaktiviert ist, werden überhaupt keine Segmentdaten angefordert und
  Die Wiedergabe wird nie von alleine verschoben
- **Automatisch überspringen** – wenn diese Option deaktiviert ist, werden Segmente weiterhin geladen und angezeigt, aber
  Die Wiedergabe wird nicht verschoben
- **Benachrichtigungen zum Überspringen anzeigen**
- **Datenschutzmodus** – keine Ansichtsdaten an den Dienst senden
- **Kategorien zum Überspringen** – nur die markierten Kategorien führen zum Überspringen
- **Segmentdaten wiederverwenden für (Stunden)** – wie lange eine abgerufene Segmentliste wiederverwendet wird
  für das gleiche Video; Setzen Sie es auf 0, um bei jedem Abspielen erneut abzurufen

Diese Einstellungen gelten für die Wiedergabe. Heruntergeladene Vorschnitte verwenden immer SponsorBlocks
Vollständiger Standardkategoriesatz.

**Fortschrittsverfolgung:**
- Von der letzten Position fortfahren
- Markieren Sie beobachtete Abschnitte
- Geschichte ansehen

### Lokale Videotranskription (Desktop-App)

Generieren Sie Transkripte für lokale Videodateien in der Tauri-Desktop-App.

1. Öffnen Sie ein lokales Video
2. Öffnen Sie **Panels** → **Transcript**
3. Wählen Sie ein Modell und eine Sprache
4. Klicken Sie auf **Transkript generieren**

**Transkript-erste Video-Slice-Extraktion:**
- Markieren Sie einen beliebigen Bereich über ein oder mehrere Transkriptsegmente in YouTube oder lokalen Videotranskripten, um **Capture Video Slice „[mm:ss - mm:ss]“** anzuzeigen und einen mit Zeitstempel versehenen Videoextrakt direkt in Ihrer Warteschlange zu erstellen.

**Sofortige lokale Medienwiedergabe und HLS-Streaming:**
- Lokale Audio-/Videodateien und HLS-Streams beginnen sofort mit der Wiedergabe über Streaming-Bereichsanforderungen, ohne auf die vollständige Dateipufferung warten zu müssen.

### Persistentes TTS-PiP und Rollenstimmen („MiniAudioPlayer“)

- **Zusammenklappbares PiP unten rechts**: Klappen Sie die Audioleiste beim Lesen oder Überprüfen zu einer kompakten schwebenden Pille zusammen.
- **Waveform Scrub & Speed ​​(`1,0x–2,5x`)**: Klicken Sie irgendwo auf die Wellenformleiste, um die Wiedergabegeschwindigkeit zwischen „1,0x“, „1,25x“, „1,5x“, „2,0x“ und „2,5x“ zu suchen und umzuschalten.
- **Rollenstimmen und Übergangssignal**: Unterscheidet **Auszugskommentare** von **Fragen und Antworten/Zusammenfassungen**-Eingabeaufforderungen mit einem subtilen Übergangssignal und separaten Sprach-IDs.
- **„[B]“ Letzte 30 Sekunden als Lesezeichen speichern**: Drücken Sie „B“ (außerhalb der Texteingaben) oder klicken Sie auf **[B] 30 Sekunden**, um die letzten 30 Sekunden des gesprochenen Transkripts als Audio-Lesezeichen-Snippet zu erfassen.

Hinweise:
- Die Transkription wird lokal auf Ihrem Computer ausgeführt
- Erfordert einen lokalen Dateipfad (nicht verfügbar für reine Webvideos)

### Hörbuch-Transkription (Desktop-App)

Erstellen Sie Transkripte für Hörbücher, um die Textauswahl und -synchronisierung zu ermöglichen.

1. Importieren Sie ein Hörbuch
2. Öffnen Sie den Hörbuch-Viewer
3. Klicken Sie auf **Lokale Transkription starten**
4. Überwachen Sie den Fortschritt und öffnen Sie das Transkriptfenster

Hinweise:
- Die Transkription wird lokal auf Ihrem Computer ausgeführt
- Modelle werden unter **Einstellungen → Audiotranskription** verwaltet.

### OCR (Optische Zeichenerkennung)

Text aus Bildern extrahieren:

**Unterstützte Anbieter:**
- Mirage Vision Engine (Lokal) – visuelle Indizierung über Dokumentaufnahme, Bildverdeckung, FTS5-Suche und Browser-Clips
- GLM-OCR (Lokal) – multimodale OCR über llama.cpp oder vLLM
- Tesseract (lokal)
- Google Cloud Vision
- AWS Textract
- Azure Computer Vision
- Marker (Lokal) – PDF zu Markdown
- Nougat (lokal) – wissenschaftliche Dokumente mit Mathematik

**Anwendungsfälle:**
- Screenshot-Erfassung
- Gescannte Dokumente
- Bilder mit Text
- Handschriftliche Notizen

**Einrichtung (Cloud-Anbieter):**
1. Einstellungen → OCR
2. Wählen Sie den Anbieter (Google, AWS oder Azure)
3. Konfigurieren Sie den API-Schlüssel und die Anmeldeinformationen
4. Sprache(n) auswählen
5. Testen Sie mit Beispielbild

**Setup (GLM-OCR mit llama.cpp):**

llama.cpp bietet einen kompakten lokalen LLM-Server für GLM-OCR, ohne dass eine GPU erforderlich ist. Es verwendet die OpenAI-kompatible API auf Port 8080.

1. **Lama.cpp erstellen** (falls noch nicht erstellt):
   „Bash
   Git-Klon https://github.com/ggml-org/llama.cpp.git
   cd llama.cpp
   cmake -B Build
   cmake --build build --config Release -j$(nproc)
   „

2. **Laden Sie ein multimodales Modell herunter** (GGUF-Format):
   „Bash
   # Qwen2.5-VL (empfohlen für OCR)
   Huggingface-cli herunterladen bartowski/Qwen2.5-VL-7B-Instruct-GGUF \
     Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf --local-dir models/
   „

3. **Starten Sie den Server**:
   „Bash
   ./build/bin/llama-server \
     -m models/Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf \
     --port 8080 --host 0.0.0.0 -c 16384 -t $(nproc)
   „

4. **In Plethora konfigurieren**:
   - Einstellungen → OCR → Anbieter: **GLM-OCR (Lokal)**
   - Backend: **vLLM (GPU)** (dies ist der llama.cpp/vLLM-Modus – funktioniert für beide)
   - Endpunkt: „http://localhost:8080/v1“.
   - Modell: Ihr Modelldateiname (z. B. „Qwen2.5-VL-7B-Instruct-Q4_K_M.gguf“)

**Leistungstipps:**
- Verwenden Sie „-c 16384“ oder höher für lange Dokumente (Standard 4096 ist für die meisten OCR-Aufgaben zu klein)
- Verwenden Sie „-t $(nproc)“, um alle CPU-Threads zu nutzen
- Die Q4_K_M-Quantisierung bietet den besten Kompromiss zwischen Qualität und Geschwindigkeit für die CPU-Inferenz
- Erstellen Sie für die GPU-Beschleunigung llama.cpp mit CUDA-, Metal- oder Vulkan-Unterstützung

**Einrichtung (GLM-OCR mit vLLM):**

vLLM bietet GPU-beschleunigte Inferenz für größere Modelle. Erfordert eine NVIDIA-GPU mit ausreichend VRAM.

„Bash
pip install -U vllm
vllm dienen zai-org/GLM-OCR --allowed-local-media-path / --port 8080
„

Konfigurieren Sie dann Plethora auf die gleiche Weise (Endpunkt „http://localhost:8080/v1“).

**Einrichtung (GLM-OCR mit Ollama):**

Die einfachste Option für den Einstieg: Ollama verwaltet Modell-Downloads und Laufzeit automatisch.

1. Einstellungen → OCR → Anbieter: **GLM-OCR (Lokal)**
2. Backend: **Ollama (CPU)**
3. Klicken Sie auf **Ollama herunterladen** (falls nicht installiert)
4. Klicken Sie auf **Laufzeit starten**
5. Modell festlegen (z. B. „llava:7b“ oder „qwen2-vl:7b“)
6. Klicken Sie auf **Modell ziehen**

**Mathe-OCR:**
- Spezialisierter Umgang mit Gleichungen
- LaTeX-Ausgabe
- Symbolerkennung
- Geeignet für: Wissenschaftliche Arbeiten, Lehrbücher

### Befehlspalette

Schnellzugriff auf alle Befehle:

**Öffnen:** „Strg+K“ (oder „Befehl+K“ auf dem Mac)

**Eigenschaften:**
- Fuzzy-Suche
- Tastaturnavigation
- Zuletzt verwendete Befehle
- Suche nach Namen oder Verknüpfung
- Suchergebnisse springen zur passenden Stelle in Dokumenten und markieren die Suchanfrage (PDF, EPUB, Web-Importe)
- YouTube-Transkriptübereinstimmungen suchen nach dem Zeitstempel und starten die Wiedergabe
- Bewegen Sie den Mauszeiger über ein Dokumentergebnis, um weitere Übereinstimmungen aus demselben Dokument anzuzeigen

**Allgemeine Befehle:**
- „Dokument importieren“
- „Bewertung starten“
- „Karte erstellen“
- „Einstellungen öffnen“
- „Daten exportieren“
- „Zen-/Architekten-Dichtemodus umschalten“ („Strg/Befehl + \“)
- „Warteschlangenreihenfolge: Adaptiv / Strikt manuell“
- „Angedockten Q&A Creator öffnen“ („Strg/Befehl + Umschalt + Q“)
- „Verketteter Lückentext aus Auswahl“
- „Zyklus-Thema“

### Vimium-Modus

Tastaturnavigation im Vim-Stil für Power-User:

**Aktivieren:** Einstellungen → Tastenkombinationen → Vimium aktivieren

**Navigation:**
- „j“ / „k“: Nach unten/oben scrollen
- „h“ / „l“: Nach links/rechts scrollen
- `gg`: Nach oben gehen
- „G“: Nach unten gehen
- `/`: Suchen
- „n“ / „N“: Nächstes/vorheriges Suchergebnis

**Aktionen:**
- „f“: Linkhinweise (anklickbare Elemente)
- „i“: Eingabemodus aufrufen
- „Escape“: Eingabemodus verlassen

**Anpassung:**
- Tasten neu zuordnen
- Erstellen Sie benutzerdefinierte Befehle
- Teilen Sie Tastenkombinationskonfigurationen

### Suchen und Filtern

Erweiterte Suche über alle Inhalte:

**Volltextsuche:**
- Durchsuchen Sie Karteninhalte, Auszüge und Dokumente
- Boolesche Operatoren (UND, ODER, NICHT)
- Phrasensuche („exakte Phrase“)
- Wildcards (Karte*)

**Suchfilter:**
- „Kategorie:Programmierung“: Suche in der Kategorie
- `tag:urgent`: Suche nach Tag
- „type:cloze“: Suche nach Kartentyp
- „fällig: heute“: Fällige Karten suchen
- „rating:again“: Suche nach Bewertung

**Gespeicherte Suchanfragen:**
1. Suche durchführen
2. Klicken Sie auf „Suche speichern“
3. Benennen und speichern
4. Zugriff über das Such-Dropdown-Menü

### Browser-Erweiterung

Verbinden Sie Plethora mit dem Surfen im Internet:

**Eigenschaften:**
- Markieren Sie Webseiten
- Erstellen Sie Auszüge aus Artikeln
- Mit der Desktop-App synchronisieren
- Schnell zur Warteschlange hinzufügen
- Browserbasierte Bewertungen

**Einrichtung:**
1. Erweiterung installieren (Chrome/Firefox)
2. Mit der Desktop-App koppeln
3. Erteilen Sie Berechtigungen
4. Beginnen Sie mit der Verwendung!

**Verwendung:**
- Wählen Sie Text auf der Webseite aus
- Klicken Sie auf das Erweiterungssymbol
- Wählen Sie „Zu Plethora hinzufügen“
- Synchronisiert automatisch

---

## Tipps und Best Practices

### Kartenerstellung

**TUN:**
- Machen Sie Karten spezifisch (ein Fakt pro Karte)
- Verwenden Sie eine einfache, klare Sprache
- Beziehen Sie den Kontext in die Antworten ein
- Fügen Sie relevante Beispiele hinzu
- Verwenden Sie Lückentexte für Beziehungen
- Halten Sie die Fragen prägnant

**NICHT:**
- Fassen Sie mehrere Fakten auf einer Karte zusammen
- Verwenden Sie vage Formulierungen
- Stellen Sie Fragen zu einfach oder zu schwer
- Kopieren Sie große Textblöcke
- Verwenden Sie Abkürzungen ohne Definition

**Beispiel – Schlechte Karte:**
„
F: Welche Funktion haben die Mitochondrien und wie funktionieren sie?
Hängt es mit der ATP-Produktion bei der Zellatmung zusammen?
A: [Absatzerklärung]
„

**Beispiel – Gute Karten:**
„
Karte 1:
F: Was ist die Hauptfunktion von Mitochondrien?
A: Produzieren Sie ATP durch Zellatmung

Karte 2:
F: Welchen Prozess verwenden Mitochondrien, um ATP zu produzieren?
A: Zellatmung (aerob)

Karte 3:
F: Was ist die Energiewährung, die von Mitochondrien produziert wird?
A: ATP (Adenosintriphosphat)
„

### Lernroutine

**Tagesplan (20-30 Min.):**
1. **Morgen**: Fällige Karten überprüfen (15 Min.)
2. **Den ganzen Tag**: Auszüge aus der Lektüre erstellen
3. **Abend**: Karten aus Auszügen erstellen (10-15 Min.)

**Wochenplan:**
- **Mo-Fr**: Regelmäßige Überprüfungen und Kartenerstellung
- **Samstag**: Längere Lerneinheiten (1-2 Stunden)
- **Sonntag**: Analysen überprüfen, Ziele anpassen, organisieren

**Verwaltung großer Volumina:**
- Legen Sie ein tägliches Überprüfungslimit fest (z. B. 50 Karten)
- Priorisieren Sie nach Kategorie (konzentrieren Sie sich auf ein Thema)
- Verwenden Sie intelligente Warteschlangen, um Aufgaben aufzuteilen
- Machen Sie alle 20-30 Minuten Pausen

### Aufbewahrungsoptimierung

**Retentionsrate verbessern:**
- Ehrlich bewerten (Bewertungen nicht übertreiben)
- Überprüfen Sie regelmäßig (am besten täglich)
- Schlafen Sie ausreichend (das Gedächtnis festigt sich im Schlaf)
- Aktive Erinnerung (nicht hinsehen, zuerst nachdenken)
- Abstandsrezensionen (nicht vollstopfen)

**Umgang mit dem Vergessen:**
- Normal zum Vergessen 10–20 % (je nach Zielerhaltung)
- „Noch einmal“-Karten sind Lernmöglichkeiten
- Wenn Sie häufig (>30 %) vergessen, berücksichtigen Sie Folgendes:
  - Senkung der gewünschten Retention (85-90 %)
  - Einfachere Karten erstellen
  - Mehr Kontext hinzufügen
  - Häufigeres Überprüfen

### Kategorieorganisation

**Best Practices:**
- Beginnen Sie breit und unterteilen Sie es dann
- Beispiel: „Programmierung“ → „Programmierung/Python“ → „Programmierung/Python/Async“.
- Verwenden Sie eine einheitliche Benennung
- Erstellen Sie nicht zu viele (5–10 sind machbar)
- Nicht verwendete Kategorien zusammenführen

**Beispiel für eine Kategoriestruktur:**
„
├── Programmierung
│ ├── Python
│ ├── Rost
│ └── Algorithmen
├── Sprachen
│ ├── Spanisch
│ └── Japanisch
├── Wissenschaft
│ ├── Physik
│ └── Biologie
└── Professionell
    ├── Projektmanagement
    └── Systemdesign
„

### Prioritätsmanagement

**Prioritätsrichtlinien:**
- **100 (kritisch)**: Prüfungsvorbereitung, dringende Arbeitsprojekte
- **80-90 (Hoch)**: Aktuelle Kurse, aktives Lernen
- **60-70 (Mittel)**: Aktuelle Interessen, Allgemeinwissen
- **40-50 (Niedrig)**: Wissenswert, ergänzend
- **0-20 (Archiv)**: Nur Referenz, selten Rezension

**Prioritätsplanung:**
- Konzentrieren Sie sich bei täglichen Bewertungen auf eine Priorität von 80+
- Überprüfen Sie alle paar Tage 60-70
- Überprüfen Sie 40-50 wöchentlich
- Überprüfen Sie 0–20 monatlich oder auf Abruf

### Verwenden von Vorschauintervallen

Die Funktion **Vorschauintervall** zeigt Ihnen genau an, wann jede Karte für alle vier Bewertungen als nächstes erscheint.

**Anwendung:**
1. Lesen Sie die Karte
2. Überprüfen Sie die Vorschauintervalle unter den Bewertungsschaltflächen
3. Wählen Sie die Bewertung basierend auf:
   - Ihr aktueller Rückruf
   - Wie schnell willst du es wiedersehen?
   - Ihr Zeitplan (z. B. bevorstehende Prüfung)

**Beispielstrategie:**
- Prüfung in 2 Wochen: Bewerten Sie wichtige Karten mit „Einfach“, um sie bald wieder zu sehen
- Anstrengender Tag: Bewerten Sie „Gut“ oder „Einfach“, um Bewertungen zu platzieren
- Möchten Sie meistern: Bewerten Sie „Schwer“, um häufiger zu überprüfen

### Überwältigung bewältigen

**Zu viele Karten fällig?**
1. Überprüfungslimit festlegen (Einstellungen → Überprüfung → Max. pro Tag)
2. Konzentrieren Sie sich auf Elemente mit hoher Priorität
3. Kategorien mit niedriger Priorität vorübergehend aussetzen
4. Erwägen Sie eine geringfügige Senkung der gewünschten Retention

**Zu viel Inhalt zum Verarbeiten?**
1. Importieren Sie Dokumente schrittweise
2. Extrahieren Sie nur die wichtigsten Punkte (nicht alles)
3. Erstellen Sie gezielt Karten
4. Verwenden Sie Kategorien zum Organisieren

**Burnout?**
1. Machen Sie eine Pause (es ist in Ordnung!)
2. Reduzieren Sie die Tageslimits
3. Sperren Sie unkritische Kategorien
4. Konzentrieren Sie sich jeweils auf eine Kategorie

---

## Fehlerbehebung

### Häufige Probleme

#### Karten werden nicht in der Rezension angezeigt

**Mögliche Ursachen:**
- Alle Karten für heute überprüft
- Karten gesperrt
- Aktive Versteckkarten filtern

**Lösungen:**
1. Überprüfen Sie die Anzahl der Fälligkeiten auf der Registerkarte „Überprüfen“.
2. Warteschlange überprüfen → Stellen Sie sicher, dass die Karten nicht gesperrt sind
3. Filter löschen
4. Überprüfen Sie das Überprüfungsdatum (möglicherweise sind Karten für die Zukunft geplant).

#### Schlechte Bindungsrate

**Symptome:** Vergessen vieler Karten, häufige „Noch einmal“-Bewertungen

**Lösungen:**
1. **Kartenqualität überprüfen**: Sind die Karten klar? Eine Tatsache pro Karte?
2. **Geringere gewünschte Kundenbindung**: Versuchen Sie es mit 85 % statt 90 %
3. **Häufiger bewerten**: Tägliche Bewertungen, kein Pauken
4. **Kontext hinzufügen**: Weitere Informationen in den Antworten
5. **Karten vereinfachen**: Teilen Sie komplexe Karten in einfachere auf

#### Importfehler

**Symptome:** Der Dokumentimport schlägt fehl oder es treten Fehler auf

**Lösungen:**
1. **Dateiformat prüfen**: Stellen Sie sicher, dass das unterstützte Format (PDF, EPUB usw.) unterstützt wird.
2. **Dateigröße prüfen**: Bei sehr großen Dateien kann es zu Zeitüberschreitungen kommen
3. **URL prüfen**: Einige Websites blockieren den automatisierten Zugriff
4. **Internet prüfen**: Für den URL-Import ist eine Verbindung erforderlich
5. **Alternative ausprobieren**: Verwenden Sie Kopieren und Einfügen für Webinhalte

#### Leistungsprobleme

**Symptome:** Langsames Laden, Verzögerung, friert ein

**Lösungen:**
1. **Große Datenbank**: Alte Karten archivieren (Einstellungen → Daten → Archiv)
2. **Viele Bilder**: Bilder verlangsamen das Laden
3. **Systemressourcen**: Andere Apps schließen
4. **Datenbank neu erstellen**: Einstellungen → Daten → Neu erstellen (letzter Ausweg)

#### OCR funktioniert nicht

**Symptome:** OCR schlägt fehl oder liefert schlechte Ergebnisse

**Lösungen:**
1. **API-Schlüssel prüfen**: Gültig und mit Guthaben (Cloud-Anbieter)
2. **Überprüfen Sie die Bildqualität**: Klare, hochauflösende Bilder funktionieren am besten
3. **Sprache prüfen**: Richtige Sprache ausgewählt
4. **Alternativen Anbieter ausprobieren**: Einige funktionieren für bestimmte Inhalte besser
5. **Lokale OCR**: Verwenden Sie Tesseract, wenn Internetprobleme auftreten

#### llama.cpp antwortet nicht

**Symptome:** „Fehler beim Aufrufen von LLM“ oder Verbindung zu localhost:8080 abgelehnt

**Lösungen:**
1. **Überprüfen Sie, ob der Server läuft**: `curl http://localhost:8080/v1/models`
2. **Starten Sie den Server**: siehe [OCR-Setup](#ocr-optical-character-recognition) oben
3. **Kontextgröße zu klein**: Neustart mit „-c 16384“ oder höher
4. **Port wird verwendet**: Möglicherweise verwendet ein anderer Prozess Port 8080; Überprüfen Sie mit „lsof -i :8080“.
5. **Nicht genügend Speicher**: Verwenden Sie eine kleinere Quantisierung (Q3_K_M anstelle von Q4_K_M) oder ein kleineres Modell

#### Ollama startet nicht

**Symptome:** Die GLM-OCR Ollama-Laufzeit startet nicht

**Lösungen:**
1. **Ollama installieren**: Verwenden Sie die Schaltfläche „Herunterladen“ unter Einstellungen → OCR oder installieren Sie es von ollama.com
2. **Binärpfad prüfen**: Legen Sie den Ollama-Binärpfad fest, wenn er nicht am Standardspeicherort ist
3. **Linux-Berechtigungen**: Möglicherweise benötigen Sie „sudo“, um den Ollama-Dienst zu installieren oder auszuführen

#### Windows: „Die Anwendung konnte nicht gestartet werden, weil ihre Parallelkonfiguration falsch ist.“

**Symptome:** Unter Windows öffnet „plethora-tauri.exe“ (oder „pdf-reflow-diag.exe“) nie ein Fenster. Stattdessen erhalten Sie ein Dialogfeld, das besagt, dass die Side-by-Side-Konfiguration der Anwendung falsch ist, und „sxstrace.exe“ vorschlägt. Es wird nichts in die eigenen Protokolle von Plethora geschrieben, da der Prozess gestoppt wird, **bevor Anwendungscode ausgeführt wird**.

**Bestätigung:** Öffnen Sie die Ereignisanzeige → Windows-Protokolle → Anwendung und suchen Sie nach „SideBySide“, Ereignis-ID 62, mit einer Meldung wie:

„
Die Generierung des Aktivierungskontexts ist für „...\plethora-tauri.exe“ fehlgeschlagen.
Fehler in der Manifest- oder Richtliniendatei „...\plethora-tauri.exe“ in Zeile 1.
Das erforderliche Attribut „packageName“ fehlt im Element „msix“.
„

„Powershell
Get-WinEvent -LogName Application -MaxEvents 300 |
  Where-Object { $_.ProviderName -eq 'SideBySide' } |
  Select-Object -First 3 TimeCreated, Id, Message | Format-Liste
„

**Ursache:** Das **eingebettete Anwendungsmanifest** der ausführbaren Datei entspricht nicht dem Manifestschema, sodass der Side-by-Side-Aktivierungskontextgenerator von Windows das gesamte Manifest in Zeile 1 ablehnt und die Prozesserstellung abbricht. Dies ist ein Verpackungsfehler in dem von Ihnen installierten Build und kein Problem mit Ihrem PC. Das Problem wurde ab Plethora 3.3.1 für das Windows-Installationsprogramm behoben.

**Lösungen:**
1. **Installieren Sie das aktuelle Plethora für Windows**: Laden Sie das neueste Installationsprogramm herunter und installieren Sie es über die vorhandene Kopie. Bei einer fehlerhaften 3.3.0-Installation kann die App überhaupt nicht gestartet werden, sodass sie sich nicht selbst aktualisieren kann – der Schritt des Herunterladens und der Neuinstallation ist erforderlich und Ihre Bibliothek und Einstellungen bleiben erhalten.
2. **Bestätigen Sie, was Sie installiert haben** (optional, erfordert die Windows SDK-Befehlszeilentools): Extrahieren Sie das Manifest und sehen Sie sich das Element „<msix>“ an:
   „
   mt.exe -inputresource:"C:\Path\To\plethora-tauri.exe";#1 -out:%TEMP%\plethora.manifest
   „
   Ein fehlerfreies Manifest enthält ein einzelnes, leeres „<msix ... />“-Element mit den Attributen „packageName“, „publisher“ und „applicationId“.
3. **Installieren Sie nicht** Microsoft Visual C++ Redistributable neu, führen Sie „sfc /scannow“ aus und registrieren Sie DLLs nicht neu. Der Fehler tritt auf, bevor eine DLL geladen wird, und die einzige Abhängigkeit des Manifests ist die Microsoft Common Controls-Assembly, die Teil von Windows ist. Diese Schritte können das Ergebnis nicht ändern und der Fehlertext weist nicht darauf hin.

**Hinweise:**
- Die Paketidentität (Windows AI-Funktionen) wird nur verfügbar, wenn das mit dem Installationsprogramm gelieferte Identitätspaket registriert werden kann. Dazu muss es mit einem Zertifikat signiert sein, dem Ihr Computer bereits vertraut. Wenn es nicht registriert werden kann, läuft Plethora normal und nur die identitätsabhängigen Windows-KI-Funktionen bleiben ausgeschaltet – Einstellungen → KI auf dem Gerät zeigt den Grund an.
- Unter Windows 10 2004 und höher ist es dasselbe Manifestelement, das diese Identität gewährt; Auf älteren Systemen läuft die Anwendung auch ohne.

### Hilfe bekommen

**Ressourcen:**
- **Dokumentation**: Suchen Sie im Ordner „docs/“ nach detaillierten Anleitungen
- **GitHub-Probleme**: Melden Sie Fehler und Funktionsanfragen
- **Community**: Nehmen Sie an Diskussionen teil und stellen Sie Fragen
- **Tastaturkürzel**: Drücken Sie in der App „?“, um schnell nachzuschlagen

**Debug-Modus:**
Aktivieren Sie die Debug-Protokollierung (Einstellungen → Erweitert → Debug-Modus), um Probleme zu beheben.

**Datenexport:**
Exportieren Sie Ihre Daten vor größeren Änderungen (Einstellungen → Backup → Exportieren)

### Erholung

**Versehentliches Löschen:**
1. Backups prüfen (Einstellungen → Backup)
2. Stellen Sie die aktuelle Sicherung wieder her
3. Kontaktieren Sie den Support, wenn kein Backup verfügbar ist

**Beschädigte Datenbank:**
1. Daten sofort exportieren
2. Datenbank neu erstellen (Einstellungen → Daten → Neu erstellen)
3. Importieren Sie exportierte Daten
4. Überprüfen Sie alle vorhandenen Daten

**Verlorener Fortschritt:**
1. Überprüfen Sie Analytics → Export auf historische Daten
2. Bei Bedarf aus dem Backup wiederherstellen
3. Mit Cloud-Anbieter synchronisieren, falls aktiviert

---

## Glossar

**Extrahieren**: Ein aus einem Dokument extrahierter Inhalt, potenzielles Kartenmaterial

**Lernelement**: Jedes zu lernende Element (Lernkarte, Lückentext, Fragen und Antworten usw.)

**Warteschlange**: Alle zur Überprüfung geplanten Elemente, sortiert nach Priorität

**Überprüfungssitzung**: Eine Zeit des aktiven Abrufens und Bewertens von Karten

**FSRS**: Free Spaced Repetition Scheduler; FSRS-7 ist die aktuelle Produktionsversion mit einem Dual-Trace-Speichermodell (langsame und schnelle Stabilitätsspuren).

**Stabilität (schnell)**: Der schnelle Trace im Dual-Trace-Modell von FSRS-7; gepaart mit Stabilität für die Wiederholbarkeit

**Intervall**: Zeit zwischen den Bewertungen (z. B. 7 Tage)

**Stabilität**: Wie lange ein Speicher hält (FSRS-Metrik)

**Schwierigkeit**: Wie schwer ein Gegenstand für Sie ist, Skala 1–10 (FSRS-Metrik)

**Wiederauffindbarkeit**: Aktuelle Wahrscheinlichkeit des Rückrufs, 0–100 % (FSRS-Metrik)

**Gewünschte Bindung**: Zielbindungsrate (normalerweise 90 %)

**Vorschauintervall**: Funktion, die das nächste Überprüfungsdatum für jede Bewertungsoption anzeigt

**Lückentext**: Kartentyp zum Ausfüllen der Lücken

**Aussetzen**: Artikel vorübergehend aus Bewertungen ausblenden

**Kategorie**: Themenbereich für die Organisation

**Tag**: Benutzerdefiniertes Label für kategorieübergreifende Organisation

**Priorität**: Vom Benutzer festgelegte Wichtigkeit (0-100)

---

## Referenz zu Tastaturkürzeln

### Globale Verknüpfungen

| Verknüpfung | Aktion |
|----------|--------|
| `Strg/Befehl + K` | Befehlspalette öffnen |
| „Strg/Befehl + P“ | Befehlspalette öffnen (alternativ) |
| `Strg/Befehl + ,` | Öffnen Sie die Einstellungen |
| „Strg/Befehl + D“ | Gehen Sie zum Dashboard |
| „Strg/Befehl + Q“ | Zur Warteschlange gehen |
| „Strg/Befehl + R“ | Rezension starten |
| `Strg/Befehl + O` | Dokument öffnen |
| `Strg/Befehl + N` | Dokument importieren (alternativ) |
| `Strg/Befehl + +` | Schnittstellenzoom erhöhen (Desktop, 70–150 %) |
| `Strg/Befehl + -` | Schnittstellenzoom verringern (Desktop, 70–150 %) |
| `Strg/Befehl + 0` | Schnittstellenzoom auf 100 % zurücksetzen (Desktop) |
| `Strg/Befehl + \` | Zen/Architect-UI-Dichtemodus umschalten |
| `Strg/Befehl + /` | Tastaturkürzel anzeigen |
| `?` | Tastaturkürzel anzeigen (kein Modifikator) |

### Verknüpfungen für den Überprüfungsmodus

| Verknüpfung | Aktion |
|----------|--------|
| „Weltraum“ | Antwort anzeigen |
| `1` | Bewerten Sie „Noch einmal“ |
| `2` | Bewerten Sie „Schwer“ |
| `3` | Bewerten Sie „Gut“ |
| `4` | Bewerten Sie „Einfach“ |
| `Strg/Befehl + Eingabetaste` | Antwort anzeigen (Alternative) |
| `Strg/Befehl + 1/2/3/4` | Bewerten, ohne Antwort anzuzeigen |
| „Esc“ | Sitzung beenden |
| „Strg/Befehl + E“ | Aktuelle Karte bearbeiten (noch nicht implementiert) |
| „Strg/Befehl + D“ | Aktuelle Karte löschen (wird auch global für „Gehe zum Dashboard“ verwendet) |
| „Strg/Befehl + S“ | Karte sperren |
| `Strg/Befehl + H` | Kartengeschichte |

### Warteschlangenverknüpfungen

| Verknüpfung | Aktion |
|----------|--------|
| „Strg/Befehl + F“ | Fokussuche |
| `Strg/Befehl + A` | Alles auswählen |
| „Löschen“ | Ausgewählte löschen |
| „Strg/Befehlstaste + Klicken“ | Mehrfachauswahl |
| `Umschalt+Klick` | Bereichsauswahl |

### Verknüpfungen zum Dokument-Viewer

| Verknüpfung | Aktion |
|----------|--------|
| „Strg/Befehl + F“ | Im Dokument suchen |
| `Strg/Befehl + C` | Ausgewählten Text kopieren |
| „Strg/Befehl + E“ | Auszug aus Auswahl erstellen |
| `Strg/Befehl + H` | Auswahl hervorheben |
| „Strg/Befehl + Umschalt + Q“ | Angedockten Split Q&A Creator umschalten |
| `Strg/Befehl + J` | Toggle Auswahl-verankerter Socratic Margin-Thread |
| „C“ | Erstellen Sie mit einem Tastendruck verkettete Lückentexte aus der Auswahl |
| „B“ | Setzen Sie ein Lesezeichen und extrahieren Sie die letzten 30 Sekunden des aktiven TTS/Audios (außerhalb der Eingänge) |
| „Alt“ (halten) | Ghost Context Einblick in die Extract-Rezension |
| „Umschalt + Rad“ | Nudge-Priorität ±5 % auf dem SelectionActionBar-Prioritätschip |
| „Umschalt + Ziehen“ | Knoten im 2D-Wissensgraphen mit dem Lasso auswählen |
| `Strg/Befehl + Scrollen` | Zoomen Sie das Dokument (Symbolleisten-Steuerelemente sind ebenfalls verfügbar) |
| `F11` | Vollbild |

---

## FAQ

**F: Wie füge ich Newsletter zu Plethora hinzu?**
A: Sie können Newsletter auf zwei Arten hinzufügen:
1. **Newsletter-Verzeichnis**: Klicken Sie auf RSS → Newsletter-Symbol (📬) → Durchsuchen und abonnieren Sie kuratierte Newsletter
2. **Direkte URL**: Kopieren Sie eine beliebige Newsletter-URL (Substack, Beehiiv usw.) → RSS → Feed hinzufügen → URL einfügen. Plethora erkennt den RSS-Feed automatisch.

**F: Warum werden auf meinem NotebookLM keine Videos, Audiodateien, Infografiken oder Folien angezeigt?**
A: Für Medienartefakte muss ihre Datei generiert und bereit sein, bevor sie in der Vorschau angezeigt werden kann. Warten Sie, bis die Generierung abgeschlossen ist, und öffnen Sie dann das Artefakt erneut. Video/Audio und Infografiken versuchen es automatisch über einen alternativen Medienpfad erneut, und Foliensätze bieten die Option „Mit alternativem Viewer öffnen“, wenn sie nicht geladen werden. Wenn es immer noch fehlschlägt, verbinden Sie NotebookLM erneut unter Einstellungen → Integrationen und generieren Sie das Artefakt neu.

**F: Welche Newsletter-Plattformen werden unterstützt?**
A: Plethora unterstützt RSS-Feeds von Substack-, Beehiiv-, Ghost-Blogs, Buttondown-, ConvertKit-, Revue-, Medium- und WordPress-Sites. Die meisten Newsletter veröffentlichen RSS-Feeds – suchen Sie auf der Website des Newsletters nach einem RSS-Link oder fügen Sie „/feed“ zur URL hinzu.

**F: Wie viele Karten sollte ich pro Tag überprüfen?**
A: Beginnen Sie mit 20–50 pro Tag. Passen Sie es an Ihren Zeitplan und Ihre Ziele an. Konsistenz ist wichtiger als Volumen.

**F: Wie viele Karten kann ich pro Tag erstellen?**
A: So viele Sie möchten, aber konzentrieren Sie sich auf Qualität statt Quantität. 10–20 gut gemachte Karten sind besser als 50 schlechte.

**F: Welche Bindungsrate sollte ich anstreben?**
A: 90 % ist der empfohlene Standardwert. Passen Sie den Wert auf 85 % an, wenn Sie zu viele Rezensionen haben, oder auf 95 % für kritisches Material.

**F: Kann ich Plethora für Sprachen verwenden?**
A: Auf jeden Fall! Den vollständigen Arbeitsablauf finden Sie im Abschnitt [Sprachenlernen](#Sprachlernen) – Profile, Wörterbucheinblick, der KI-Tutor, Hospitation/Diktat/Aussprache/Schreibübungen, mediengerechte Wiedergabe und Empfehlungen zu Lernplanlücken. Es eignet sich auch hervorragend für Vokabel-, Grammatik- und Satzkarten – verwenden Sie Lückentextkarten für Grammatikmuster.

**F: Wie gehe ich mit mathematischen Gleichungen um?**
A: Verwenden Sie die LaTeX-Syntax in Karten. Verwenden Sie für OCR den Mathpix-Anbieter, um optimale Ergebnisse mit mathematischen Inhalten zu erzielen.

**F: Kann ich mit Anki synchronisieren?**
A: Ja! Konfigurieren Sie AnkiConnect unter Einstellungen → Integrationen → Anki für die bidirektionale Synchronisierung.

**F: Was ist der Unterschied zwischen Sperren und Löschen?**
A: Durch das Sperren werden Karten vorübergehend ausgeblendet (die Sperre kann aufgehoben werden). Durch das Löschen wird es dauerhaft entfernt (kann aus dem Backup wiederhergestellt werden).

**F: Wie oft sollte ich eine Bewertung abgeben?**
A: Täglich ist ideal. Wenn Sie Tage verpassen, sammeln sich die Karten an, gehen aber nicht „verloren“ – holen Sie einfach nach, wenn Sie können.

**F: Kann ich Plethora auf mehreren Geräten verwenden?**
A: Diese Ausgabe synchronisiert Ihre Bibliothek nicht automatisch zwischen Geräten. Verwenden Sie **Sichern und Wiederherstellen**, um eine lokale Kopie Ihrer Bibliothek zu übertragen.

**F: Sind meine Daten privat?**
A: Ihre Bibliothek wird auf Ihrem Gerät gespeichert. Optionale Dienste wie konfigurierte KI-Anbieter oder Speicherintegrationen können Daten erhalten, wenn Sie sie verwenden.

**F: Wie exportiere ich meine Karten?**
A: Einstellungen → Backup → Exportieren, oder verwenden Sie Anki Sync, um in das .apkg-Format zu exportieren.

---

## Änderungsprotokoll

Versionsverlauf und Aktualisierungen finden Sie unter [CHANGELOG.md](https://github.com/melpomenex/Plethora/blob/main/CHANGELOG.md).

---

**Viel Spaß beim Lernen! 🚀**

Gebaut mit ❤️ unter Verwendung von Tauri + React + Rust
