'use client';

import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';

const ALGORITHM = { name: 'ECDH', namedCurve: 'P-256' };
const ENCRYPTION_ALGORITHM = { name: 'AES-GCM', length: 256 };

// --- Key Storage ---

function getPrivateKeyKey(userId: string) {
  return `e2ee_private_key_${userId}`;
}

function getSharedKeyKey(conversationId: string) {
  return `e2ee_shared_secret_${conversationId}`;
}

async function storePrivateKey(userId: string, key: CryptoKey) {
  const jwk = await crypto.subtle.exportKey('jwk', key);
  localStorage.setItem(getPrivateKeyKey(userId), JSON.stringify(jwk));
}

async function getStoredPrivateKey(userId: string): Promise<CryptoKey | null> {
  const jwkString = localStorage.getItem(getPrivateKeyKey(userId));
  if (!jwkString) return null;
  try {
    const jwk = JSON.parse(jwkString);
    return await crypto.subtle.importKey('jwk', jwk, ALGORITHM, true, ['deriveKey']);
  } catch (e) {
    console.error("Failed to get stored private key (it may be corrupted):", e);
    // Clear the corrupted key
    localStorage.removeItem(getPrivateKeyKey(userId));
    return null;
  }
}

async function storeSharedKey(conversationId: string, key: CryptoKey) {
  const jwk = await crypto.subtle.exportKey('raw', key);
  localStorage.setItem(getSharedKeyKey(conversationId), btoa(String.fromCharCode(...new Uint8Array(jwk))));
}

async function getStoredSharedKey(conversationId: string): Promise<CryptoKey | null> {
    const rawKeyB64 = localStorage.getItem(getSharedKeyKey(conversationId));
    if (!rawKeyB64) return null;
    try {
        const rawKey = Uint8Array.from(atob(rawKeyB64), c => c.charCodeAt(0));
        return await crypto.subtle.importKey('raw', rawKey, ENCRYPTION_ALGORITHM, true, ['encrypt', 'decrypt']);
    } catch(e) {
        console.error("Failed to get stored shared key (it may be corrupted):", e);
        // Clear corrupted key
        localStorage.removeItem(getSharedKeyKey(conversationId));
        return null;
    }
}

// --- Key Generation and Management ---

async function generateKeyPair(): Promise<CryptoKeyPair> {
  return crypto.subtle.generateKey(ALGORITHM, true, ['deriveKey']);
}

async function publishPublicKey(firestore: Firestore, userId: string, publicKey: CryptoKey) {
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', publicKey);
  const pubKeyRef = doc(firestore, 'publicKeys', userId);
  await setDoc(pubKeyRef, { key: publicKeyJwk });
}

export async function ensureKeyPair(user: User, firestore: Firestore) {
  if (!user) return;
  let privateKey = await getStoredPrivateKey(user.uid);
  if (!privateKey) {
    try {
        const keyPair = await generateKeyPair();
        privateKey = keyPair.privateKey;
        await storePrivateKey(user.uid, privateKey);
        await publishPublicKey(firestore, user.uid, keyPair.publicKey);
    } catch(e) {
        console.error("Error generating/publishing keys: ", e);
    }
  }
}

async function fetchPublicKey(firestore: Firestore, userId: string): Promise<CryptoKey | null> {
    const pubKeyRef = doc(firestore, 'publicKeys', userId);
    try {
        const docSnap = await getDoc(pubKeyRef);
        if (!docSnap.exists()) {
            return null;
        }
        const { key: publicKeyJwk } = docSnap.data();
        return crypto.subtle.importKey('jwk', publicKeyJwk, ALGORITHM, true, []);
    } catch (e) {
        console.error(`Error fetching public key for user ${userId}:`, e);
        return null;
    }
}

// --- Shared Secret Derivation ---

export async function getConversationKey(
    conversationId: string,
    otherUserId: string,
    currentUser: User,
    firestore: Firestore
): Promise<CryptoKey | null> {
    let sharedKey = await getStoredSharedKey(conversationId);
    if (sharedKey) return sharedKey;

    const privateKey = await getStoredPrivateKey(currentUser.uid);
    if (!privateKey) {
        // This should not happen if ensureKeyPair was called successfully on login.
        // If it does, we cannot proceed with creating a shared key.
        console.error('Private key not found. Cannot derive shared key.');
        return null;
    }
    
    const otherPublicKey = await fetchPublicKey(firestore, otherUserId);
    if (!otherPublicKey) return null;

    sharedKey = await crypto.subtle.deriveKey(
        { name: 'ECDH', public: otherPublicKey },
        privateKey,
        ENCRYPTION_ALGORITHM,
        true,
        ['encrypt', 'decrypt']
    );

    await storeSharedKey(conversationId, sharedKey);
    return sharedKey;
}


// --- Encryption / Decryption ---

export async function encryptMessage(text: string, key: CryptoKey): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encodedText = new TextEncoder().encode(text);
    
    const encryptedContent = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encodedText
    );
    
    const encryptedBytes = new Uint8Array(encryptedContent);
    const resultBytes = new Uint8Array(iv.length + encryptedBytes.length);
    resultBytes.set(iv, 0);
    resultBytes.set(encryptedBytes, iv.length);

    return btoa(String.fromCharCode(...resultBytes));
}

export async function decryptMessage(ciphertextB64: string, key: CryptoKey): Promise<string> {
    // This regex checks if the string is likely base64.
    // It handles plaintext messages (like "Conversation started") which would otherwise cause 'atob' to fail.
    const isBase64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(ciphertextB64);
    if (!isBase64) {
        return ciphertextB64;
    }

    try {
        const ciphertextBytes = Uint8Array.from(atob(ciphertextB64), c => c.charCodeAt(0));
        
        // A valid message must have at least 12 bytes for the IV and 1 byte for content.
        if (ciphertextBytes.length < 13) {
            // This could be a very short plaintext message that accidentally looked like base64.
            return ciphertextB64;
        }

        const iv = ciphertextBytes.slice(0, 12);
        const encryptedContent = ciphertextBytes.slice(12);

        const decryptedContent = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv },
            key,
            encryptedContent
        );

        return new TextDecoder().decode(decryptedContent);
    } catch (e: any) {
        // This will now robustly catch any error from either `atob` on malformed strings
        // that slipped past the regex, or from `crypto.subtle.decrypt` on a key/data mismatch.
        console.error("Decryption failed:", e.name, e.message);
        return "Failed to decrypt message.";
    }
}
