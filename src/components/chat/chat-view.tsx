'use client';
import { useState } from 'react';
import type { Timestamp } from 'firebase/firestore';
import { useUser } from '@/firebase';
import { MessageSquare } from 'lucide-react';
import ChatHeader from './chat-header';
import MessageInput from './message-input';
import MessageList from './message-list';
import type { UserProfile, Message } from '@/lib/types';

interface ChatViewProps {
  chatId: string | null;
  chatType: 'conversation' | 'group' | null;
  otherUserId: string | null;
  chatMembers?: string[];
  chatName?: string;
  chatOwnerId?: string;
  isArchived?: boolean;
  usersMap: Map<string, UserProfile>;
  isUsersLoading: boolean;
  onChatSelect: (id: string | null, type: 'conversation' | 'group' | null) => void;
  chatClearedAt?: { [key: string]: Timestamp };
}

export default function ChatView({ chatId, chatType, otherUserId, chatMembers, chatName, chatOwnerId, isArchived, usersMap, isUsersLoading, onChatSelect, chatClearedAt }: ChatViewProps) {
    const [replyingTo, setReplyingTo] = useState<Message | null>(null);
    const { user } = useUser();
    const userClearedAt = user ? chatClearedAt?.[user.uid] : undefined;

    if (!chatId || !chatType) {
        return (
            <div className="flex h-full flex-col">
                <ChatHeader type="conversation" chatId="" usersMap={usersMap} isUsersLoading={isUsersLoading} onChatSelect={onChatSelect} />
                <main className="flex flex-1 items-center justify-center bg-background/70 text-muted-foreground">
                    <div className='text-center'>
                        <MessageSquare className='mx-auto h-12 w-12 text-gray-400' />
                        <h3 className='mt-2 text-sm font-medium text-foreground'>No chat selected</h3>
                        <p className='mt-1 text-sm text-muted-foreground'>Select a chat from the sidebar to start messaging.</p>
                    </div>
                </main>
            </div>
        );
    }
    
    const replyingToSender = replyingTo ? usersMap.get(replyingTo.senderId) : null;

    return (
        <div className="flex h-full flex-col">
            <ChatHeader 
                type={chatType} 
                chatId={chatId} 
                members={chatMembers} 
                name={chatName}
                ownerId={chatOwnerId}
                isArchived={isArchived}
                usersMap={usersMap}
                isUsersLoading={isUsersLoading}
                onChatSelect={onChatSelect}
             />
            <MessageList 
                chatId={chatId} 
                chatType={chatType}
                otherUserId={otherUserId}
                onReply={setReplyingTo}
                clearedAt={userClearedAt}
            />
            <MessageInput 
                chatId={chatId} 
                chatType={chatType} 
                otherUserId={otherUserId}
                disabled={isArchived}
                replyingTo={replyingTo}
                replyingToSender={replyingToSender}
                onCancelReply={() => setReplyingTo(null)}
            />
        </div>
    );
}
