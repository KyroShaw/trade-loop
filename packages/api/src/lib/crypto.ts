import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { env } from "@trade-loop/env/server";

function getKey(): Buffer {
	const keyBytes = Buffer.from(env.BINANCE_KEY_ENCRYPTION_SECRET, "utf8");
	const key = Buffer.alloc(32);
	keyBytes.copy(key, 0, 0, 32);
	return key;
}

export function encryptApiKey(plaintext: string): string {
	const key = getKey();
	const iv = randomBytes(16);
	const cipher = createCipheriv("aes-256-gcm", key, iv);
	const ciphertext = Buffer.concat([
		cipher.update(plaintext, "utf8"),
		cipher.final(),
	]);
	const authTag = cipher.getAuthTag();
	return `${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decryptApiKey(encrypted: string): string {
	const parts = encrypted.split(":");
	if (parts.length !== 3) {
		throw new Error("Invalid encrypted format");
	}
	const ivHex = parts[0] as string;
	const authTagHex = parts[1] as string;
	const ciphertextHex = parts[2] as string;
	const key = getKey();
	const iv = Buffer.from(ivHex, "hex");
	const authTag = Buffer.from(authTagHex, "hex");
	const ciphertext = Buffer.from(ciphertextHex, "hex");
	const decipher = createDecipheriv("aes-256-gcm", key, iv);
	decipher.setAuthTag(authTag);
	return decipher.update(ciphertext).toString("utf8") + decipher.final("utf8");
}
