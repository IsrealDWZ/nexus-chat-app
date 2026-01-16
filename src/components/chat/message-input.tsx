'use client';

import { useState } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SendHorizonal, X } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Message, UserProfile } from '@/lib/types';
import { getConversationKey, encryptMessage } from '@/lib/crypto';


interface MessageInputProps {
  chatId: string;
  chatType: 'conversation' | 'group';
  otherUserId: string | null;
  disabled?: boolean;
  replyingTo: Message | null;
  replyingToSender: UserProfile | null;
  onCancelReply: () => void;
}

export default function MessageInput({ chatId, chatType, otherUserId, disabled, replyingTo, replyingToSender, onCancelReply }: MessageInputProps) {
  const [message, setMessage] = useState('');
  const { user } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !user || disabled) return;

    const messageText = message.trim();
    setMessage('');

    let textToSend = messageText;

    if (chatType === 'conversation' && otherUserId) {
      const key = await getConversationKey(chatId, otherUserId, user, firestore);
      if (key) {
        textToSend = await encryptMessage(messageText, key);
      } else {
        toast({
          variant: 'destructive',
          title: 'Encryption Error',
          description: 'Could not establish secure channel. Message not sent.',
        });
        return;
      }
    }

    const collectionPath = `${chatType}s/${chatId}/messages`;
    const messagesCollection = collection(firestore, collectionPath);
    
    const newMessage: any = {
      text: textToSend,
      senderId: user.uid,
      timestamp: serverTimestamp(),
      readBy: [],
    };

    if (replyingTo) {
      newMessage.replyTo = replyingTo.id;
    }

    try {
      await addDoc(messagesCollection, newMessage);

      if (chatType === 'conversation') {
        const conversationRef = doc(firestore, 'conversations', chatId);
        await updateDoc(conversationRef, {
          lastMessage: '🔒 Encrypted Message',
          updatedAt: serverTimestamp(),
        });
      }
      onCancelReply();
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Error sending message',
            description: error.message,
        })
    }
  };

  return (
    <footer className="shrink-0 border-t p-4 space-y-2">
      {replyingTo && (
        <div className="flex items-center justify-between rounded-md border bg-accent/50 p-2 text-sm">
          <div className="flex-1 overflow-hidden">
            <p className="font-semibold">Replying to {replyingTo.senderId === user?.uid ? 'yourself' : replyingToSender?.displayName}</p>
            <p className="truncate text-muted-foreground">{replyingTo.text}</p>
          </div>
          <Button variant="ghost" size="icon" className="h-6 w-6" onClick={onCancelReply}>
            <X className="h-4 w-4" />
            <span className="sr-only">Cancel reply</span>
          </Button>
        </div>
      )}
      <form onSubmit={handleSendMessage} className="flex items-center gap-2">
        <Input
          type="text"
          placeholder={disabled ? 'This group is read-only' : 'Type a message...'}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="flex-1"
          autoComplete="off"
          disabled={disabled}
        />
        <Button type="submit" size="icon" disabled={disabled || !message.trim()}>
          <SendHorizonal />
          <span className="sr-only">Send message</span>
        </Button>
      </form>
    </footer>
  );
}
