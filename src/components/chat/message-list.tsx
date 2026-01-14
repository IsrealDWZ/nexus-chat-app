'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useCollection } from '@/lib/firebase/hooks/use-collection';
import { collection, orderBy, query, doc, updateDoc, arrayUnion } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';
import { cn } from '@/lib/utils';
import UserAvatar from '@/components/user-avatar';
import { Skeleton } from '../ui/skeleton';
import { format } from 'date-fns';

interface Message {
  id: string;
  senderId: string;
  text: string;
  timestamp: any;
  readBy: string[];
}

interface MessageListProps {
  chatId: string;
  chatType: 'conversation' | 'group';
}

function MessageBubble({ message, isOwnMessage, sender }: any) {
    const timestamp = message.timestamp?.toDate();
    const formattedTime = timestamp ? format(timestamp, 'p') : 'Sending...';
  
    return (
      <div className={cn('flex items-end gap-2', isOwnMessage ? 'justify-end' : 'justify-start')}>
        {!isOwnMessage && sender && (
          <UserAvatar user={sender} className="h-8 w-8" />
        )}
        <div
          className={cn(
            'max-w-xs rounded-lg p-3 md:max-w-md',
            isOwnMessage
              ? 'rounded-br-none bg-primary text-primary-foreground'
              : 'rounded-bl-none bg-card'
          )}
        >
          <p className="text-sm">{message.text}</p>
          <p className={cn('mt-1 text-xs', isOwnMessage ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
            {formattedTime}
          </p>
        </div>
      </div>
    );
}

export default function MessageList({ chatId, chatType }: MessageListProps) {
  const { user: currentUser } = useAuth();
  const bottomRef = useRef<HTMLDivElement>(null);

  const messagesQuery = useMemo(() => {
    if (!chatId) return null;
    const collectionPath = `${chatType}s/${chatId}/messages`;
    return query(collection(firestore, collectionPath), orderBy('timestamp', 'asc'));
  }, [chatId, chatType]);

  const { data: messages, isLoading } = useCollection<Message>(messagesQuery);
  
  const senderIds = useMemo(() => {
    if (!messages) return [];
    return [...new Set(messages.map(m => m.senderId))];
  }, [messages]);

  const usersQuery = useMemo(() => {
    if (senderIds.length === 0) return null;
    return query(collection(firestore, 'users'), where('uid', 'in', senderIds));
  }, [senderIds]);

  const { data: senders, isLoading: areSendersLoading } = useCollection(usersQuery);

  const sendersMap = useMemo(() => {
    if (!senders) return new Map();
    return new Map(senders.map(s => [s.uid, s]));
  }, [senders]);

  // Effect for marking messages as read
  useEffect(() => {
    if (!messages || !currentUser) return;

    messages.forEach(async (message) => {
      if (!message.readBy.includes(currentUser.uid)) {
        const messageRef = doc(firestore, `${chatType}s/${chatId}/messages`, message.id);
        try {
          await updateDoc(messageRef, {
            readBy: arrayUnion(currentUser.uid),
          });
        } catch (error) {
          console.error("Error updating read receipt:", error);
        }
      }
    });
  }, [messages, currentUser, chatId, chatType]);


  // Effect for scrolling to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  if (isLoading || areSendersLoading) {
    return (
        <main className="flex-1 p-4 space-y-4">
             <Skeleton className="h-16 w-1/2" />
             <Skeleton className="h-16 w-1/2 ml-auto" />
             <Skeleton className="h-16 w-1/2" />
        </main>
    )
  }

  return (
    <main className="flex-1 overflow-y-auto p-4">
      <div className="space-y-6">
        {messages && messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            isOwnMessage={message.senderId === currentUser?.uid}
            sender={sendersMap.get(message.senderId)}
          />
        ))}
      </div>
      <div ref={bottomRef} />
    </main>
  );
}
