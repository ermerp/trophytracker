/**
 * Alle Bilder der GitHub-Startseite neu erzeugen (Stufe f5b):
 *
 *   node scripts/demobilder.mjs
 *
 * Baut das Frontend, legt eine frische D1 in `.wrangler/demo` an, fuellt sie
 * mit dem erfundenen Bestand aus `scripts/demodaten.mjs`, startet
 * `wrangler dev` und Chrome und laesst `scripts/bilder.mjs` nach
 * `docs/bilder/` fotografieren. Beide Prozesse enden mit dem Skript, auch bei
 * einem Fehler oder Strg+C. Die gewohnte lokale D1 in `.wrangler/state`
 * bleibt unberuehrt.
 *
 * Dieses Repository ist oeffentlich, deshalb haelt das Skript zwei Grenzen:
 *
 * - **Keine Geheimnisse.** `--env-file` zeigt auf eine leere Datei; damit
 *   laedt wrangler die `.dev.vars` nicht. Ohne Zugangsdaten fragt der Worker
 *   IGDB und eBay nie an, und ohne gueltigen PSN-Zugang auch Sony nicht.
 *   Das Skript prueft das an `/api/igdb/status`, bevor es ein Bild macht.
 * - **Kein fremder Dienst im Browser** ausser den Covern von IGDB, den
 *   Trophaeensymbolen von PSN und der Schrift: Chrome loest andere Namen gar
 *   nicht erst auf.
 *
 * Headless gibt es keine Kamera. Im Scannerbild liegt deshalb ein echtes
 * Kamerabild aus der App ueber dem Rahmen (`scripts/demo/scanner-kamera.webp`,
 * nur das Innere des Rahmens, samt Zielecken und Pillen); alles darum herum
 * zeichnet die App selbst.
 *
 * Jedes Bild bekommt zuletzt einen schlichten Rahmen, aussen durchsichtig:
 * Die App ist fast so dunkel wie GitHub im Dark Mode, ohne ihn verschwimmen
 * Browser- und Handybild nebeneinander (`rahmen`).
 *
 * Der Fliesstext der App ist `system-ui` - auf einem Android-Geraet Roboto,
 * auf einem Linux-Rechner irgendetwas. Damit die Bilder ueberall gleich
 * aussehen, holt das Skript Roboto in seinen temporaeren Ordner und gibt
 * Chrome eine eigene fontconfig; installiert wird nichts. Ob Chrome sie
 * wirklich benutzt, wird auf jeder Seite nachgesehen (`schriftPruefen`).
 *
 * Chrome kommt aus dem Playwright-Cache, oder aus `CHROME=/pfad/chrome`.
 * Nur unter Linux (fontconfig, Prozessgruppen).
 */
import { createHash } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const WURZEL = resolve(import.meta.dirname, "..");
const DEMO = join(WURZEL, ".wrangler/demo");
const ZIEL = join(WURZEL, "docs/bilder");
const WRANGLER = join(WURZEL, "node_modules/.bin/wrangler");
const DB = "trophytracker";
const PORT = 8787;
const CDP_PORT = 9222;
const BASIS = `http://localhost:${PORT}`;

/** Feste Fassung aus dem Google-Fonts-Bestand: variabel, alle Staerken in einer Datei. */
const ROBOTO_URL = "https://raw.githubusercontent.com/google/fonts/1c627bfa375fc51cf86fabeca4f6e08a95f0aa5c/ofl/roboto/Roboto%5Bwdth%2Cwght%5D.ttf";
const ROBOTO_SHA256 = "d7598e12c5dbef095ff8272cfc55da0250bd07fbdecbac8a530b9b277872a134";

// --- Die Bilder -------------------------------------------------------------

/** Der Titel des Vorzeigespiels und des Preisbeispiels; die Ids kommen aus der Demo-D1. */
const SPIEL = "The Witcher 3: Wild Hunt";
const PREISSPIEL = "Metaphor: ReFantazio";

/** Was das Kamerabild zeigt: die Huelle des Vorzeigespiels. */
const SCAN_EAN = "3391891979030";
const KAMERABILD = join(WURZEL, "scripts/demo/scanner-kamera.webp");
/** „Letzte Scans" merkt sich die App nur im Browser (`scanverlauf`), also kommt auch das von hier. */
const LETZTE_SCANS = [
	["Armored Core VI: Fires of Rubicon", "erfasst"],
	["Black Myth: Wukong", "erfasst"],
];

