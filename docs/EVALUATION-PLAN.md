# ModelAtlas – Plan für die Nutzerevaluation

Stand 29. November 2026, präzisiert anhand der interviewbasierten Personas und der Projektpräsentation. Vorbereitung einer formativen Studie am aktuellen Prototyp. Es liegen noch keine Studienergebnisse vor.

Die Durchführung erfolgt mit dem [Moderationsleitfaden](EVALUATION-LEITFADEN.md). Pro Person wird eine Kopie der [Erhebungsvorlage](EVALUATION-BOGEN.md) verwendet. Diese Dokumente ersetzen für die nächste Evaluationsrunde den älteren Vergleichsentwurf in USABILITY-STUDY.md. Eine zweite Vergleichsoberfläche ist nicht implementiert.

## Grundlage und Herleitung

Semler, J. und Tschierschke, K. (2019). *App-Design: Das umfassende Handbuch*. Rheinwerk Verlag. Gelesen wurden die zunächst sechs und die beiden ergänzenden PDF-Ausschnitte. Die Dateien ohne Nummer und mit „(2)“ decken beide S. 200–207 ab.

| Bereitgestellter Ausschnitt | Buchseiten | Übernahme in diese Studie |
| --- | --- | --- |
| Ohne Nummer und (2) | 200–207 | Forschungsziel, Zielgruppe, Rekrutierung, Methode, Equipment und risikoreiche Annahmen vorab definieren |
| (3) | 208–213 | Forschungsfragen von Teilnehmerfragen trennen, Einstieg–Durchführung–Abschluss, Bias reflektieren, pseudonymisiert dokumentieren |
| (4) | 214–217 | Beobachtungen erneut durchgehen, einzeln codieren, clustern, Widersprüche untersuchen und Erkenntnisse ableiten |
| (5) | 218 | Ergebnisse so kommunizieren, dass daraus konkrete Entscheidungen entstehen |
| (1) | 239–248 | Moderierte, szenariobasierte Aufgabenanalyse, lautes Denken, messbare Hypothesen, Erfolg und Zeit dokumentieren, kleine iterative Testrunden |
| (6) | 249–257 | Evidenz und Annahmen unterscheiden; Persona-Synthese und Journey als ergänzende Sichten; Usability-Testbericht mit Vier-Felder-Matrix als Ergebnisformat |
| (7) | 258–261 | Respekt, Verantwortung und Ehrlichkeit bei Teilnahme, Interpretation und Veröffentlichung |

Zusätzlich gelesen wurden `ModelAtlas-Personas (1).pdf` (drei Profile, S. 1–3) und `ModelAtlas-AktuellerStand (1).pptx` (15 Folien). Nach Angabe des Projektverantwortlichen entstanden die Personas aus Interviews vor der Implementierung. Originalinterviews, Stichprobenbeschreibung und Transkripte liegen hier nicht vor. Interviewbefunde werden daher als überlieferte Synthese behandelt; die Sätze auf den Persona-Karten sind ohne Originalbeleg keine verifizierten Interviewzitate. Die Kontextdimensionen aus Folie 9 werden als dort verwendetes Analyseraster übernommen, ohne damit die dort genannte Originalquelle eigenständig geprüft zu haben.

Die konkrete Verbindung zwischen Personas, Praktiken, Testbefunden und überarbeitbaren Folien ist in [Synthese und Präsentation](EVALUATION-SYNTHESE.md) vorbereitet.

Die folgenden Aufgaben, Zeitbudgets, Stichprobeneinteilungen und Entscheidungskriterien sind eine eigene Operationalisierung für ModelAtlas. Sie sind keine Vorgaben oder validierten Skalen aus dem Buch. Auf wörtliche Übernahmen wird verzichtet. Die Quellenangaben beziehen sich auf die gedruckten Buchseiten, nicht auf PDF-Seitennummern.

## Zweck und Grenzen

