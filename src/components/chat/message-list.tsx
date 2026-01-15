'use client';
import { useEffect, useMemo, useRef } from 'react';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, orderBy, query, doc, updateDoc, arrayUnion, serverTimestamp, where } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import UserAvatar from '@/components/user-avatar';
import { Skeleton } from '../ui/skeleton';
import { format } from 'date-fns';
import { Button } from '../ui/button';
import { Trash2, Check, CheckCheck } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '../ui/alert-dialog';


interface Message {
  id: string;
  senderId: string;
  text: string;
  timestamp: any;
  readBy: string[];
  deleted?: boolean;
}

interface MessageListProps {
  chatId: string;
  chatType: 'conversation' | 'group';
}

function MessageBubble({ message, isOwnMessage, sender, chatType, chatId }: any) {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const timestamp = message.timestamp?.toDate();
    const formattedTime = timestamp ? format(timestamp, 'p') : 'Sending...';

    const isRead = useMemo(() => {
        if (!user || !message.readBy || !isOwnMessage) return false;
        // A message is read if at least one person who is NOT the sender has read it.
        return message.readBy.some((readerId: string) => readerId !== user.uid);
    }, [message.readBy, user, isOwnMessage]);

    const handleDeleteMessage = async () => {
      if (!user || message.senderId !== user.uid) return;

      const messageRef = doc(firestore, `${chatType}s/${chatId}/messages`, message.id);
      try {
        await updateDoc(messageRef, {
          text: '',
          deleted: true,
          deletedBy: user.uid,
          deletedAt: serverTimestamp(),
        });
      } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Error deleting message',
            description: error.message
        });
      }
    };
  
    if (message.deleted) {
      return (
         <div className={cn('flex items-end gap-2', isOwnMessage ? 'justify-end' : 'justify-start')}>
            <div
              className={cn(
                'max-w-xs rounded-lg p-3 md:max-w-md italic',
                 'rounded-bl-none bg-card text-muted-foreground'
              )}
            >
              <p className="text-sm">This message was deleted</p>
            </div>
        </div>
      )
    }

    return (
      <div className={cn('group flex items-end gap-2', isOwnMessage ? 'justify-end' : 'justify-start')}>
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
          <div className="flex items-end gap-2">
            <p className="text-sm break-words">{message.text}</p>
            <div className="flex-shrink-0 self-end">
                <div className="flex items-center gap-1">
                    <p className={cn('text-xs', isOwnMessage ? 'text-primary-foreground/70' : 'text-muted-foreground')}>
                        {formattedTime}
                    </p>
                    {isOwnMessage && timestamp && (
                        isRead ? (
                            <CheckCheck className="h-4 w-4 text-sky-400" />
                        ) : (
                            <Check className="h-4 w-4 text-muted-foreground" />
                        )
                    )}
                </div>
            </div>
          </div>
        </div>
         {isOwnMessage && (
            <AlertDialog>
                <AlertDialogTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6 opacity-0 group-hover:opacity-100">
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete this message?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action cannot be undone. The message will be removed for everyone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteMessage} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        )}
      </div>
    );
}

export default function MessageList({ chatId, chatType }: MessageListProps) {
  const { user: currentUser } = useUser();
  const firestore = useFirestore();
  const bottomRef = useRef<HTMLDivElement>(null);

  const messagesQuery = useMemoFirebase(() => {
    if (!chatId || !firestore) return null;
    const collectionPath = `${chatType}s/${chatId}/messages`;
    return query(collection(firestore, collectionPath), orderBy('timestamp', 'asc'));
  }, [chatId, chatType, firestore]);

  const { data: messages, isLoading } = useCollection<Message>(messagesQuery);
  
  const senderIds = useMemo(() => {
    if (!messages) return [];
    return [...new Set(messages.map(m => m.senderId))];
  }, [messages]);

  const usersQuery = useMemoFirebase(() => {
    if (senderIds.length === 0 || !firestore) return null;
    return query(collection(firestore, 'users'), where('uid', 'in', senderIds));
  }, [senderIds, firestore]);

  const { data: senders, isLoading: areSendersLoading } = useCollection(usersQuery);

  const sendersMap = useMemo(() => {
    if (!senders) return new Map();
    return new Map(senders.map(s => [s.uid, s]));
  }, [senders]);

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
  }, [messages, currentUser, chatId, chatType, firestore]);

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
            chatType={chatType}
            chatId={chatId}
          />
        ))}
      </div>
      <div ref={bottomRef} />
    </main>
  );
}
