/**
 * Bildschirmfotos der Oberflaeche, auch von Aufgeklapptem (CLAUDE.md).
 *
 * `chrome --headless=new --screenshot=…` kann nur laden und knipsen. Was
 * erst nach einem Klick da ist - ein Menue, eine Tafel, ein aufgeklappter
 * Block -, erreicht es nicht. Dieses Skript faehrt denselben Browser ueber
 * das DevTools-Protokoll und macht dazwischen, was noetig ist.
 *
 * JEDER HANDGRIFF IST EIN EIGENER AUFRUF mit Pause dazwischen, und das ist
 * keine Vorsicht: Eine Tafel, die beim Scrollen schliesst, geht sofort
 * wieder zu, wenn `scrollIntoView` und `click` in einem Ausdruck stehen; und
 * was gerade erst aufgeklappt wurde, ist im selben Tick noch nicht
 * gerendert.
 *
 * Immer drei Breiten - 360 ist das Geraet des Nutzers, 390 der haeufige
 * Fall, ab 48 rem ist das Layout ein anderes. `env(safe-area-inset-*)` ist
 * dabei null, auf dem Handy nicht (CLAUDE.md).
 *
 * Gegen `wrangler dev` mit einer lokalen D1 voll ERFUNDENER Zeilen
 * (`scripts/testdaten.mjs`) - nie gegen die Produktion: Die Bilder zeigen
 * sonst die Sammlung des Nutzers, und dieses Repository ist oeffentlich.
 *
 * Aufruf:
 *
 *   node scripts/testdaten.mjs > /tmp/testdaten.sql
 *   npx wrangler d1 execute trophytracker --local --file=/tmp/testdaten.sql
 *   npm run build && npx wrangler dev &
 *   ~/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome \
 *     --headless=new --remote-debugging-port=9222 --no-sandbox \
 *     --disable-gpu --hide-scrollbars about:blank &
 *   AUS=/tmp/bilder SEITEN='[["luecken","/luecken",null]]' node scripts/bilder.mjs
 *
 * SEITEN ist JSON: [name, pfad, schritte]. `schritte` ist null oder eine
 * Liste von JS-Ausdruecken, die der Reihe nach im Browser laufen; gibt einer
 * `false` zurueck, steht es als Warnung im Protokoll, statt still ein
 * falsches Bild zu erzeugen.
 *
 * Weitere Umgebungswerte, alle freiwillig - ohne sie entstehen wie immer
 * PNG in einfacher Aufloesung (`scripts/demobilder.mjs` setzt sie alle):
 *
 *   SKALIERUNG=2         Geraetepixel je CSS-Pixel
 *   FORMAT=webp GUETE=80 statt PNG; GUETE gilt fuer webp und jpeg
 *   OHNE_BREITE=1        Dateiname ohne "-390"
 *   BEREIT='<JS>'        Ausdruck, der vor den Schritten und vor dem Bild wahr sein muss
 *   STRENG=1             Schritt ohne Treffer oder nie bereit: Abbruch statt Warnung
 */
import { writeFileSync } from "node:fs";

const PORT = Number(process.env.CDP_PORT ?? 9222);
const BASIS = process.env.BASIS ?? "http://localhost:8787";
const AUS = process.env.AUS ?? ".";

/**
 * 360 ist das Geraet des Nutzers; was bei 390 gerade eben passt, schneidet dort ab.
 * `BREITEN='[[1624,900]]'` ersetzt die Liste – etwa fuer die Fensterbreite des
 * Nutzers am Desktop (Erinnerung „Geraet des Nutzers").
 */
const BREITEN = process.env.BREITEN
	? JSON.parse(process.env.BREITEN)
	: [
			[360, 800],
			[390, 844],
			[1280, 900],
		];

const SKALIERUNG = Number(process.env.SKALIERUNG ?? 1);
const FORMAT = process.env.FORMAT ?? "png";
const GUETE = process.env.GUETE ? { quality: Number(process.env.GUETE) } : {};
const BEREIT = process.env.BEREIT ?? null;
const BEREIT_HOECHSTENS_MS = 20_000;

/** Wie lange nach dem Laden und nach jedem Handgriff gewartet wird. */
const LADEN_MS = 1800;
const SCHRITT_MS = 650;

const warte = (ms) => new Promise((f) => setTimeout(f, ms));

async function verbinden() {
	const liste = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
	const seite = liste.find((t) => t.type === "page");
	if (!seite) throw new Error(`Keine Seite auf Port ${PORT}. Laeuft Chrome mit --remote-debugging-port?`);
	return new Promise((fertig) => {
		const ws = new WebSocket(seite.webSocketDebuggerUrl);
		ws.onopen = () => fertig(ws);
	});
}

const seiten = JSON.parse(process.env.SEITEN ?? "[]");
if (seiten.length === 0) throw new Error("SEITEN ist leer - erwartet JSON [[name, pfad, schritte], …].");

const ws = await verbinden();
let nr = 0;
const offen = new Map();
ws.onmessage = (e) => {
	const n = JSON.parse(e.data);
	if (n.id && offen.has(n.id)) {
		offen.get(n.id)(n.result);
		offen.delete(n.id);
	}
};
const rufen = (methode, params = {}) => {
	const id = ++nr;
	return new Promise((fertig) => {
		offen.set(id, fertig);
		ws.send(JSON.stringify({ id, method: methode, params }));
	});
};

function bemaengeln(text) {
	if (process.env.STRENG) throw new Error(text);
	console.error(`  ! ${text}`);
}

/** Wartet, bis BEREIT wahr ist - Schrift und Cover kommen aus dem Netz, eine feste Pause raet nur. */
async function bereit(wo) {
	if (!BEREIT) return;
	for (const ende = Date.now() + BEREIT_HOECHSTENS_MS; Date.now() < ende; await warte(150)) {
		const r = await rufen("Runtime.evaluate", { expression: BEREIT, returnByValue: true });
		if (r.result?.value === true) return;
	}
	bemaengeln(`${wo}: nach ${BEREIT_HOECHSTENS_MS / 1000} s nicht bereit`);
}

await rufen("Page.enable");
await rufen("Runtime.enable");

for (const [name, pfad, schritte] of seiten) {
	for (const [breite, hoehe] of BREITEN) {
		await rufen("Emulation.setDeviceMetricsOverride", {
			width: breite,
			height: hoehe,
			deviceScaleFactor: SKALIERUNG,
			mobile: breite < 800,
		});
		await rufen("Page.navigate", { url: `${BASIS}${pfad}` });
		await warte(LADEN_MS);
		await bereit(`${name}/${breite}`);

		for (const schritt of schritte ?? []) {
			const r = await rufen("Runtime.evaluate", { expression: schritt, returnByValue: true });
			if (r.exceptionDetails || r.result?.value === false) {
				bemaengeln(`${name}/${breite}: Schritt ohne Treffer - ${schritt.slice(0, 60)}…`);
			}
			await warte(SCHRITT_MS);
		}

		await bereit(`${name}/${breite}`);
		const bild = await rufen("Page.captureScreenshot", { format: FORMAT, ...GUETE, captureBeyondViewport: false });
		const datei = `${AUS}/${name}${process.env.OHNE_BREITE ? "" : `-${breite}`}.${FORMAT}`;
		writeFileSync(datei, Buffer.from(bild.data, "base64"));
		console.log(datei);
	}
}

ws.close();