Wir wollen erkennen, ob interessierte Nutzer mit ModelAtlas ein zu ihrem Hardwarebudget passendes Sprachmodell auswählen, die Grenzen der Schätzungen verstehen und Community-Erfahrungen sinnvoll einbeziehen können. Die Ergebnisse dienen der nächsten Designiteration.

Untersucht werden die bestehende englische Oberfläche, Navigation, Informationshierarchie, Verständlichkeit, Formulare und Rückmeldungen. Enthalten sind Explorer/Discover, Hardware, Details, Varianten, Favoriten und Vergleich, Simulation, öffentliche Community, Account und Rezensionen. Technische Sicherheit, echte Inferenzleistung und statistisch repräsentative Marktakzeptanz werden durch diese Studie nicht nachgewiesen. Moderation und administrative Abläufe gehören in eine gesonderte technische Abnahme.

Die Prüfung des Style Guides ist eine vorgelagerte Expertenprüfung. Teilnehmer sollen keine Token oder CSS-Regeln bewerten. Sie zeigen durch ihr Verhalten, ob Hierarchie, Abstände und Bedienelemente verständlich sind.

## Forschungsfragen entlang der Auswahlpraxis

**Leitfrage: Wie unterstützt ModelAtlas technisch erfahrene Menschen dabei, für ihre konkrete Aufgabe und vorhandene Hardware eine begründete Auswahl lokaler Modellvarianten für eigene Praxistests zu treffen, und wo bleiben Hürden gegenüber ihrer bisherigen Recherche?**

Die Fragen beziehen sich auf Ziele, Entscheidungen und Arbeitsweisen. Einzelne Funktionen sind mögliche Hilfsmittel. Ob jemand einen Button bedienen kann, ist ein ergänzender Usability-Befund und beantwortet noch keine Frage nach praktischem Nutzen. Die folgenden Forschungsfragen sind für die Auswertung bestimmt und werden den Teilnehmern nicht als Aufgaben vorgelesen.

