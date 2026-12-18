/**
 * Zugang zur Anwendung fuer die Preis-Actions (markt-action.ts,
 * store-action.ts). Fehlt Adresse oder Service Token, endet das Skript
 * schon beim Import - bevor irgendetwas angefragt wird.
 */
import type { AppAufruf } from "../src/sync/markt-lauf";

const basis = process.env.APP_URL ?? "";
const kopf = {
	"CF-Access-Client-Id": process.env.CF_ACCESS_CLIENT_ID ?? "",
	"CF-Access-Client-Secret": process.env.CF_ACCESS_CLIENT_SECRET ?? "",
};
if (!basis || !kopf["CF-Access-Client-Id"] || !kopf["CF-Access-Client-Secret"]) {
	console.log("::error::APP_URL oder das Service Token fehlt.");
	process.exit(1);
}

// Access antwortet auf ein abgelaufenes Token mit 302 auf die Login-Seite,
// nicht mit 401 - `redirect: "manual"` macht daraus einen Status, den der
// Lauf als Ablehnung erkennt (wie die Sicherung, 14.2). Jede Anfrage traegt
// eine Zeitgrenze: `fetch` wartet von sich aus unbegrenzt (CLAUDE.md).
export const app: AppAufruf = (pfad, init) =>
	fetch(`${basis}${pfad}`, {
		...init,
		headers: { ...kopf, ...(init?.headers ?? {}) },
		redirect: "manual",
		signal: AbortSignal.timeout(30_000),
	});
