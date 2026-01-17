'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, orderBy, query, doc, updateDoc, arrayUnion, serverTimestamp, where, runTransaction, type Timestamp, onSnapshot } from 'firebase/firestore';
import { cn } from '@/lib/utils';
import UserAvatar from '@/components/user-avatar';
import { Skeleton } from '../ui/skeleton';
import { format } from 'date-fns';
import { Button } from '../ui/button';
import { Trash2, Check, CheckCheck, SmilePlus, Reply } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '../ui/alert-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '../ui/popover';
import { ScrollArea } from '../ui/scroll-area';
import type { Message, UserProfile } from '@/lib/types';
import { getConversationKey, decryptMessage } from '@/lib/crypto';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';


interface MessageListProps {
  chatId: string;
  chatType: 'conversation' | 'group';
  otherUserId: string | null;
  onReply: (message: Message) => void;
  clearedAt?: Timestamp;
}

interface MessageBubbleProps {
    message: Message;
    isOwnMessage: boolean;
    sender?: UserProfile;
    chatType: 'conversation' | 'group';
    chatId: string;
    decryptionKey: CryptoKey | null;
    onReply: (message: Message) => void;
    allMessages: Message[];
    sendersMap: Map<string, UserProfile>;
}

function MessageBubble({ message, isOwnMessage, sender, chatType, chatId, decryptionKey, onReply, allMessages, sendersMap }: MessageBubbleProps) {
    const { user } = useUser();
    const firestore = useFirestore();
    const { toast } = useToast();
    const [popoverOpen, setPopoverOpen] = useState(false);
    const [decryptedText, setDecryptedText] = useState<string | null>(null);
    const [decryptedReplyText, setDecryptedReplyText] = useState<string | null>(null);
    const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🔥', '🎉', '🤔', '💯', '👏', '🤯'];

    useEffect(() => {
        if (chatType !== 'conversation') {
            setDecryptedText(message.text); // For group chats, text is plaintext
            return;
        }
    
        // From here, we are in a conversation
        if (!message.text) {
            setDecryptedText(''); // Handles empty text (e.g. deleted message text)
            return;
        }
    
        if (decryptionKey) {
            setDecryptedText(null); // Shows "Decrypting..."
            decryptMessage(message.text, decryptionKey)
                .then(setDecryptedText)
        } else {
            // This occurs if getConversationKey returned null, likely because other user has no public key.
            setDecryptedText('Message cannot be displayed. A secure channel could not be established.');
        }
    }, [message.text, decryptionKey, chatType]);

    const repliedToMessage = useMemo(() => {
        if (!message.replyTo) return null;
        return allMessages.find(m => m.id === message.replyTo);
    }, [message.replyTo, allMessages]);
    
    useEffect(() => {
        if (repliedToMessage && repliedToMessage.text && decryptionKey && chatType === 'conversation') {
            setDecryptedReplyText(null);
            decryptMessage(repliedToMessage.text, decryptionKey)
                .then(setDecryptedReplyText)
        } else if (repliedToMessage) {
            setDecryptedReplyText(repliedToMessage.text);
        }
    }, [repliedToMessage, decryptionKey, chatType]);

    const repliedToSender = useMemo(() => {
        if (!repliedToMessage) return null;
        return sendersMap.get(repliedToMessage.senderId);
    }, [repliedToMessage, sendersMap]);
    
    const timestamp = message.timestamp?.toDate();
    const formattedTime = timestamp ? format(timestamp, 'p') : 'Sending...';

    const isRead = useMemo(() => {
        if (!user || !message.readBy || !isOwnMessage) return false;
        return message.readBy.some((readerId: string) => readerId !== user.uid);
    }, [message.readBy, user, isOwnMessage]);

    const handleReaction = async (emoji: string) => {
        if (!user) return;
        const messageRef = doc(firestore, `${chatType}s/${chatId}/messages`, message.id);
        try {
            await runTransaction(firestore, async (transaction) => {
                const messageDoc = await transaction.get(messageRef);
                if (!messageDoc.exists()) return;

                const data = messageDoc.data();
                const reactions = data.reactions || {};
                let existingReactionEmoji: string | null = null;
                
                for (const key in reactions) {
                    if (reactions[key].includes(user.uid)) {
                        existingReactionEmoji = key;
                        break;
                    }
                }

                if (existingReactionEmoji === emoji) {
                    reactions[emoji] = reactions[emoji].filter((uid: string) => uid !== user.uid);
                    if (reactions[emoji].length === 0) {
                        delete reactions[emoji];
                    }
                } else {
                    if (existingReactionEmoji) {
                        reactions[existingReactionEmoji] = reactions[existingReactionEmoji].filter((uid: string) => uid !== user.uid);
                        if (reactions[existingReactionEmoji].length === 0) {
                            delete reactions[existingReactionEmoji];
                        }
                    }
                    if (!reactions[emoji]) {
                        reactions[emoji] = [];
                    }
                    reactions[emoji].push(user.uid);
                }

                transaction.update(messageRef, { reactions });
            });
        } catch (error: any) {
            toast({
                variant: "destructive",
                title: "Error",
                description: "Could not apply reaction. " + error.message,
            })
        }
    };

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
    
    const textToShow = decryptedText === null ? 'Decrypting...' : decryptedText;

    return (
      <div className="space-y-1" id={`message-${message.id}`}>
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
            {repliedToMessage && (
                <a 
                    href={`#message-${repliedToMessage.id}`}
                    className="mb-2 block rounded-md bg-black/10 p-2 text-sm"
                >
                    <p className="font-semibold">{repliedToSender?.displayName}</p>
                    <p className="truncate opacity-80">{decryptedReplyText || '...'}</p>
                </a>
            )}
            <div className="flex items-end gap-2">
              <p className="text-sm break-words">{textToShow}</p>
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
          <div className="flex self-start opacity-0 group-hover:opacity-100 transition-opacity">
              <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => onReply(message)}>
                  <Reply className="h-4 w-4" />
                  <span className="sr-only">Reply</span>
              </Button>
              <Popover open={popoverOpen} onOpenChange={setPopoverOpen}>
                  <PopoverTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-6 w-6">
                          <SmilePlus className="h-4 w-4" />
                          <span className="sr-only">Add Reaction</span>
                      </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-1">
                    <ScrollArea>
                      <div className="flex max-w-[250px] flex-wrap gap-1">
                          {EMOJIS.map(emoji => (
                              <Button
                                  key={emoji}
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-lg rounded-full"
                                  onClick={() => {
                                      handleReaction(emoji);
                                      setPopoverOpen(false);
                                  }}
                              >
                                  {emoji}
                              </Button>
                          ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
              </Popover>
              {isOwnMessage && (
                  <AlertDialog>
                      <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" className="h-6 w-6">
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
        </div>

        {message.reactions && Object.keys(message.reactions).length > 0 && (
          <div className={cn("flex gap-1 py-1", isOwnMessage ? "justify-end pr-8" : "justify-start pl-10")}>
            {Object.entries(message.reactions).map(([emoji, uids]) => {
              if (uids.length === 0) return null;

              const reactorNames = uids.map(uid => {
                  if (uid === user?.uid) return 'You';
                  return sendersMap.get(uid)?.displayName || 'Unknown User';
              }).join(', ');

              return (
                <TooltipProvider key={emoji} delayDuration={100}>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <button
                        onClick={() => handleReaction(emoji)}
                        className={cn(
                          "flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-xs shadow-sm transition-colors",
                          uids.includes(user?.uid) ? "bg-primary/20 border-primary" : "hover:bg-accent"
                        )}
                      >
                        <span>{emoji}</span>
                        <span>{uids.length}</span>
                      </button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{reactorNames}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              );
            })}
          </div>
        )}
      </div>
    );
}

export default function MessageList({ chatId, chatType, otherUserId, onReply, clearedAt }: MessageListProps) {
  const { user: currentUser } = useUser();
  const firestore = useFirestore();
  const bottomRef = useRef<HTMLDivElement>(null);
  const [decryptionKey, setDecryptionKey] = useState<CryptoKey | null>(null);

  useEffect(() => {
    const fetchKey = async () => {
        if (chatType === 'conversation' && otherUserId && currentUser && chatId) {
            const key = await getConversationKey(chatId, otherUserId, currentUser, firestore);
            setDecryptionKey(key);
        } else {
            setDecryptionKey(null);
        }
    };
    fetchKey();
  }, [chatId, chatType, otherUserId, currentUser, firestore]);

  const messagesQuery = useMemoFirebase(() => {
    if (!chatId || !firestore) return null;
    const collectionPath = `${chatType}s/${chatId}/messages`;
    
    let q = query(collection(firestore, collectionPath), orderBy('timestamp', 'asc'));
    
    if (clearedAt) {
        q = query(q, where('timestamp', '>', clearedAt));
    }

    return q;
  }, [chatId, chatType, firestore, clearedAt]);

  const { data: messages, isLoading } = useCollection<Message>(messagesQuery);
  
  const senderIds = useMemo(() => {
    if (!messages) return [];
    const allIds = new Set(messages.map(m => m.senderId));
    // also get reactor IDs
    messages.forEach(m => {
        if(m.reactions){
            Object.values(m.reactions).forEach(uids => uids.forEach(uid => allIds.add(uid)))
        }
        if (m.replyTo) {
            const repliedMsg = messages.find(replied => replied.id === m.replyTo);
            if (repliedMsg) {
                allIds.add(repliedMsg.senderId);
            }
        }
    })
    return [...allIds];
  }, [messages]);

  const [sendersMap, setSendersMap] = useState<Map<string, UserProfile>>(new Map());
  const [areSendersLoading, setAreSendersLoading] = useState(false);

  useEffect(() => {
    if (!firestore || senderIds.length === 0) {
        setSendersMap(new Map());
        setAreSendersLoading(false);
        return;
    }

    setAreSendersLoading(true);
    const uniqueUserIds = Array.from(new Set(senderIds));

    const chunks: string[][] = [];
    for (let i = 0; i < uniqueUserIds.length; i += 30) {
        chunks.push(uniqueUserIds.slice(i, i + 30));
    }

    const usersData = new Map<string, UserProfile>();
    const initialLoads = new Set<string>();

    const unsubscribes = chunks.map((chunk, index) => {
        if (chunk.length === 0) return () => {};
        const q = query(collection(firestore, 'users'), where('uid', 'in', chunk));
        
        return onSnapshot(q, (snapshot) => {
            snapshot.docChanges().forEach(change => {
                 if (change.type === 'removed') {
                    usersData.delete(change.doc.id);
                } else {
                    usersData.set(change.doc.id, { id: change.doc.id, ...change.doc.data() } as UserProfile);
                }
            });

            setSendersMap(new Map(usersData));

            if (!initialLoads.has(String(index))) {
                initialLoads.add(String(index));
                if (initialLoads.size === chunks.length) {
                    setAreSendersLoading(false);
                }
            }
        }, (error) => {
            console.error(`Error fetching sender batch ${index}:`, error);
            if (!initialLoads.has(String(index))) {
                initialLoads.add(String(index));
                if (initialLoads.size === chunks.length) {
                    setAreSendersLoading(false);
                }
            }
        });
    });

    return () => {
        unsubscribes.forEach(unsub => unsub());
    };
}, [firestore, senderIds]);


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
        <main className="flex flex-1 items-center justify-center p-4">
            <div className="flex flex-col items-center gap-2 text-muted-foreground">
                <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-8 w-8 animate-spin text-primary"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
                <p>Loading messages...</p>
            </div>
        </main>
    )
  }

  return (
    <main className="flex-1 overflow-y-auto p-4">
      <div className="space-y-4">
        {messages && messages.map((message) => (
          <MessageBubble
            key={message.id}
            message={message}
            isOwnMessage={message.senderId === currentUser?.uid}
            sender={sendersMap.get(message.senderId)}
            chatType={chatType}
            chatId={chatId}
            decryptionKey={decryptionKey}
            onReply={onReply}
            allMessages={messages}
            sendersMap={sendersMap}
          />
        ))}
      </div>
      <div ref={bottomRef} />
    </main>
  );
}