| ID | Forschungsfrage | Herleitung aus den vorhandenen Daten | Was wir konkret untersuchen | Erhebung |
| --- | --- | --- | --- | --- |
| F1 | Wie kommen Nutzer von ihrem Vorhaben und ihren Hardwaregrenzen zu einer überschaubaren Auswahl von Modellen, die sie tatsächlich ausprobieren würden? | Kevin braucht Orientierung; Martin möchte wenige nachvollziehbare Kandidaten. Folien 10–11: vorbereiten und entdecken. | Welche Kriterien zuerst gesetzt werden, wo Orientierung fehlt, welche Kandidaten ausgeschlossen werden und ob am Ende eine begründete kleine Auswahl steht. | Einstieg, T1, T8 |
| F2 | Wie wägen Nutzer Qualität, Antwortgeschwindigkeit und Speicherbedarf für ihre Aufgabe gegeneinander ab, und wie passen sie ihre Auswahl bei veränderten Anforderungen an? | Kevin erlebte trotz guter Ergebnisse unbrauchbar lange Antworten; Martin betrachtet Kontext und Variante; Lukas priorisiert je nach Aufgabe Tempo bei ausreichender Qualität. | Warum eine Variante akzeptabel ist, welche Wartezeit die Person hinnehmen würde und ob ein höherer Kontext ihre Entscheidung verändert. Beobachten, ob Schätzungen als sichere Zusagen missverstanden werden. | T2–T3, T8 |
| F3 | Welche Angaben und Erfahrungen brauchen Nutzer, um einen Kandidaten für ihr eigenes Setup beurteilen zu können, und wann recherchieren sie außerhalb von ModelAtlas weiter? | Martin prüft Modellkarten und Testbedingungen; Kevin orientiert sich an Community-Empfehlungen; beide müssen fremde Angaben auf ihren Einsatz übertragen. | Welche Quellen oder Erfahrungsberichte die Entscheidung stützen oder verändern, ob deren Bedingungen übertragbar sind und welche Informationen fehlen. | Einstieg, T2, T4–T5, T8 |
| F4 | Wie behalten Nutzer beim Wechsel zwischen Recherche, Detailansicht und Vergleich ihre Kandidaten und offenen Fragen im Blick, sodass sie ihre Auswahl später wieder aufnehmen können? | Martin möchte eine speicherbare Testauswahl; die Folien beschreiben eine Recherche über verteilte Angaben und Varianten. | Verlorene Orientierung, erneute Sucharbeit, Sicherung konkreter Varianten und Rückkehr zur begonnenen Recherche. Nicht nur vorhandenen Zustand prüfen, sondern ob er beim Weiterarbeiten hilft. | T1–T2, T5, T8; Rückblick zur späteren Wiederaufnahme |
| F5 | Welche Fragen oder eigenen Erfahrungen würden Nutzer im Verlauf ihrer Modellauswahl mit anderen teilen, und welche Hürden entstehen dabei? | Empfehlungen und Foren gehören zur bisherigen Recherche. Ein Bedarf, selbst auf ModelAtlas zu veröffentlichen, ist aus den Personas noch nicht belegt. | Anlass und gewünschter Inhalt eines Austauschs, nötiger Testkontext, Bereitschaft zur Veröffentlichung und Aufwand von Konto und Formular. Erzwungene Aufgaben getrennt von freiwilligem Bedarf auswerten. | T4–T7, Rückblick |
| F6 | Welchen Teil ihrer bisherigen Recherche kann ModelAtlas aus Sicht der Nutzer übernehmen, und welche eigenen Prüfungen bleiben vor dem Alltagseinsatz erforderlich? | Martin will Rechercheaufwand senken; Kevin will ein alltagstaugliches Modell; Lukas ist mit eigenen Tests zufrieden. Folien 10–14: Vorauswahl geht der Erprobung voraus. | Konkreter Platz im bisherigen Ablauf, wahrgenommener Zusatznutzen oder fehlender Bedarf, vorbereiteter eigener Test und verbleibende Unsicherheit. | Einstieg, T8, Abschluss; Fachgespräch separat |

F1–F3 und F6 bestimmen den Kernnutzen. F4 untersucht die Fortführung der Recherche, F5 den ergänzenden Austausch. Unterschiede zwischen Kevin- und Martin-nahen Arbeitsweisen werden beschrieben, ohne bei der kleinen Stichprobe allgemeine Gruppenunterschiede zu behaupten.

### Auswertungslogik

Pro Frage werden hilfreiche und hinderliche Situationen, Entscheidungen und offene Bedürfnisse mit Belegen gesammelt. Ausgangspunkt sind vorläufige Erwartungen: eine kleine begründete Auswahl ist möglich (F1), Abwägungen und Unsicherheiten werden erkennbar (F2/F3), begonnene Recherche lässt sich fortsetzen (F4), und der Übergang zum eigenen Test ist klar (F6). Ob eigener Austausch gebraucht wird, bleibt ausdrücklich offen (F5). Diese Erwartungen dürfen durch Beobachtungen eingeschränkt oder widerlegt werden.

Aufgabenerfolg, Zeit und Bedienfehler erklären, wo der Ablauf stockt. Für die Forschungsfragen zählt zusätzlich, **warum** jemand eine Variante auswählt, Angaben verwirft, weiter recherchiert oder keinen Nutzen sieht. Ein technisch passender Kandidat allein belegt keine Alltagstauglichkeit. Aussagen über eingesparte Recherchezeit, dauerhafte Wiederaufnahme oder tatsächlichen Modellerfolg benötigen einen späteren Alltagsdurchlauf. In der Kernsitzung werden nur beobachtete Handlungsschritte und berichtete Erwartungen erfasst.

## Präzisierung aus Personas und Präsentation

Die bisherige Forschung beantwortet Fragen nach Zielen und heutigen Arbeitsweisen. Die Evaluation prüft nun, ob der implementierte Prototyp diese Bedürfnisse unterstützt. Die bloße Existenz einer Funktion bestätigt noch keinen Nutzen.