const klick = (auswahl, text = "") =>
	`(() => { const e = [...document.querySelectorAll(${JSON.stringify(auswahl)})].find((x) => x.textContent.includes(${JSON.stringify(text)})); if (!e) return false; e.click(); return true })()`;

/** Legt das Kamerabild in den Rahmen - erst, wenn die Karte zum Code da ist. */
const kameraEinsetzen = () =>
	`(() => {
		const rahmen = document.querySelector('.scan-kamera');
		if (!rahmen || !/Disc erfassen/.test(document.body.innerText)) return false;
		const bild = new Image();
		bild.src = 'data:image/webp;base64,${readFileSync(KAMERABILD).toString("base64")}';
		bild.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:9';
		rahmen.append(bild);
		return true;
	})()`;

/** Breite, Hoehe, Skalierung; ohne Rahmen sind die Handybilder alle 780 x 1688 Pixel gross. */
const DESKTOP = [1280, 900, 2];
const HANDY = [390, 844, 2];
/** Das Kamerabild stammt von einem 360 breiten Geraet - nur dort hat der Rahmen dasselbe Seitenverhaeltnis. */
const HANDY_SCANNER = [360, 779, 780 / 360];

/**
 * Die Rahmen in Bildpixeln: `rand` ringsum, `kopf` oben (Leiste des
 * Browserfensters samt Rand), `rund` die aeussere Ecke. Auf der Startseite
 * sind die Bilder auf ein Viertel verkleinert, am Handy auf ein Zehntel -
 * deshalb die Breite. Die Masse gehen auf: Bei `width="72%"` (Desktop) und
 * `width="25%"` (Handy) sind beide nebeneinander gleich hoch.
 */
const RAHMEN_DESKTOP = { rand: 12, kopf: 79, rund: 30 };
const RAHMEN_HANDY = { rand: 20, kopf: 20, rund: 92 };
/** Hebt sich von Weiss und von #0d1117 ab, auch als Linie von einem Pixel. */
const RAHMENFARBE = "#8b93a0";
const LEISTENFARBE = "#4a515d";

const bilder = (id) => ({
	desktop: [
		["dashboard-desktop", "/start", null],
		["sammlung-desktop", "/sammlung", null],
		["spieldetail-desktop", `/spiel/${id(SPIEL)}`, [klick(".trophliste .knopfname"), klick(".trophliste .chip", "Erspielt")]],
	],
	handy: [
		["dashboard-handy", "/start", null],
		["sammlung-handy", "/sammlung", null],
		["spieldetail-handy", `/spiel/${id(SPIEL)}`, null],
		["preisverlauf-handy", `/spiel/${id(PREISSPIEL)}`, null],
		["wunschliste-handy", "/wunschliste", null],
	],
	scanner: [["scanner-handy", `/scannen?ean=${SCAN_EAN}`, [kameraEinsetzen()]]],
});

/**
 * Wann ein Bild fertig ist. `fonts.check` allein genuegt nicht: Es sagt auch
 * dann ja, wenn es die Schrift gar nicht gibt - sie muss geladen dastehen.
 */
const BEREIT = `(() => {
	const schrift = document.fonts.check('600 1.2rem Saira') && [...document.fonts].some((f) => f.family.includes('Saira') && f.status === 'loaded');
	const sichtbar = [...document.images].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < innerHeight });
	const laedt = /wird geladen/i.test(document.body.innerText);
	return schrift && !laedt && document.body.innerText.length > 40 && sichtbar.every((b) => b.complete && b.naturalWidth > 0);
})()`;

// --- Prozesse ---------------------------------------------------------------

const arbeit = mkdtempSync(join(tmpdir(), "demobilder-"));
const kinder = [];
/** Ohne die Umgebung des Aufrufers, soweit sie Zugangsdaten tragen koennte. */
const umgebung = {
	...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(IGDB|EBAY|NPSSO|CF_|CLOUDFLARE)/.test(k))),
	WRANGLER_SEND_METRICS: "false",
	NODE_NO_WARNINGS: "1",
};

const warte = (ms) => new Promise((f) => setTimeout(f, ms));

