import { Geheimnis } from "./secret";

/**
 * AES-GCM ueber WebCrypto. Der Schluessel liegt als Cloudflare Secret
 * NPSSO_KEY (Base64, 32 Byte); D1 haelt nur Chiffretext und IV.
 *
 * Zweck ist nicht Schutz gegen jemanden mit Kontozugriff - der koennte das
 * Secret ohnehin lesen -, sondern dass ein Datenbank-Dump im Backup-Repo
 * keinen verwertbaren PSN-Zugang enthaelt.
 */

export type Verschluesselt = { chiffre: string; iv: string };

/**
 * Der gespeicherte Zugang laesst sich nicht oeffnen: anderer Schluessel oder
 * beschaedigter Chiffretext - bewusst nicht unterscheidbar.
 *
 * Beide Saetze hier sind fest und gehen woertlich an Oberflaeche und Verlauf
 * (src/sync/run.ts, src/sync/besitz.ts, src/sync/cron.ts, src/api/psn.ts).
 * Deshalb nie etwas ueber Schluessel oder Inhalt hineinschreiben, auch keine
 * Laenge.
 */
export class CryptoError extends Error {
	constructor(
		meldung = "Der gespeicherte PSN-Zugang lässt sich nicht entschlüsseln – bitte das NPSSO neu eintragen.",
	) {
		super(meldung);
	}
}

/** Das Secret NPSSO_KEY fehlt oder taugt nicht - ein neues NPSSO hilft dann nicht. */
export class SchluesselError extends CryptoError {
	constructor() {
		super("Am Worker fehlt das Secret NPSSO_KEY oder es ist ungültig – ohne gültigen Schlüssel ist kein PSN-Abruf möglich.");
	}
}

function base64ZuBytes(b64: string): Uint8Array {
	const roh = atob(b64);
	const bytes = new Uint8Array(roh.length);
	for (let i = 0; i < roh.length; i++) bytes[i] = roh.charCodeAt(i);
	return bytes;
}

function bytesZuBase64(bytes: Uint8Array): string {
	let s = "";
	for (const b of bytes) s += String.fromCharCode(b);
	return btoa(s);
}

/** Wirft SchluesselError, wenn der Schluessel fehlt oder unbrauchbar ist. */
export async function schluessel(base64Key: string | undefined): Promise<CryptoKey> {
	if (!base64Key) throw new SchluesselError();
	let roh: Uint8Array;
	try {
		roh = base64ZuBytes(base64Key);
	} catch {
		throw new SchluesselError();
	}
	if (roh.length !== 32) throw new SchluesselError();
	return crypto.subtle.importKey("raw", roh, { name: "AES-GCM" }, false, [
		"encrypt",
		"decrypt",
	]);
}

export async function verschluesseln(
	klartext: Geheimnis,
	base64Key: string | undefined,
): Promise<Verschluesselt> {
	const key = await schluessel(base64Key);
	const iv = crypto.getRandomValues(new Uint8Array(12));
	const daten = new TextEncoder().encode(klartext.offenlegen());
	const chiffre = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, daten);

	return { chiffre: bytesZuBase64(new Uint8Array(chiffre)), iv: bytesZuBase64(iv) };
}

export async function entschluesseln(
	daten: Verschluesselt,
	base64Key: string | undefined,
): Promise<Geheimnis> {
	const key = await schluessel(base64Key);
	let klar: ArrayBuffer;
	try {
		klar = await crypto.subtle.decrypt(
			{ name: "AES-GCM", iv: base64ZuBytes(daten.iv) },
			key,
			base64ZuBytes(daten.chiffre),
		);
	} catch {
		// Bewusst ohne Details: ein falscher Schluessel und ein manipulierter
		// Chiffretext sollen nicht unterscheidbar sein.
		throw new CryptoError();
	}
	return new Geheimnis(new TextDecoder().decode(klar));
}