| Profil und Quelle | Überlieferter Bedarf | Konsequenz für die Evaluation |
| --- | --- | --- |
| Kevin Neu, Persona-PDF S. 2, Folien 3–4 | Technisch erfahren, wenig Erfahrung mit lokaler Auswahl; brauchbare Geschwindigkeit bei RTX 3060 mit 12 GB VRAM und 48 GB RAM; Kennzahlen schwer übertragbar | Primäre Nutzungsgruppe. T1–T3 auf Orientierung und falsche Sicherheit prüfen. Nach T4 fragen, ob Erfahrungen die konkrete Entscheidung verändern. |
| Martin Pragmatisch, Persona-PDF S. 1, Folie 5 | Wenige begründete Kandidaten, exakte Varianten, Quellen und Bedingungen; RTX 3090 mit 24 GB VRAM und 128 GB RAM | Sekundäre Nutzungsgruppe. In T2 Quellen und Varianten prüfen lassen. In T8 kleine Testauswahl und offene Prüfpunkte benennen lassen. |
| Lukas Spezial, Persona-PDF S. 3, Folie 6 | Eigene aufgabenspezifische Tests; derzeit kein Produktbedarf; Qualität und Geschwindigkeit im konkreten Projekt | Ergänzendes Expertengespräch, separat protokolliert. Score-Erklärbarkeit und Grenzen diskutieren. Keine positive Nutzungsabsicht voraussetzen. |

Die Produktideen der Präsentation werden innerhalb dieser Fragen untersucht. Der Score ist bei F1–F3 ein mögliches Hilfsmittel zur Auswahl und Einordnung. Seine Nutzung wird nicht vorausgesetzt. Der vorhandene zusammengesetzte Suitability-Score ist nicht automatisch eine validierte aufgabenspezifische Qualitätsmessung. F6 betrachtet die Übergabe an eigene Tests. T8 verbindet Auswahl, Begründung und offene Prüfpunkte; eine hohe Zahl allein ist keine ausreichende Begründung. Ob der spätere Praxistest gelingt und Recherchezeit spart, bleibt ohne Feldbeobachtung offen.

Die Praxisfolge aus den Folien lautet Auswahl vorbereiten → Modelle entdecken → Angaben einordnen → Kandidaten vergleichen → Modelle erproben → Ergebnisse nachbereiten. T1 deckt die ersten beiden Schritte ab, T2–T4 Einordnung und Vergleich, T8 die Vorbereitung des Praxistests. T5–T7 prüfen Community und Veröffentlichung als Erweiterung. Eine tatsächlich durchgeführte lokale Erprobung ist in der Kernsitzung nicht enthalten. Eine Rezension nach fiktivem Testszenario weist keine reale Modellqualität oder freiwillige Beteiligungsbereitschaft nach.

| Kontextdimension aus Folie 9 | Erhebung bzw. Kontrolle |
| --- | --- |
| Personenbezogen | Auswahlziel, Erfahrung und Qualitätsanspruch im Screener und Einstieg |
| Kulturell | Verständnis englischer Fachbegriffe und eigene Interpretation in T2/T8 |
| Sozial | Bedeutung von Foren, Quellen und Community in T4; konkrete letzte Recherche erfragen |
| Physisch | Browser, Eingabegerät und Viewport. Testrechner von simulierter Zielhardware unterscheiden. |
| Temporal | Erstnutzung, Aktualität und wiederholte Recherche erfragen; keine langfristige Effizienz aus einer Sitzung ableiten |
| Räumlich | Ort, Remote-/Vor-Ort-Bedingungen und Zugang zum späteren Ausführungssystem |

Diese Dimensionen sind Kontextbeschreibungen, keine zusätzlichen Bewertungsskalen.

## Personen und Rekrutierung