/** Eigene Prozessgruppe: wrangler und Chrome haben Kinder, die mit enden muessen. */
function starten(name, befehl, argumente, mehrUmgebung = {}) {
	const logdatei = join(arbeit, `${name}.log`);
	const log = openSync(logdatei, "w");
	const kind = spawn(befehl, argumente, { cwd: WURZEL, env: { ...umgebung, ...mehrUmgebung }, detached: true, stdio: ["ignore", log, log] });
	const eintrag = { name, kind, logdatei, aus: false };
	kind.on("exit", () => (eintrag.aus = true));
	kind.on("error", () => (eintrag.aus = true));
	kinder.push(eintrag);
	return eintrag;
}

/** Signal 0 fragt nur, ob es die Gruppe noch gibt. */
function signal(pid, art) {
	try {
		process.kill(-pid, art);
		return true;
	} catch {
		return false;
	}
}

async function beenden() {
	for (const { kind } of kinder) if (kind.pid) signal(kind.pid, "SIGTERM");
	for (const { name, kind } of kinder) {
		if (!kind.pid) continue;
		for (let i = 0; i < 50 && signal(kind.pid, 0); i++) await warte(100);
		if (signal(kind.pid, 0)) {
			signal(kind.pid, "SIGKILL");
			console.log(`${name} musste hart beendet werden.`);
		}
	}
	kinder.length = 0;
	rmSync(arbeit, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

async function erreichbar(url) {
	try {
		return (await fetch(url, { signal: AbortSignal.timeout(2000) })).ok;
	} catch {
		return false;
	}
}

async function bisErreichbar(eintrag, url) {
	for (let i = 0; i < 120; i++) {
		if (eintrag.aus) break;
		if (await erreichbar(url)) return;
		await warte(500);
	}
	throw new Error(`${eintrag.name} antwortet nicht:\n${readFileSync(eintrag.logdatei, "utf8").slice(-2000)}`);
}

/** Belegt heisst: Dort laeuft etwas, das nicht von hier ist - es wird nicht angefasst. */
async function portFrei(port) {
	try {
		await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(2000) });
	} catch (f) {
		if (f.cause?.code === "ECONNREFUSED") return;
	}
	throw new Error(`Port ${port} ist belegt. Läuft noch ein wrangler dev oder Chrome? Bitte zuerst beenden.`);
}

function chromePfad() {
	if (process.env.CHROME) return process.env.CHROME;
	const cache = join(homedir(), ".cache/ms-playwright");
	let ordner = [];
	try {
		ordner = readdirSync(cache).filter((n) => /^chromium-\d+$/.test(n));
	} catch {
		// Kein Cache - die Meldung unten sagt, was zu tun ist.
	}
	const neuester = ordner.sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))[0];
	if (!neuester) throw new Error("Kein Chrome gefunden. CHROME=/pfad/zu/chrome setzen oder `npx playwright install chromium`.");
	return join(cache, neuester, "chrome-linux64/chrome");
}

