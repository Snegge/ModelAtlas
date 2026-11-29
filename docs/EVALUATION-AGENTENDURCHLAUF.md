# Welche Modelle sind einen eigenen Test wert?

**Moderierter Persona-Durchlauf mit drei KI-Agenten · 29. November 2026 · ModelAtlas**

## Durchführung

Ein Moderator führte drei eigenständige Sitzungen mit jeweils einem Subagenten des Modells `gpt-6.1-terra` und Reasoning `medium`. Grundlage war die Originaldatei *ModelAtlas-Personas (1).pdf*, S. 1 Martin, S. 2 Kevin und S. 3 Lukas. Jeder Agent begann mit leerem Gesprächskontext und einer Verdichtung ausschließlich seines Profils. Das eröffnende Gespräch erfasste die aus dem Profil abgeleitete bisherige Auswahlpraxis.

Kevin und Martin erhielten die Rechercheaufgaben T1–T5 und T8 gemeinsam, danach T6/T7 und Rückfragen. Sie kannten dadurch innerhalb des Rechercheblocks die Folgeaufgaben. Die Anweisungen enthielten keine Forschungsfragen, Erwartungsantworten oder Implementierungsdetails. Der Moderator bat ausdrücklich um zwei Kandidaten, einen Bericht und eine Community-Frage. Das Auffinden dieser Dinge belegt aufgabenbezogene Bedienbarkeit. Ob die Agenten von allein danach gesucht hätten, bleibt offen. Lukas erhielt entsprechend dem [Leitfaden](EVALUATION-LEITFADEN.md) eine freie Exploration und ein Fachgespräch.

Alle drei arbeiteten an einer laufenden Oberfläche in eigenen Chrome-Sitzungen (1440 × 900). Playwright stellte den gerenderten Accessibility-Baum, sichtbare Texte und Browseraktionen bereit. Diese Interaktionsform erlaubt gezielte Suche nach Beschriftungen. Visuelle Auffälligkeit für Menschen und Bediengeschwindigkeit lassen sich daraus nicht ableiten. Das Repository stand bei `534a66d`. Verwendet wurden die vorhandenen lokalen Produktionsartefakte des Frontends und der Release-Build der API vom 29.11., jeweils 19:02 Uhr lokaler Zeit. Ein neuer Buildvergleich mit dem Commit erfolgte nicht. Alle drei Healthchecks meldeten `cuda-full-gpu/3.0.0`. Drei getrennte SQLite-Kopien desselben Development-Seeds enthielten anfangs je 24 Konten und 240 Beiträge. Dadurch konnten die Agenten unabhängig veröffentlichen. Der Moderator protokollierte die besuchten Seitenpfade begleitend ohne Abfrageparameter.

## Rechercheprotokolle

Ausgangsszenario für Kevin und Martin war Coding auf einem Zielrechner mit 12 GiB VRAM, 32 GiB RAM und 8K Kontext. Beide wählten die RTX 3060 und setzten den Kontext anschließend auf 32K. Der Zielrechner war auch für Martin vorgegeben. Sein persönliches Linux-System aus der Persona hat eine RTX 3090.

