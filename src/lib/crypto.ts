'use client';

import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import type { User } from 'firebase/auth';

const ALGORITHM = { name: 'ECDH', namedCurve: 'P-256' };
const ENCRYPTION_ALGORITHM = { name: 'AES-GCM', length: 256 };

// --- Key Storage Helpers ---

function getPrivateKeyKey(userId: string) {
  return `e2ee_private_key_${userId}`;
}

function getSharedKeyKey(conversationId: string) {
  return `e2ee_shared_secret_${conversationId}`;
}

// A new helper function to clear all cached shared secrets
function clearAllSharedKeys() {
  // Iterate through all keys in local storage
  Object.keys(localStorage).forEach(key => {
    // If a key matches the pattern for a shared secret, remove it
    if (key.startsWith('e2ee_shared_secret_')) {
      localStorage.removeItem(key);
    }
  });
}


// --- Private Key Management ---

async function getStoredPrivateKey(userId: string): Promise<CryptoKey | null> {
  const jwkString = localStorage.getItem(getPrivateKeyKey(userId));
  if (!jwkString) return null;
  try {
    const jwk = JSON.parse(jwkString);
    return await crypto.subtle.importKey('jwk', jwk, ALGORITHM, true, ['deriveKey']);
  } catch (e) {
    // Key might be corrupted, clear it.
    localStorage.removeItem(getPrivateKeyKey(userId));
    return null;
  }
}

async function storePrivateKey(userId: string, key: CryptoKey) {
  const jwk = await crypto.subtle.exportKey('jwk', key);
  localStorage.setItem(getPrivateKeyKey(userId), JSON.stringify(jwk));
}

// --- Public Key Management ---

async function publishPublicKey(firestore: Firestore, userId: string, publicKey: CryptoKey) {
  const publicKeyJwk = await crypto.subtle.exportKey('jwk', publicKey);
  const pubKeyRef = doc(firestore, 'publicKeys', userId);
  await setDoc(pubKeyRef, { key: publicKeyJwk });
}

async function fetchPublicKey(firestore: Firestore, userId: string): Promise<CryptoKey | null> {
  const pubKeyRef = doc(firestore, 'publicKeys', userId);
  try {
    const docSnap = await getDoc(pubKeyRef);
    if (!docSnap.exists()) {
      // User hasn't published a key yet. This is a valid state.
      return null;
    }
    const { key: publicKeyJwk } = docSnap.data();
    return await crypto.subtle.importKey('jwk', publicKeyJwk, ALGORITHM, true, []);
  } catch (e) {
    // Any other error (network, permissions, etc.)
    return null;
  }
}

// --- Shared Key Management ---

async function getStoredSharedKey(conversationId: string): Promise<CryptoKey | null> {
    const rawKeyB64 = localStorage.getItem(getSharedKeyKey(conversationId));
    if (!rawKeyB64) return null;
    try {
        const rawKey = Uint8Array.from(atob(rawKeyB64), c => c.charCodeAt(0));
        return await crypto.subtle.importKey('raw', rawKey, ENCRYPTION_ALGORITHM, true, ['encrypt', 'decrypt']);
    } catch(e) {
        // Corrupted key, clear it.
        localStorage.removeItem(getSharedKeyKey(conversationId));
        return null;
    }
}

async function storeSharedKey(conversationId: string, key: CryptoKey) {
    const jwk = await crypto.subtle.exportKey('raw', key);
    localStorage.setItem(getSharedKeyKey(conversationId), btoa(String.fromCharCode(...new Uint8Array(jwk))));
}


// --- Core Public Functions ---

/**
 * Ensures the current user has a valid E2EE key pair.
 * If not present in local storage, it generates a new pair,
 * stores the private key locally, and publishes the public key to Firestore.
 * This function is designed to be called once upon user authentication.
 */