const laufen = (befehl, argumente, mehr = {}) =>
	execFileSync(befehl, argumente, { cwd: WURZEL, env: umgebung, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"], ...mehr });

/** Nach `arbeit`, verlustfrei - komprimiert wird erst mit dem Rahmen. Asynchron, damit Strg+C waehrend der Aufnahme ankommt. */
const aufnehmen = ([breite, hoehe, skalierung], seiten) =>
	new Promise((fertig, scheitern) => {
		const kind = spawn(process.execPath, [join(WURZEL, "scripts/bilder.mjs")], {
			cwd: WURZEL,
			stdio: "inherit",
			env: {
				...umgebung, CDP_PORT: String(CDP_PORT), BASIS, AUS: arbeit, SEITEN: JSON.stringify(seiten), BREITEN: JSON.stringify([[breite, hoehe]]),
				SKALIERUNG: String(skalierung), FORMAT: "png", OHNE_BREITE: "1", BEREIT, STRENG: "1",
			},
		});
		kind.on("error", scheitern);
		kind.on("exit", (code) => (code === 0 ? fertig() : scheitern(new Error(`bilder.mjs endete mit ${code}.`))));
	});

// --- Schrift ----------------------------------------------------------------

/** Laedt Roboto und schreibt die fontconfig dazu; gibt deren Pfad zurueck. */
async function robotoHolen() {
	let datei;
	try {
		const antwort = await fetch(ROBOTO_URL, { signal: AbortSignal.timeout(30_000) });
		if (!antwort.ok) throw new Error(`HTTP ${antwort.status}`);
		datei = Buffer.from(await antwort.arrayBuffer());
	} catch (f) {
		throw new Error(`Roboto ließ sich nicht laden (${f.cause?.code ?? f.message}) – ohne sie stünde der Fließtext in einer Ersatzschrift.`);
	}
	if (createHash("sha256").update(datei).digest("hex") !== ROBOTO_SHA256) throw new Error("Roboto kam an, aber nicht in der erwarteten Fassung (Prüfsumme).");
	const ordner = join(arbeit, "schrift");
	mkdirSync(ordner);
	writeFileSync(join(ordner, "Roboto.ttf"), datei);
	const ersetzen = ["system-ui", "sans-serif"]
		.map((n) => `<match target="pattern"><test name="family"><string>${n}</string></test><edit name="family" mode="prepend" binding="strong"><string>Roboto</string></edit></match>`)
		.join("\n");
	const konfig = join(ordner, "fonts.conf");
	// Die Schriften des Rechners bleiben als Rueckfall fuer Zeichen, die Roboto nicht hat (Pfeile).
	writeFileSync(
		konfig,
		`<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd">\n<fontconfig>\n<dir>${ordner}</dir><dir>/usr/share/fonts</dir>\n<cachedir>${ordner}/cache</cachedir>\n${ersetzen}\n</fontconfig>\n`,
	);
	return konfig;
}

async function chromeVerbinden() {
	const seite = (await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json()).find((t) => t.type === "page");
	const ws = new WebSocket(seite.webSocketDebuggerUrl);
	await new Promise((ja, nein) => ((ws.onopen = ja), (ws.onerror = () => nein(new Error("Chrome nimmt keine Verbindung an.")))));
	const offen = new Map();
	let nr = 0;
	ws.onmessage = (e) => {
		const n = JSON.parse(e.data);
		offen.get(n.id)?.(n);
		offen.delete(n.id);
	};
	const rufen = (method, params = {}) =>
		new Promise((ja, nein) => {
			offen.set(++nr, (n) => (n.error ? nein(new Error(`${method}: ${n.error.message}`)) : ja(n.result)));
			ws.send(JSON.stringify({ id: nr, method, params }));
		});
	return { rufen, ws };
}

/**
 * Fragt Chrome je Textelement, mit welcher Schrift es gezeichnet hat. Erlaubt
 * sind Saira und Roboto; eine andere nur fuer Zeichen ausserhalb der
 * lateinischen Schrift. Kein Blick auf `document.fonts` - der kennt nur
 * Webschriften.
 */
async function schriftPruefen(pfade) {
	const { rufen, ws } = await chromeVerbinden();
	const summe = {};
	try {
		for (const m of ["Page.enable", "DOM.enable", "CSS.enable"]) await rufen(m);
		for (const pfad of pfade) {
			await rufen("Page.navigate", { url: `${BASIS}${pfad}` });
			const ende = Date.now() + 20_000;
			while ((await rufen("Runtime.evaluate", { expression: BEREIT, returnByValue: true })).result.value !== true) {
				if (Date.now() > ende) throw new Error(`${pfad}: nach 20 s nicht bereit.`);
				await warte(150);
			}
			const { root } = await rufen("DOM.getDocument", { depth: -1 });
			const elemente = [];
			const ganzerText = (k) => (k.nodeType === 3 ? k.nodeValue : (k.children ?? []).map(ganzerText).join(""));
			// Chrome zaehlt Kindelemente mit: Verglichen wird mit dem ganzen Text, summiert nur das aeusserste Element.
			const sammeln = (k, gezaehlt) => {
				if (["SCRIPT", "STYLE", "HEAD", "NOSCRIPT"].includes(k.nodeName)) return;
				const eigener = (k.children ?? []).some((x) => x.nodeType === 3 && x.nodeValue.trim());
				if (eigener) elemente.push([k.nodeId, ganzerText(k), !gezaehlt]);
				(k.children ?? []).forEach((x) => sammeln(x, gezaehlt || eigener));
			};
			sammeln(root, false);
			let roboto = 0;
			for (const [nodeId, text, zaehlen] of elemente) {
				const { fonts } = await rufen("CSS.getPlatformFontsForNode", { nodeId });
				for (const f of fonts) {
					if (zaehlen) summe[f.familyName] = (summe[f.familyName] ?? 0) + f.glyphCount;
					if (f.familyName === "Roboto") roboto += f.glyphCount;
					else if (!(f.isCustomFont && f.familyName.startsWith("Saira")) && f.glyphCount > [...text].filter((z) => z > "\u024f").length) {
						throw new Error(`${pfad}: "${text.trim().slice(0, 40)}" steht in ${f.familyName} statt in Roboto oder Saira.`);
					}
				}
			}
			if (roboto === 0) throw new Error(`${pfad}: Kein einziges Zeichen steht in Roboto.`);
		}
	} finally {
		ws.close();
	}
	console.log(`Schrift geprüft, Zeichen je Schrift: ${Object.entries(summe).map(([n, z]) => `${n} ${z}`).join(", ")}.`);
}

// --- Rahmen -----------------------------------------------------------------

/** Zeichnet den Rahmen um die Rohbilder aus `arbeit` und legt das Ergebnis nach `docs/bilder`. */
async function rahmen(namen, { rand, kopf, rund }) {
	const { rufen, ws } = await chromeVerbinden();
	const auswerten = async (expression) => (await rufen("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result.value;
	try {
		await rufen("Page.enable");
		await rufen("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
		for (const name of namen) {
			const roh = readFileSync(join(arbeit, `${name}.png`));
			// Breite und Hoehe stehen im PNG-Kopf (IHDR).
			const [breite, hoehe] = [roh.readUInt32BE(16), roh.readUInt32BE(20)];
			const [aussen, hoch] = [breite + 2 * rand, hoehe + kopf + rand];
			const punkte = kopf > rand ? "<i></i><i></i><i></i>" : "";
			const seite = join(arbeit, "rahmen.html");
			writeFileSync(
				seite,
				`<!doctype html><style>
				html, body { margin: 0; background: transparent; }
				div { box-sizing: border-box; position: relative; width: ${aussen}px; height: ${hoch}px; border: ${rand}px solid ${RAHMENFARBE}; border-radius: ${rund}px; background: ${LEISTENFARBE}; overflow: hidden; }
				img { position: absolute; left: 0; bottom: 0; width: ${breite}px; height: ${hoehe}px; }
				i { position: absolute; top: ${(kopf - rand - 24) / 2}px; width: 24px; height: 24px; border-radius: 50%; background: ${RAHMENFARBE}; }
				i:nth-of-type(1) { left: 28px; } i:nth-of-type(2) { left: 68px; } i:nth-of-type(3) { left: 108px; }
				</style><div>${punkte}<img src="${name}.png"></div>`,
			);
			await rufen("Emulation.setDeviceMetricsOverride", { width: aussen, height: hoch, deviceScaleFactor: 1, mobile: false });
			await rufen("Page.navigate", { url: pathToFileURL(seite).href });
			const bereit = `(async () => { const b = document.images[0]; if (!b?.src.endsWith('/${name}.png')) return false; await b.decode(); return b.naturalWidth === ${breite} })()`;
			for (const ende = Date.now() + 10_000; (await auswerten(bereit)) !== true; await warte(100)) {
				if (Date.now() > ende) throw new Error(`${name}: Der Rahmen wurde nicht fertig.`);
			}
			const { data } = await rufen("Page.captureScreenshot", { format: "webp", quality: 80 });
			writeFileSync(join(ZIEL, `${name}.webp`), Buffer.from(data, "base64"));
		}
	} finally {
		ws.close();
	}
}

// --- Ablauf -----------------------------------------------------------------

const abbruch = (text) => {
	throw new Error(text);
};

/**
 * Vor dem Scannerbild: Die Disc des Vorzeigespiels verschwindet aus der
 * Demo-D1, sonst meldete der Scanner „Steht schon im Regal" - im Spieldetail
 * soll sie dagegen stehen. Der Code bleibt bekannt (`ean_mapping`).
 */
async function scannerVorbereiten(lokal, spiel) {
	const release = `(SELECT release_id FROM ean_mapping WHERE ean = '${SCAN_EAN}')`;
	laufen(WRANGLER, [
		"d1", "execute", DB, ...lokal, "--command",
		`DELETE FROM game_event WHERE kind = 'exemplar_angelegt' AND release_id = ${release}; DELETE FROM physical_copy WHERE release_id = ${release};`,
	]);
	const scans = LETZTE_SCANS.map(([titel, ergebnis], i) => {
		const { id, cover_url: bild, platform: plattform } = spiel(titel);
		return { id: `demo-${i}`, ean: "", zeit: new Date(Date.now() - (i + 1) * 60_000).toISOString(), ergebnis, spielId: id, titel, plattform, bild };
	});
	const { rufen, ws } = await chromeVerbinden();
	await rufen("Runtime.evaluate", { expression: `localStorage.setItem('scanverlauf', ${JSON.stringify(JSON.stringify(scans))})` });
	ws.close();
}

async function lauf() {
	await portFrei(PORT);
	await portFrei(CDP_PORT);
	const chrome = chromePfad();
	const fontconfig = await robotoHolen();

	console.log("Frontend bauen …");
	laufen("npm", ["run", "build"]);

	console.log("Demo-D1 anlegen …");
	rmSync(DEMO, { recursive: true, force: true });
	const lokal = ["--local", "--persist-to", DEMO];
	laufen(WRANGLER, ["d1", "migrations", "apply", DB, ...lokal]);
	const sql = join(arbeit, "demodaten.sql");
	writeFileSync(sql, laufen(process.execPath, [join(WURZEL, "scripts/demodaten.mjs")]));
	laufen(WRANGLER, ["d1", "execute", DB, ...lokal, `--file=${sql}`]);
	const spiele = JSON.parse(laufen(WRANGLER, ["d1", "execute", DB, ...lokal, "--json", "--command", "SELECT g.id, g.title, g.cover_url, r.platform FROM game g JOIN release r ON r.game_id = g.id"]))[0].results;
	const spiel = (titel) => spiele.find((x) => x.title === titel) ?? abbruch(`"${titel}" fehlt im Demo-Bestand.`);

	console.log("wrangler dev und Chrome starten …");
	const leer = join(arbeit, "leer.env");
	writeFileSync(leer, "");
	const worker = starten("wrangler", WRANGLER, ["dev", "--port", String(PORT), "--persist-to", DEMO, "--env-file", leer, "--show-interactive-dev-session=false"]);
	await bisErreichbar(worker, `${BASIS}/api/health`);
	const igdb = await (await fetch(`${BASIS}/api/igdb/status`)).json();
	if (igdb.zugangsdaten !== false) throw new Error("Der Worker hat Zugangsdaten geladen – so wird kein Bild gemacht.");

	const browser = starten("chrome", chrome, [
		"--headless=new", `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=${join(arbeit, "profil")}`,
		"--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--disable-background-networking", "--lang=de",
		"--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE images.igdb.com, EXCLUDE image.api.playstation.com, EXCLUDE psnobj.prod.dl.playstation.net, EXCLUDE fonts.googleapis.com, EXCLUDE fonts.gstatic.com",
		"about:blank",
	], { FONTCONFIG_FILE: fontconfig });
	await bisErreichbar(browser, `http://127.0.0.1:${CDP_PORT}/json/version`);

	mkdirSync(ZIEL, { recursive: true });
	const { desktop, handy, scanner } = bilder((titel) => spiel(titel).id);
	const alle = [...desktop, ...handy, ...scanner];
	await schriftPruefen([...new Set(alle.map(([, pfad]) => pfad))]);
	await aufnehmen(DESKTOP, desktop);
	await aufnehmen(HANDY, handy);
	await scannerVorbereiten(lokal, spiel);
	await aufnehmen(HANDY_SCANNER, scanner);
	await rahmen(desktop.map(([name]) => name), RAHMEN_DESKTOP);
	await rahmen([...handy, ...scanner].map(([name]) => name), RAHMEN_HANDY);

	// Ein Bild, das hier nicht mehr steht, soll auch nicht liegen bleiben.
	for (const datei of readdirSync(ZIEL)) {
		if (datei.endsWith(".webp") && !alle.some(([name]) => `${name}.webp` === datei)) rmSync(join(ZIEL, datei));
	}
	const groessen = alle.map(([name]) => statSync(join(ZIEL, `${name}.webp`)).size);
	console.log(`${groessen.length} Bilder, zusammen ${Math.round(groessen.reduce((a, b) => a + b, 0) / 1024)} KB.`);
}

for (const art of ["SIGINT", "SIGTERM", "SIGHUP"]) {
	process.on(art, () => void beenden().then(() => process.exit(130)));
}
try {
	await lauf();
} catch (fehler) {
	// Bei execFileSync steht die Ursache in stderr, nicht in der Meldung.
	console.error(fehler.stderr ? `${fehler.message}\n${fehler.stderr}` : fehler.message);
	process.exitCode = 1;
} finally {
	await beenden();
}
