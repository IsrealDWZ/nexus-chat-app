import type { Timestamp } from 'firebase/firestore';

export interface UserProfile {
  uid: string;
  displayName?: string | null;
  photoURL?: string | null;
  email?: string | null;
  isOnline?: boolean;
  lastSeen?: Timestamp;
  createdAt?: Timestamp;
  unreadCounts?: { [key: string]: number };
}

export interface Conversation {
  id: string;
  members: string[];
  lastMessage?: string;
  updatedAt: Timestamp;
  hidden?: { [key: string]: boolean };
  clearedAt?: { [key: string]: Timestamp };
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
  clearedAt?: { [key: string]: Timestamp };
}

export interface Message {
  id: string;
  senderId: string;
  text: string;
  timestamp: Timestamp;
  readBy: string[];
  deleted?: boolean;
  deletedAt?: Timestamp;
  deletedBy?: string;
  reactions?: { [key: string]: string[] };
  replyTo?: string;
}

export type ConversationMessage = Message;
export type GroupMessage = Message;
