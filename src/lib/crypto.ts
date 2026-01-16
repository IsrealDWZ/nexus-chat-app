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
  const jwk = JSON.parse(jwkString);
  return crypto.subtle.importKey('jwk', jwk, ALGORITHM, true, ['deriveKey']);
}

async function storeSharedKey(conversationId: string, key: CryptoKey) {
  const jwk = await crypto.subtle.exportKey('raw', key);
  localStorage.setItem(getSharedKeyKey(conversationId), btoa(String.fromCharCode(...new Uint8Array(jwk))));
}

async function getStoredSharedKey(conversationId: string): Promise<CryptoKey | null> {
    const rawKeyB64 = localStorage.getItem(getSharedKeyKey(conversationId));
    if (!rawKeyB64) return null;
    const rawKey = Uint8Array.from(atob(rawKeyB64), c => c.charCodeAt(0));
    return crypto.subtle.importKey('raw', rawKey, ENCRYPTION_ALGORITHM, true, ['encrypt', 'decrypt']);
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
    try {
        const ciphertextBytes = Uint8Array.from(atob(ciphertextB64), c => c.charCodeAt(0));
        const iv = ciphertextBytes.slice(0, 12);
        const encryptedContent = ciphertextBytes.slice(12);

        const decryptedContent = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv },
            key,
            encryptedContent
        );

        return new TextDecoder().decode(decryptedContent);
    } catch (e: any) {
        // If atob fails, it's likely an old plaintext message.
        if (e instanceof DOMException && e.name === 'InvalidCharacterError') {
            return ciphertextB64; // Return original text, assuming it's plaintext
        }
        // Any other error is a genuine decryption failure.
        console.error("Decryption failed:", e);
        return "Failed to decrypt message.";
    }
}
