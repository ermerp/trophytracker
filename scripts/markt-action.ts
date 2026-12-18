/**
 * Einstieg der Markt-Action (Stufe 20i, .github/workflows/markt.yml).
 *
 * Nur Verdrahtung: Zugang, Adresse, Ausgabe. Der Lauf selbst steht in
 * src/sync/markt-lauf.ts und ist dort gegen die echten Routen getestet.
 *
 * Das Log der Action ist OEFFENTLICH (das Repository ist es): Ausgegeben
 * werden nur Zahlen, nie Titel, Ids, Preise oder Fremdtext. Die Secrets
 * maskiert GitHub, aber sie gelangen hier ohnehin nicht in eine Ausgabe -
 * das eBay-Secret wandert als `Geheimnis` (src/domain/secret.ts).
 */
import { erstelleEbayClient, zugangAus } from "../src/ebay/client";
import { marktLauf } from "../src/sync/markt-lauf";
import { app } from "./app-aufruf";

const ebay = erstelleEbayClient(zugangAus(process.env));
const beginn = Date.now();
const e = await marktLauf(app, ebay);
const sekunden = Math.round((Date.now() - beginn) / 1000);

console.log(
	`Gebrauchtpreise: ${e.status}, ${e.geprueft} geprüft in ${e.portionen} Portionen (${sekunden} s), ` +
		`${e.mitPreis} mit Preis, ${e.discBelegt} Disc belegt, ${e.ohneAngebot} ohne Angebot, ` +
		`${e.uebersprungen} übersprungen, ${e.nochOffen} offen, ${e.preisalarme} Preisalarme, ${e.alarmeEntfallen} entfallen.`,
);
// Die Meldung ist ein fester Text der Anwendung (MARKT_MELDUNG), kein Fremdtext.
if (e.meldung) console.log(`::error::${e.meldung}`);
process.exit(e.status === "erfolg" ? 0 : 1);