| Aufgabe | Kevin · Einstieg in lokale Modelle | Martin · erfahrener Selfhoster |
| --- | --- | --- |
| T1 · Vorauswahl | Setzte Hardware- und Coding-Kriterien. Merkte Granite-4.2-8B Q4_K_M und Qwen2.5-Coder-7B-Instruct Q5_K_M im Vergleich vor. Bei 8K wurden 8,2 bzw. 7,2 GiB und rund 40 bzw. 43 Token/s angezeigt. | Merkte dieselben Releases jeweils in Q4_K_M vor. Bei 8K lagen die Schätzungen für Qwen und Granite bei 6,3 bzw. 8,2 GiB. Beide Agenten meldeten beim ersten Laden einen Katalogfehler und konnten nach „Retry“ weiterarbeiten. Die Dienste starteten kurz vor den Sitzungen. Die Ursache ist offen. |
| T2 · Längere Dokumente | Verglich bei 32K Qwen Q5_K_M mit 8,6 GiB und Granite Q4_K_M mit 12,3 GiB. Granite überschritt damit das VRAM-Budget. Identifizierte Originalmodellkarte und konkretes GGUF-Artefakt als nächste Quellen. | Betrachtete Qwen zusätzlich in Q5_K_M. Die Seite zeigte bei 32K rund 3,39 GiB Reserve. Wollte Kontextbedingungen, Lizenz und Runtime-Kompatibilität anhand der verlinkten Quellen prüfen. Eine externe Prüfung berichtete keiner. |
| T3 · Wartezeit | Die vorbereitete Qwen-Antwort bei 8K dauerte laut Anzeige rund 11,6 Sekunden. Der Agent bezeichnete das für eine Coding-Aufgabe als akzeptabel, falls sein eigenes Setup ähnlich reagiert. | Bei 32K las der Agent rund 35 Token/s und 14,1 Sekunden einschließlich 0,8 Sekunden simulierter Verarbeitung ab. Für einen begrenzten Coding-Auftrag akzeptabel. Einen echten Prompt-Prefill müsste er messen. |
| T4 · Andere Erfahrungen | Fand 5,8/10 aus fünf Qwen-Reviews. Entnahm einem Entwicklerbericht den Vorschlag, kleine überprüfbare Änderungen zu testen. Die Demo-Kennzeichnung begrenzte die Aussage zur eigenen GPU. | Fand ebenfalls 5,8/10. Im Bericht mit 4/10 erkannte er die Idee eines kleinen Patches samt Regressionstest. Für die Übertragbarkeit fehlte ihm eine reale Messung des Zielsystems. |
| T5 · Recherche fortführen | Öffnete die Frage zur lokalen Prüfung eines Chat-Templates und kehrte zur Fragenliste zurück. | Öffnete dieselbe unbeantwortete Frage und kehrte zur gefilterten Liste zurück. Beide konnten die Threadadresse nennen. Eine pixelgenaue Scrollwiederherstellung wurde nicht gemessen. |
| T8 · Eigener Praxistest | Würde Qwen Q5_K_M und Granite Q4_K_M an denselben kleinen Angular-/C#-Fehleranalysen und einer Automatisierung testen. Will Korrektheit, VRAM, Zeit bis zum ersten Token und Gesamtdauer erfassen. | Würde Qwen und Granite beide in Q4_K_M mit denselben Fehlersuche- und Testaufgaben in llama.cpp oder Continue prüfen. Vergleich bei 8K und 32K mit korrekter Lösung, VRAM-Spitze und Antwortlatenz als Kriterien. |

Belege zum Wiederfinden in einer gleich befüllten Instanz: Qwen-Detailroute `/models/r-e9624a298e92`, Entwicklerbericht `/community/posts/demo-v1-6d65b5a052f478aa1228147b7edfd425`, Chat-Template-Frage `/community/posts/demo-v1-b575c8f10bafd643d4e3d9ed13592709`. Kein lokales Modell wurde ausgeführt.

## Lukas · Fachgespräch

Lukas explorierte die Detailseite von **Qwen3-14B** unter `/models/r-376a28f2479d` und öffnete `/methodology`. Für RTX 4090, 8K und Q8_0 berichtete er Rang 1, einen Score von 88/100, geschätzte 37 Token/s und 19,1 GiB Speicherbedarf. Er konnte den Qualitätsanteil auf eine redaktionelle Bewertung von 80/100 zurückführen. Die Community zeigte 6,8/10 aus fünf Demo-Reviews.

Der Agent würde den Eintrag für die Vorauswahl verwenden. Für eine tatsächliche Umstellung wollte er Tool-Aufrufe, Memory-Abruf und Quellenprüfung mit identischen Aufgaben und wiederholten lokalen Läufen vergleichen. Auf die gezielte Rückfrage zur Entscheidung sagte er, häufigere Fehler bei Tool-Aufrufen oder Quellenprüfung wären für ihn trotz 88/100 ein Ausschlussgrund. Seine Kritik betraf die Wirkung der genauen Rangzahl und die Platzierung des Hinweises auf synthetische Reviews. Das ist eine fachliche Einschätzung des Agenten. Eine tatsächlich beschleunigte Recherche oder Nutzung durch die interviewte Zielgruppe wurde nicht erhoben.

