/**
 * Bilder und Überstände aus der PRODUKTION, nur lesend.
 *
 *   node .claude/skills/produktion-pruefen/prodbilder.mjs <ordner ausserhalb des Repos> '<SEITEN>'
 *
 * SEITEN ist JSON wie bei scripts/bilder.mjs: [[name, pfad, [JS-Schritte] | null], …]. Gibt ein
 * Schritt false zurück, steht es als Warnung da. Aus dem Projektwurzelverzeichnis starten (.dev.vars).
 *
 * Die Access-Header gehen nur an die eigene Domain (sonst lädt Saira nicht), jede Anfrage dorthin, die
 * nicht GET ist, wird im Browser gesperrt und gemeldet. Startet und beendet seinen Chrome selbst.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const BASIS = "https://trophytracker.philipp-ermer-bvb.workers.dev";
const [ordner, seitenText] = process.argv.slice(2);
if (!ordner || !seitenText) throw new Error("Aufruf: prodbilder.mjs <ordner> '<SEITEN als JSON>'");
const aus = resolve(ordner);
if (`${aus}/`.startsWith(`${process.cwd()}/`)) throw new Error("Die Bilder zeigen Nutzerdaten: Ordner ausserhalb des Repositorys nehmen.");
const seiten = JSON.parse(seitenText);
mkdirSync(aus, { recursive: true });

const env = Object.fromEntries(
	readFileSync(".dev.vars", "utf8")
		.split("\n")
		.filter((z) => z.includes("="))
		.map((z) => [z.slice(0, z.indexOf("=")).trim(), z.slice(z.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "")]),
);
if (!env.CF_ACCESS_CLIENT_ID || !env.CF_ACCESS_CLIENT_SECRET) throw new Error("Access-Token fehlt in .dev.vars");

const warte = (ms) => new Promise((r) => setTimeout(r, ms));
const profil = mkdtempSync(join(tmpdir(), "prodbilder-"));
const chrome = spawn(
	join(homedir(), ".cache/ms-playwright/chromium-1234/chrome-linux64/chrome"),
	["--headless=new", "--remote-debugging-port=9222", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${profil}`, "about:blank"],
	{ stdio: "ignore" },
);

try {
	let ziel;
	for (let i = 0; i < 40 && !ziel; i++) {
		await warte(300);
		ziel = await fetch("http://127.0.0.1:9222/json").then((r) => r.json()).then((l) => l.find((x) => x.type === "page")).catch(() => null);
	}
	if (!ziel) throw new Error("Chrome antwortet nicht auf Port 9222");
	const ws = new WebSocket(ziel.webSocketDebuggerUrl);
	await new Promise((r) => (ws.onopen = r));
	let nr = 0;
	const offen = new Map();
	const cdp = (method, params = {}) =>
		new Promise((ok, fehler) => {
			offen.set(++nr, [ok, fehler]);
			ws.send(JSON.stringify({ id: nr, method, params }));
		});
	ws.onmessage = (e) => {
		const m = JSON.parse(e.data);
		if (m.id) {
			const [ok, fehler] = offen.get(m.id);
			offen.delete(m.id);
			return m.error ? fehler(new Error(m.error.message)) : ok(m.result);
		}
		if (m.method !== "Fetch.requestPaused") return;
		const { requestId, request } = m.params;
		if (new URL(request.url).origin !== BASIS) return void cdp("Fetch.continueRequest", { requestId }).catch(() => {});
		if (request.method !== "GET") {
			console.log("GESPERRT", request.method, new URL(request.url).pathname);
			return void cdp("Fetch.failRequest", { requestId, errorReason: "BlockedByClient" }).catch(() => {});
		}
		const headers = Object.entries(request.headers).map(([name, value]) => ({ name, value }));
		headers.push({ name: "CF-Access-Client-Id", value: env.CF_ACCESS_CLIENT_ID }, { name: "CF-Access-Client-Secret", value: env.CF_ACCESS_CLIENT_SECRET });
		cdp("Fetch.continueRequest", { requestId, headers }).catch(() => {});
	};
	await cdp("Page.enable");
	await cdp("Network.enable");
	await cdp("Network.setBypassServiceWorker", { bypass: true });
	await cdp("Fetch.enable", { patterns: [{ urlPattern: `${BASIS}/*` }] });
	const js = async (expression) => {
		const r = await cdp("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
		if (r.exceptionDetails) throw new Error(`Schritt wirft: ${expression.slice(0, 80)}`);
		return r.result.value;
	};
	for (const [breite, hoehe] of [[360, 800], [390, 844], [1280, 900]]) {
		await cdp("Emulation.setDeviceMetricsOverride", { width: breite, height: hoehe, deviceScaleFactor: 1, mobile: breite < 700 });
		for (const [name, pfad, schritte] of seiten) {
			await cdp("Page.navigate", { url: BASIS + pfad });
			await warte(2300);
			for (const s of schritte ?? []) {
				if ((await js(s)) === false) console.log("WARNUNG Schritt ohne Treffer:", name, breite, s.slice(0, 80));
				await warte(900);
			}
			const mass = await js(
				"JSON.stringify({pfad:location.pathname,ueberstand:document.documentElement.scrollWidth-document.documentElement.clientWidth," +
					"saira:document.fonts.check('600 1.2rem Saira'),fehler:document.querySelectorAll('[role=alert]').length})",
			);
			console.log(breite, name, mass);
			writeFileSync(join(aus, `${name}-${breite}.png`), Buffer.from((await cdp("Page.captureScreenshot", { format: "png" })).data, "base64"));
		}
	}
	ws.close();
} finally {
	chrome.kill();
	await warte(500);
	rmSync(profil, { recursive: true, force: true, maxRetries: 5 });
}