Vorgeschlagen sind ein Pilot mit einer Person und anschließend sechs bis acht Personen. Der Pilot dient der Prüfung von Aufgaben und Dauer und wird bei Änderungen am Leitfaden getrennt ausgewertet. Richtwert für eine Runde sind 60–70 Minuten pro Person, danach 15 Minuten Dokumentation und Pause. Zwei halbe bis drei halbe Tage plus Auswertung einplanen.

Gesucht werden Erwachsene mit tatsächlichem Interesse an der Auswahl von Sprachmodellen. Von sechs bis acht Personen sollen vier Kevin-nahe Profile und zwei bis vier Martin-nahe Profile teilnehmen. Zusätzlich ist ein separates Fachgespräch mit einer Lukas-nahen Person sinnvoll; dieses zählt nicht zum Nenner der Nutzungstests. Rekrutiert wird anhand von Arbeitsweise, Ziel und Erfahrung, nicht anhand von Alter, Namen oder Berufstitel der Personas. Alle müssen die englischen UI-Texte ausreichend verstehen. Die Sitzung kann auf Deutsch stattfinden.

Kevin-nah bedeutet regelmäßige KI-Nutzung, erste oder fehlende lokale Versuche und tatsächlicher Orientierungsbedarf. Martin-nah bedeutet regelmäßiger lokaler Betrieb, bewusste Variantenwahl und Interesse an einer gezielten Verbesserung des vorhandenen Setups. Mischprofile sind zulässig und werden beschrieben. Erneut eingeladene Interviewteilnehmer wegen Vorwissen kennzeichnen; möglichst auch unbeteiligte Personen rekrutieren. Die Verteilung ist keine Schätzung der Persona-Anteile in der Bevölkerung.

Kurzer Screener vor Einladung

1. Wofür nutzen Sie Sprachmodelle aktuell oder möchten sie einsetzen?
2. Haben Sie bereits ein Modell auf dem eigenen Rechner ausgeführt? Wann zuletzt und wie häufig?
3. Wie wählen Sie derzeit Modelle aus?
4. Wie vertraut sind Sie mit VRAM, Quantisierung und Kontextlänge? Jeweils unbekannt / schon gehört / kann ich erklären.
5. Können Sie eine englische technische Weboberfläche nutzen?
6. Kennen Sie ModelAtlas bereits oder haben Sie daran mitgearbeitet?
7. Welches Gerät nutzen Sie normalerweise für solche Recherchen? Benötigen Sie eine bestimmte Bedienform oder Unterstützung?

Über Hochschulgruppen und thematisch passende Kontakte rekrutieren. Entwickler des Projekts aus der Hauptrunde ausschließen. Beziehung zum Moderator und frühere Produktkenntnis dokumentieren. Freunde allein bilden keine belastbare Zielgruppenmischung. Vergütung bzw. ein einheitliches Dankeschön vor Einladung festlegen, unabhängig von positivem Feedback und Aufgabenerfolg.

## Methode und Ablauf

Moderierte Einzeltests am selben Desktop-Setup, möglichst vor Ort. Eine Person moderiert, eine zweite beobachtet und protokolliert, sofern verfügbar. Alleinmoderation ist möglich und wird als Einschränkung dokumentiert. Remote nur mit vorher geprüftem Zugang zur Testinstanz. Ein Link auf localhost des Moderators reicht dafür nicht.

| Phase | Budget | Inhalt |
| --- | --- | --- |
| Einstieg | 5 Minuten | Information, Zustimmung, Freiwilligkeit |
| Kontext | 5 Minuten | Bisherige Modellauswahl und Erwartungen, keine Funktionsführung |
| Kernaufgaben T1–T5 sowie T8 | 30 Minuten | Modellentscheidung, Details, Simulation, Community und begründete Testauswahl |
| Account und Beitrag T6 | 8 Minuten | Registrierung, Verifizierung, Login, Veröffentlichung |
| Rezension T7 | 7 Minuten | Erstellen, Wiederfinden und Bearbeiten |
| Rückblick | 5 Minuten | Wichtigste Beobachtungen, Gestaltung, Vertrauen und Nutzen |
| Reserve | 5 Minuten | Übergänge und technische Unterbrechungen |