## Schreiben, Wiederfinden und Korrigieren

| Aufgabe | Kevin | Martin |
| --- | --- | --- |
| T6 · Konto, Verifizierung, Rückkehr | Verifizierte lokal, meldete sich ab und wieder an. Er fand Fragenfilter, beide Modelle und 32K-Kontext wieder. Verknüpfte seine Frage zu Angular-/C#-Debugging mit Qwen. | Verifizierte lokal und veröffentlichte seine Frage zum Backend-Debugging. Nach erneutem Login öffnete sich wieder der Fragethread. „Comparison (2/4)“ enthielt beide Varianten. Für Qwen Q4_K_M sah er 7,8 GiB, für Granite 12,3 GiB bei 32K. |
| T7 · Review und Korrektur | Veröffentlichte auf der Modellseite ein ausdrücklich fiktives Review mit 7/10, fand es über „My posts“ und korrigierte auf 8/10. Sah „Edited“ und „Not rated“. | Veröffentlichte auf derselben Modellseite im eigenen Datenbestand ein fiktives Review mit 7/10. Über „My posts“ erreichte er denselben Beitrag, änderte auf 8 und sah die Bearbeitungskennzeichnung. Der Weg über die Community war Teil des Moderationsauftrags. |
| Rückblick | Wichtigster Entscheidungsbeleg war das Überschreiten der VRAM-Grenze durch Granite bei 32K. Als größte Hürde nannte er die Einordnung synthetischer Erfahrungswerte. Er würde nach einem echten Test auch Runtime-Version, Kontext und Messwerte angeben. | Würde den ersten manuellen VRAM-/Kontextvergleich durch ModelAtlas ersetzen. Bei der Hardwarewahl erwischte er zunächst die 8-GiB-Ausführung der RTX 3060. Freiwillig kämen für ihn eine konkrete Frage und später reproduzierbare Messergebnisse infrage. |

**Kontrolle der Schreibvorgänge.** Eine lesende Abfrage der beiden Studienkopien bestätigte pro Persona ein verifiziertes Konto, eine modellverknüpfte Frage und genau ein Review mit Gesamtwertung 8, gesetztem Bearbeitungszeitpunkt und SQL-NULL für Geschwindigkeit. In Martins Kopie wurde zusätzlich der Zwischenstand 7 vor der Bearbeitung gelesen. Bei Kevin ist die anfängliche 7 im Browserbericht belegt. IDs innerhalb der jeweiligen Studienkopie:

| Sitzung | Frage | Review |
| --- | --- | --- |
| Kevin | 63fdeab3460940fb8658c170239ddea0 | d783b4e9a8cd490596b98a59e03ac0fe |
| Martin | b7e8cfe0a1184c9090ca3511935ce126 | b7049935b91546d8bb5802e981370710 |

In beiden Aufgabendurchläufen wurden die acht Zielhandlungen T1–T5, T8, T6 und T7 laut Browserprotokollen abgeschlossen. Der Moderator gab Szenario, Kontokennung, lokalen Verifizierungsmodus und Arbeitsaufträge vor. Beide Agenten überwanden das anfängliche Ladeproblem über „Retry“. Die folgende Skala wurde **retrospektiv durch das Modell** vergeben (1 sehr schwierig bis 7 sehr einfach). Sie dokumentiert die simulierten Antworten. Für eine menschliche Stichprobe bleiben alle Messfelder offen.

| Rolle | T1 | T2 | T3 | T4 | T5 | T8 | T6 | T7 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Kevin | 6 | 5 | 6 | 4 | 6 | 6 | 6 | 6 |
| Martin | 5 | 5 | 5 | 5 | 6 | 5 | 6 | 6 |

## Antworten auf die Forschungsfragen

