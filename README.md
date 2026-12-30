# ClientBridge – B2B client portal

KI-gestütztes Eigenprojekt von **Ulugbek Kobulov**: ein B2B-Kundenportal zur Zusammenarbeit zwischen Agenturen und ihren Auftraggebern. Alle Namen, Projekte und Inhalte sind fiktive Beispieldaten. Kein Kundenauftrag und kein produktiv eingesetztes System.

[Öffentliche Live-Demo](https://kobulovulugbek.github.io/clientbridge-portal/) · [Verifizierter CI-Lauf](https://github.com/KobulovUlugbek/clientbridge-portal/actions/runs/52836250759)

![Dashboard der echten Browserdemo mit fiktiven Daten](docs/dashboard.webp)

[Mobile Ansicht (390 px)](docs/mobile.webp)

## Funktionen

- Projektübersicht mit abgeleiteten Kennzahlen und Meilensteinfortschritt
- Projektfilter und responsive Navigation
- Kundenanfragen erstellen, suchen, filtern, bearbeiten und kommentieren
- Freigabeprozess: Freigabe oder Änderungswunsch, erneute Einreichung mit Revisionsnummer
- Zwei Rollen (Agentur und Kunde) mit validierten Statusübergängen
- Änderungsverlauf pro Arbeitsbereich und optimistische Versionskontrolle
- Öffentliche statische Demo: fiktive Daten, Speicherung ausschließlich im lokalen Browser; Rollenwechsel demonstriert Berechtigungsregeln, ist keine echte Anmeldung
- Optionaler lokaler API-Modus mit PostgreSQL, Session-Cookie, Passwort-Hashing, mandantengebundenen Beziehungen und transaktionalen Änderungen

## Architektur

| Bereich | Umsetzung |
|---|---|
| Frontend | Next.js App Router, React, TypeScript, CSS |
| Domänenlogik | Typsichere Befehle und Laufzeitvalidierung, Rollenregeln und Zustandsübergänge |
| API | Node.js HTTP-Server, JSON-REST, Eingabe- und Ursprungsprüfung |
| Daten | PostgreSQL, getrennte Tabellen für Arbeitsbereiche, Mitglieder, Sitzungen, Projekte, Meilensteine, Anfragen, Liefergegenstände und Aktivität; tenantbezogene Fremdschlüssel |
| Konsistenz | Transaktion mit Sperre des Workspace-Datensatzes und Versionskonflikte |
| Tests | Node-Test-Runner, PostgreSQL-Integrationstest und Playwright-Smoketests |
| Veröffentlichung | GitHub Actions, statischer Export erst nach erfolgreicher Prüfung |

## Lokal starten

Node.js 24 und npm sind erforderlich.

```bash
npm ci
npm test
npm run dev
```

http://127.0.0.1:3000 öffnet die Browserdemo. Das lokale Demo-Frontend benötigt keine Anmeldung und keine Datenbank.

## PostgreSQL-API lokal testen

Docker Compose oder eine lokal verfügbare PostgreSQL-17-Instanz ist erforderlich. Kopiere `.env.example` nach `.env`, setze individuelle **lokale** Demo-Passwörter und aktualisiere die Datenbank-URL (Passwort URL-kodieren). Verwende niemals Zugangsdaten echter Kunden. Die Datei wird nicht eingecheckt.

```bash
docker compose up -d
npm run db:setup
npm run api
```

In einem zweiten Terminal:

```bash
NEXT_PUBLIC_API_ORIGIN=http://127.0.0.1:8787 npm run dev
```

Unter http://127.0.0.1:3000 können die Rollen `manager@atlas.example`, `client@atlas.example`, `manager@north.example` und `client@north.example` mit dem lokal gesetzten `DEMO_PASSWORD` verwendet werden. Die beiden Arbeitsbereiche dienen der Demonstration von Mandantentrennung. Das Setup überschreibt keine bestehenden Datensätze.

```bash
npm run test:db
npm run typecheck
npm run build
```

Der DB-Integrationstest schreibt eine fiktive Anfrage in die lokale Demo-Datenbank. Er muss ausschließlich gegen eine Testdatenbank laufen.

## API

| Methode | Route | Zweck |
|---|---|---|
| POST | /api/login | lokale Anmeldung, Session-Cookie |
| GET | /api/workspace | mandantengebundener Arbeitsbereich |
| POST | /api/commands | typisierte Aktion mit erwarteter Workspace-Version |
| POST | /api/logout | Session widerrufen |

Bei einer veralteten Version liefert die API HTTP 409; lesende und schreibende Zugriffe sind auf den aus der Sitzung ermittelten Mandanten beschränkt.

## Grenzen dieser Referenz

Die Browserdemo ist eine Simulation, nicht die produktive API. Die optionale API bindet ausschließlich an Loopback, beschränkt CORS auf den lokalen UI-Ursprung und hat keine öffentliche Produktionskonfiguration. Vor einem echten Kundeneinsatz sind u. a. TLS, ein vollständiger Authentifizierungs- und Einladungsprozess, projektbezogene Rechte, datenschutzgerechte Datenhaltung, Backups, Betriebsüberwachung, Security-Review und Lasttests erforderlich. Die Referenz verwendet einen transaktionalen Workspace-Aggregatansatz; für große Mandanten wäre eine feinere Schreibstrategie sinnvoll.

**Prüfstatus:** GitHub Actions Run [52836250759](https://github.com/KobulovUlugbek/clientbridge-portal/actions/runs/52836250759) erfolgreich: TypeScript, 11 Domänen-/Authentifizierungstests, PostgreSQL-Integration (Anmeldung, Mandantentrennung, Schreibkonflikte, persistierte Daten), Next.js-Produktionsbuild und Playwright bei 390, 768, 1024 und 1440 Pixeln (Navigation, Anfrage, Kommentar, Freigabe und Browserpersistenz). GitHub Pages wurde erfolgreich veröffentlicht; die öffentliche Demo und Navigation wurden zusätzlich im Browser geöffnet und geprüft. Die Lockdatei stammt aus diesem verifizierten CI-Lauf.