Lautes Denken anregen, ohne einzelne Bedienelemente zu benennen. Zunächst beobachten, vertiefende Warum-Fragen im Rückblick stellen. Zeitangaben dienen der Diagnose und nicht einem Leistungsvergleich zwischen Personen. Lautes Denken und Moderation beeinflussen die Dauer.

Bei sechs Personen gibt es keine sinnvolle statistische Trennung zahlreicher Geräte- oder Erfahrungsgruppen. Die Kernrunde bleibt daher auf Desktop. Ein ergänzender schmaler Durchlauf mit zwei bis drei Personen auf 390 bzw. 768 CSS-Pixeln prüft Navigation, Dialoge und geöffneten Vergleich. Ergebnisse separat kennzeichnen. Ein Tastaturdurchlauf durch Formulare ergänzt die Beobachtung, ersetzt aber keinen Test mit Menschen, die darauf angewiesen sind.

## Technische Vorbereitung und gleiche Ausgangslage

Die aktuelle Implementierung wurde anhand von Routing, Workspace, Simulation, Community- und Review-Komponenten sowie Betriebs- und Demo-Dokumentation berücksichtigt. Dies ist keine neue vollständige Laufzeitabnahme.

1. Eine isolierte lokale Studieninstanz nutzen. Vor Änderungen an vorhandenen Daten nach [Betriebsanleitung](COMMUNITY-OPERATIONS.md) sichern. Keine private Alltagsdatenbank für Teilnehmer verwenden.
2. Für den einmaligen Aufbau der Studienkopie `dotnet run --project server/ModelAtlas.Api -- --seed-demo` ausführen, während die API gestoppt ist. Danach normal gemäß README starten. Der Seed ist idempotent, setzt veränderte Daten aber nicht bei jeder Sitzung auf einen identischen Zustand zurück.
3. Pro Person frisches Browserprofil und eindeutiges Studienkonto verwenden. Für identische Daten die isolierte, vorbereitete Studienkopie zwischen Sitzungen bei gestoppter API gemäß Betriebsanleitung wiederherstellen. Keine manuellen Löschungen in der Alltagsdatenbank. Backups und Sitzungsdaten privat halten.
4. Commit-ID, Katalogstand, Datum, Browser, Viewport und Verifizierungsmodus protokollieren. Innerhalb einer Runde keine UI-Änderungen. Notwendige Fehlerbehebungen als neue Version mit betroffenen Sitzungen kennzeichnen.
5. Startzustand ist ausgeloggt im Explorer, ohne lokale Favoriten, Vergleich und Hardwarewerte. Für T1 einheitlich 12 GiB VRAM, 32 GiB RAM, 8K Kontext und keinen zusätzlichen Mindestgeschwindigkeitsfilter verwenden. Dies ist ein kontrolliertes Szenario, nicht die exakte Persona-Hardware: Kevin hat laut Profil 48 GB RAM, Martin 24 GB VRAM und 128 GB RAM. Geeignetes GPU-Profil und verfügbare Eingaben im Pilot prüfen. Freie Erkundung mit eigener Zielhardware getrennt dokumentieren und nicht in die gemeinsamen Aufgabenzeiten einrechnen.
6. Für T1/T2 zwei tatsächlich geeignete Releases und ihre Varianten über die laufende App/API vorab prüfen. IDs, Quantisierungen, Status bei 8K/32K und Erwartungsantworten im Bogen hinterlegen. Nicht voraussetzen, dass jedes Modell bei Kontextänderung seinen Status wechselt. Bei fehlenden Kandidaten Szenario vor der Hauptrunde anpassen.
7. Für T4 einen Release mit mehreren Rezensionen wählen, der noch keine Rezension des neuen Teilnehmerkontos besitzt. Für T5 einen passenden vorhandenen Frage-Thread auswählen und ID/Titel sowie Suchbegriff intern festhalten. Ein geöffneter Thread und Modellbereich müssen denselben Review-Datensatz zeigen.
8. Seed-Zeitstempel haben den festen Bezugstag 29.11.2026. Trending kann später mangels neuer Aktivität andere Reihenfolgen zeigen. Termin und sichtbaren Zustand prüfen, keine populären Beiträge an vorgegebenen Positionen voraussetzen.
9. Für T6 individuelle künstliche Anmeldedaten und eine ausschließlich für die Studie kontrollierte Adresse bereitstellen. Entwicklungspfad zur lokalen Ein-Klick-Verifizierung vorher prüfen. Der Modus wird erklärt, ohne den Button vorzuführen. Kein Versand echter E-Mails behaupten. Produktions-SMTP-Verständlichkeit kann damit nicht bewertet werden.
10. Registrierung, Feldfehler, Login, Publish, Review-Edit und Datenpersistenz einmal technisch durchspielen. Bei Fehlern T6/T7 nicht als nutzerverursachten Misserfolg interpretieren. Separaten technischen Ausfall vermerken und bei Bedarf mit vorbereitetem Ersatzkonto fortsetzen.
11. Vorbereitete harmlose Avatar-Datei für die optionale Account-Aufgabe bereitlegen. Kein privates Foto verlangen. Aufnahme und Bildschirmfreigabe prüfen, private Benachrichtigungen ausschalten.