| Frage | Ergebnis dieses Durchlaufs | Offene Frage für die Nutzerstudie |
| --- | --- | --- |
| F1 · Vorauswahl | Beide kamen über Coding und GPU-Budget zu zwei Releases. Für Qwen wählten sie verschiedene Quantisierungen. | Welche Kriterien setzen Menschen bei einer freien Suche als Erstes, wenn Anzahl und Aufgabe nicht vorgegeben sind? |
| F2 · Abwägen | Bei 32K überschritt Granite mit 12,3 GiB das Budget. Kevin behielt ihn für den 8K-Test. Martin plante einen Vergleich mit demselben Quantisierungsformat. Beide knüpften ihre Einschätzung der Wartezeit an echte Aufgaben. | Verstehen Nutzer beim Variantenwechsel, für welche Kombination aus Kontext und Hardware der Wert gilt? |
| F3 · Übertragen | Beide konnten aus den synthetischen Berichten eine Testidee gewinnen. Für einen belastbaren Vergleich suchten sie konkrete Artefakte, Modellkarten und Bedingungen. Lukas bemerkte die gemischte Herkunft von Score und Qualitätsreferenz. | Welche Herkunft schreiben Nutzer dem Score und dem Bewertungsmittel **vor** dem Öffnen der Erläuterungen zu? |
| F4 · Wiederaufnehmen | Beide fanden die Fragenliste nach Threadnavigation und die vorgemerkten Varianten nach erneutem Login im selben Browser wieder. | Findet eine Person ihre konkrete Variante auch bei einer späteren Sitzung wieder und erkennt sie die lokale Speicherung? |
| F5 · Austauschen | Zwei Fragen und zwei korrigierte Testreviews wurden gespeichert. Als möglichen freiwilligen Anlass nannten die Rollen eine eigene offene Frage oder reproduzierbare Messungen nach einem Test. | Würden tatsächliche Nutzer dafür ein Konto anlegen oder lieber an anderer Stelle fragen? |
| F6 · In den Arbeitsablauf einordnen | Alle drei beschrieben einen möglichen Einsatz vor dem lokalen Lauf. Kevin würde Alltagslatenz prüfen, Martin den manuellen Speichervergleich abkürzen, Lukas seine Agenten-Benchmarks weiter ausführen. | Bei der nächsten echten Modellsuche beobachten, welche Recherche entfällt und welcher Kandidat tatsächlich erprobt wird. |

## Vier-Felder-Matrix für die nächste Iteration

| Feld | Befund und Konsequenz |
| --- | --- |
| Was gut funktionierte | Der Vergleich machte aus einer technischen Zahl eine Entscheidung. Der Wechsel von 8K auf 32K ließ einen Kandidaten über das Budget rutschen. Beide konnten danach ihre vorgemerkten Varianten wiederfinden. Diesen zusammenhängenden Ablauf beim Überarbeiten erhalten. |
| Wo Schwierigkeiten auftraten | Beide meldeten beim Start einen zunächst nicht verfügbaren Katalog. Ein erneuter Versuch gelang. Martin verwechselte zwei GPU-Ausführungen. Kevin und Lukas beschrieben eine Interpretationshürde bei synthetischen Bewertungen. Lukas sah zusätzlich ein Risiko in der scheinbaren Präzision von Rang und Gesamtscore. |
| Ideen | Demo-Herkunft schon bei Durchschnitt und Anzahl sichtbar machen. Varianten mit identischem GPU-Namen über die VRAM-Größe unterscheidbar machen. Beim Gesamtscore den Zugang zur Herkunft des Qualitätswerts am Punkt der Auswahl prüfen. |
| Handlungsempfehlungen | **Zuerst** vor dem menschlichen Pilotversuch die vollständig gestartete Instanz mit einem frischen Browser prüfen. **Im Pilot** vor jeder Erläuterung nach der Herkunft von Durchschnitt, Score und Geschwindigkeit fragen. Die GPU-Auswahl einmal als freie Aufgabe beobachten. Änderungen anhand dieser Beobachtungen priorisieren. |

Für die Präsentation eignet sich die Gegenüberstellung der Qwen- und Granite-Varianten bei 8K und 32K. Sie zeigt eine konkrete Handlung mit überprüfbarem Ergebnis. Die drei simulierten Perspektiven stammen vom selben Modell und aus vorgegebenen Persona-Profilen. Sie liefern Ansatzpunkte für die menschliche Evaluation. Die Folien sollten die Aussagen als Agentenberichte kennzeichnen. Es wurden keine menschlichen Bearbeitungszeiten, Gefühle oder Nutzungsabsichten gemessen.
