import type { Timestamp } from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  displayName?: string | null;
  photoURL?: string | null;
  email?: string | null;
  isOnline?: boolean;
  lastSeen?: Timestamp;
  createdAt?: Timestamp;
}

export interface Conversation {
  id: string;
  members: string[];
  lastMessage?: string;
  updatedAt: Timestamp;
  hidden?: { [key: string]: boolean };
}

export interface Group {
  id: string;
  name: string;
  members: string[];
  createdAt: Timestamp;
  ownerId: string;
  archived?: boolean;
  archivedAt?: Timestamp;
  archivedBy?: string;
}