Die Demo-Beiträge und Bewertungen sind künstlich. Vor Beginn kurz darauf hinweisen. Gegenstand ist der Umgang mit der Darstellung, nicht die Glaubwürdigkeit der behaupteten Testerfahrungen. Im Abschluss die Interpretation der Simulation nochmals aufklären, sofern nötig. Verständnisfragen dazu erst nach T3 stellen, um die Antwort nicht vorzugeben.

## Messung und Entscheidung

Pro Aufgabe werden binärer Aufgabenerfolg, Hilfebedarf, Dauer, beobachtete Probleme und subjektive Schwierigkeit separat dokumentiert. Erfolg bedeutet, dass das vorher festgelegte Ziel erreicht wurde. Zusätzlich „selbstständig“ oder „mit Hilfe“ angeben. Technisch nicht durchführbare Aufgaben als „nicht auswertbar“ führen und aus dem betreffenden Nenner nehmen. Keine stillen Ausschlüsse.

Nach jeder Aufgabe fragen: „Wie einfach oder schwierig war diese Aufgabe?“ Skala 1 sehr schwierig bis 7 sehr einfach, mit optionaler Begründung. Das ist eine einfache projektspezifische Einzelfrage, kein validierter Gesamtfragebogen. Fehlende Antworten bleiben leer. Bei T2–T4 zunächst offene Verständnisantworten wörtlich notieren, dann anhand der vorbereiteten Kriterien richtig / teilweise / falsch codieren.

Vorläufige Iterationsregeln, nach Pilot vorab festschreiben

- Eine falsche Gewissheit über reale Modellausführung oder garantierte Hardwaretauglichkeit wird auch als Einzelbeobachtung untersucht.
- Ein blockierter Kernablauf oder ein verlorener Inhalt mit fehlendem Ausweg hat höchste Priorität.
- Dasselbe Hindernis bei mindestens zwei Personen führt zu einer konkreten Änderungshypothese und erneutem Test.
- Bei weniger als allen bis auf einer Person mit selbstständigem Erfolg je Kernaufgabe wird der Ablauf überarbeitet. Immer den tatsächlichen Bruch berichten, etwa 5 von 7, statt nur einen Prozentwert.
- Einzelne Geschmacksurteile sammeln, jedoch erst mit beobachtetem Problem oder wiederkehrendem Bedürfnis als Designpriorität behandeln.