export async function ensureKeyPair(user: User, firestore: Firestore): Promise<void> {
  if (!user) return;
  
  const existingKey = await getStoredPrivateKey(user.uid);
  if (existingKey) {
    return; // Key already exists, nothing to do.
  }

  // A new key pair is about to be generated. This means all previously
  // derived shared keys are now invalid. We must clear them to force
  // a new key exchange for all conversations.
  clearAllSharedKeys();
  
  // No key found, generate a new one.
  try {
    const keyPair = await crypto.subtle.generateKey(ALGORITHM, true, ['deriveKey']);
    await storePrivateKey(user.uid, keyPair.privateKey);
    await publishPublicKey(firestore, user.uid, keyPair.publicKey);
  } catch(e) {
    // This is a critical failure, we might want to inform the user.
    // For now, we just log it. The app will gracefully degrade to not being able to decrypt.
  }
}


/**
 * Retrieves or derives a shared secret key for a conversation.
 * It first checks local storage. If not found, it performs the ECDH key exchange.
 * Returns null if key exchange is not possible (e.g., other user has no public key).
 */
export async function getConversationKey(
    conversationId: string,
    otherUserId: string,
    currentUser: User,
    firestore: Firestore
): Promise<CryptoKey | null> {
    // 1. Try to get the key from local storage first.
    const storedKey = await getStoredSharedKey(conversationId);
    if (storedKey) {
        return storedKey;
    }

    // 2. If not in storage, derive it.
    const myPrivateKey = await getStoredPrivateKey(currentUser.uid);
    if (!myPrivateKey) {
        // This shouldn't happen if ensureKeyPair is called on login, but as a safeguard:
        return null;
    }
    
    const otherPublicKey = await fetchPublicKey(firestore, otherUserId);
    if (!otherPublicKey) {
        // Other user hasn't published a key. We can't create a shared secret.
        return null;
    }

    try {
        const derivedKey = await crypto.subtle.deriveKey(
            { name: 'ECDH', public: otherPublicKey },
            myPrivateKey,
            ENCRYPTION_ALGORITHM,
            true,
            ['encrypt', 'decrypt']
        );
        
        // 3. Store the newly derived key for future use.
        await storeSharedKey(conversationId, derivedKey);
        return derivedKey;
    } catch (e) {
        // Key derivation failed.
        return null;
    }
}


/**
 * Encrypts a plaintext message using the shared conversation key.
 * Returns a Base64 encoded string containing the IV and the ciphertext.
 */
export async function encryptMessage(text: string, key: CryptoKey): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encodedText = new TextEncoder().encode(text);
    
    const encryptedContent = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encodedText
    );
    
    const ivAndCiphertext = new Uint8Array(iv.length + encryptedContent.byteLength);
    ivAndCiphertext.set(iv, 0);
    ivAndCiphertext.set(new Uint8Array(encryptedContent), iv.length);

    // Convert binary to Base64
    return btoa(String.fromCharCode(...ivAndCiphertext));
}


/**
 * Decrypts a message. It's designed to be highly resilient.
 * - If the input is not a valid encrypted string, it returns it as-is (plaintext).
 * - If decryption fails for any reason, it returns a failure message.
 * - It never throws an error.
 */
export async function decryptMessage(ciphertextB64: string, key: CryptoKey): Promise<string> {
    // Heuristic: If it doesn't look like base64 or is too short, assume it's plaintext.
    // This handles old messages like "Conversation started".
    if (!ciphertextB64 || !/^[A-Za-z0-9+/=]+$/.test(ciphertextB64) || ciphertextB64.length < 24) {
        return ciphertextB64;
    }

    try {
        const ivAndCiphertext = Uint8Array.from(atob(ciphertextB64), c => c.charCodeAt(0));
        
        // A valid message must have 12 bytes for the IV plus at least 1 byte for content and 16 for the auth tag.
        if (ivAndCiphertext.length < 29) {
            return ciphertextB64; // Treat as plaintext
        }

        const iv = ivAndCiphertext.slice(0, 12);
        const ciphertext = ivAndCiphertext.slice(12);

        const decryptedContent = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv },
            key,
            ciphertext
        );

        return new TextDecoder().decode(decryptedContent);
    } catch (e) {
        // This robustly catches errors from atob, slice, or decrypt.
        // It means the message was either corrupted or encrypted with a different key.
        return "Failed to decrypt message.";
    }
}
