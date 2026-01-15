'use client';

import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { firestore } from '@/lib/firebase/client';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SendHorizonal } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';


interface MessageInputProps {
  chatId: string;
  chatType: 'conversation' | 'group';
}

export default function MessageInput({ chatId, chatType }: MessageInputProps) {
  const [message, setMessage] = useState('');
  const { user } = useAuth();
  const { toast } = useToast();

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !user) return;

    const messageText = message.trim();
    setMessage('');

    const collectionPath = `${chatType}s/${chatId}/messages`;
    const messagesCollection = collection(firestore, collectionPath);
    
    try {
      await addDoc(messagesCollection, {
        text: messageText,
        senderId: user.uid,
        timestamp: serverTimestamp(),
        readBy: [], // Initialize as empty array
      });

      if (chatType === 'conversation') {
        const conversationRef = doc(firestore, 'conversations', chatId);
        await updateDoc(conversationRef, {
          lastMessage: messageText,
          updatedAt: serverTimestamp(),
        });
      }

    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Error sending message',
            description: error.message,
        })
    }
  };

  return (
    <footer className="shrink-0 border-t p-4">
      <form onSubmit={handleSendMessage} className="flex items-center gap-2">
        <Input
          type="text"
          placeholder="Type a message..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="flex-1"
          autoComplete="off"
        />
        <Button type="submit" size="icon" disabled={!message.trim()}>
          <SendHorizonal />
          <span className="sr-only">Send message</span>
        </Button>
      </form>
    </footer>
  );
}