Dies sind interne Entscheidungshilfen, keine statistischen Hypothesentests oder Abnahmegrenzen für eine allgemeine Nutzbarkeit. Weder NPS noch ein Gesamtmittel über alle Aufgaben sind für die erste kleine Prototyprunde vorgesehen. Der Schwerpunkt liegt auf beobachtbarer Zielerreichung und erklärbaren Problemen.

## Datenschutz und organisatorische Angaben

Vor Einladung Verantwortlichen, Kontakt, Speicherort, Zugriffsberechtigte und Löschdatum in der Vorlage ausfüllen. Teilnahme und Aufzeichnung getrennt zustimmen lassen. Aufzeichnung ist optional, Notizen genügen als Ersatz. Nur nötige Daten erheben, IDs P01 usw. verwenden, Kontaktliste getrennt aufbewahren. Keine echten Passwörter, privaten Profilbilder oder persönlichen Prompt-Inhalte erfassen. Aufnahme bei Zugangsdaten pausieren.

Vorgeschlagenes Löschziel für Rohaufnahmen ist 30 Tage nach Abschluss der Auswertung. Den konkreten Termin vor der Sitzung mitteilen und institutionelle Anforderungen berücksichtigen. Einwilligungen, Aufnahmen und ausgefüllte Bögen gehören nicht in Git. Für Berichte nur bereinigte Zitate mit gesondert geklärter Freigabe verwenden. Eine Rücknahme ist bis zur vereinbarten Anonymisierung über die Teilnehmer-ID zuordenbar. Die Vorlage ist eine organisatorische Vorbereitung, kein Ersatz für die institutionell freizugebende Datenschutzerklärung.

## Analyse und Kommunikation

Zentrales Ergebnisformat ist der Usability-Testbericht mit der Vier-Felder-Matrix nach S. 255–257. Persona-Synthese-Cluster und Journey ergänzen den Bericht um Bedürfnis- und Praxisbezug. Ausfüllbare Strukturen und das Storyboard zur Überarbeitung der Präsentation stehen in [Synthese und Präsentation](EVALUATION-SYNTHESE.md). Evidenz aus ursprünglichen Interviews, neuen Beobachtungen, Selbstauskünften und Expertengesprächen bleibt unterscheidbar.

Unmittelbar nach jeder Sitzung 15 Minuten Notizen ergänzen und erste Eindrücke als vorläufig markieren. Nach der Runde möglichst zu zweit auswerten, entsprechend S. 214–218

1. Reliving – Sitzungsverlauf anhand der Belege rekonstruieren.
2. Coding – je Beobachtung einen Gedanken mit Person, Aufgabe und Zeitmarke festhalten. Beobachtung, Aussage und eigene Interpretation trennen.
3. Clustering – ähnliche Probleme zusammenführen, etwa Orientierung, Hardwareverständnis, Vertrauen, Formularrückmeldung. Auch Gegenbeispiele erhalten.
4. Making Sense – Zusammenhänge und Widersprüche prüfen. Ein geäußerter Wunsch ist noch keine nachgewiesene Ursache. Für jede priorisierte Änderung Beleg, alternative Erklärung und erneute Prüfaufgabe formulieren.

Der Bericht enthält Stichprobe und Version, Ergebnisse pro Aufgabe, drei bis fünf zentrale Befunde mit Beispielen, Schwere und betroffenen Personen, konkrete nächste Maßnahmen und Grenzen. Bei Zeiten Median und Spannweite mit auswertbarem n angeben und unterstützte Durchläufe kennzeichnen. Abbruchzeiten nicht als schnelle Erfolge werten. Keine Repräsentativität oder Überlegenheit gegenüber einer nicht getesteten Alternative behaupten.

Für die Vorstellung eine kurze Geschichte entlang Modellauswahl → Entscheidung → Community verwenden. Nur die wichtigsten Befunde mit bereinigtem Screenshot und belegtem Nutzerverhalten zeigen. Danach nächste Änderungen und geplanten Nachtest nennen. Nach den priorisierten Verbesserungen eine weitere kleine Runde durchführen.
