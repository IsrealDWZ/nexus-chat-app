'use client';

import { useMemo } from 'react';
import type { User } from 'firebase/auth';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, query, where } from 'firebase/firestore';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarMenuSkeleton, useSidebar } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';

interface ChatListProps {
  onChatSelect: (id: string, type: 'conversation' | 'group') => void;
  activeChatId?: string;
  conversations: Conversation[];
  groups: Group[];
}

interface Conversation {
    id: string;
    members: string[];
    lastMessage?: string;
    updatedAt: any;
}

interface Group {
    id: string;
    name: string;
    members: string[];
    createdAt: any;
}

const ChatListItem = ({ chat, type, isActive, onSelect, currentUser, otherUser }: any) => {
  const { setOpenMobile } = useSidebar();
  const isConversation = type === 'conversation';
  const name = isConversation ? otherUser?.displayName : chat.name;
  const lastMessage = isConversation ? chat.lastMessage : `${chat.members.length} members`;

  const handleClick = () => {
    onSelect(chat.id, type);
    setOpenMobile(false);
  };
  
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={isActive}
        onClick={handleClick}
        className="h-auto py-2"
      >
        <div className="flex w-full items-center gap-3">
          {isConversation && otherUser ? (
             <UserAvatar user={otherUser} className="h-8 w-8" />
          ) : (
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-sm font-bold">#</div>
          )}
          <div className="flex flex-col overflow-hidden">
            <span className="truncate font-medium">{name || 'Loading...'}</span>
            <span className="truncate text-xs text-muted-foreground">{lastMessage}</span>
          </div>
        </div>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
};


export default function ChatList({ onChatSelect, activeChatId, conversations, groups }: ChatListProps) {
  const { user, isUserLoading: authLoading } = useUser();
  const firestore = useFirestore();
  
  const sortedConversations = useMemo(() => {
    if (!conversations) return [];
    return [...conversations].sort((a, b) => b.updatedAt?.toMillis() - a.updatedAt?.toMillis());
  }, [conversations]);
  
  const sortedGroups = useMemo(() => {
      if (!groups) return [];
      return [...groups].sort((a,b) => b.createdAt?.toMillis() - a.createdAt?.toMillis());
  }, [groups]);

  const otherMemberIds = useMemo(() => {
    if(!conversations || !user) return [];
    return conversations.map(c => c.members.find(m => m !== user.uid)).filter(Boolean) as string[];
  }, [conversations, user]);

  const usersQuery = useMemoFirebase(() => {
    if(otherMemberIds.length === 0 || !firestore) return null;
    return query(collection(firestore, 'users'), where('uid', 'in', otherMemberIds));
  }, [otherMemberIds, firestore]);

  const { data: otherUsersData, isLoading: usersLoading } = useCollection<User>(usersQuery);

  const otherUsersMap = useMemo(() => {
    if(!otherUsersData) return new Map();
    return new Map(otherUsersData.map(u => [u.uid, u]));
  }, [otherUsersData]);


  if (authLoading || usersLoading) {
    return (
      <div className="p-2 space-y-2 mt-4">
        <SidebarMenuSkeleton showIcon />
        <SidebarMenuSkeleton showIcon />
        <SidebarMenuSkeleton showIcon />
        <SidebarMenuSkeleton showIcon />
      </div>
    );
  }

  return (
    <SidebarMenu>
        {/* Render Group Chats */}
        {sortedGroups && sortedGroups.map(group => (
            <ChatListItem
                key={group.id}
                chat={group}
                type="group"
                isActive={activeChatId === group.id}
                onSelect={onChatSelect}
                currentUser={user}
            />
        ))}

        {/* Render Private Conversations */}
        {sortedConversations && sortedConversations.map(convo => {
            const otherUserId = convo.members.find(uid => uid !== user?.uid);
            const otherUser = otherUserId ? otherUsersMap.get(otherUserId) : null;
            return (
                 <ChatListItem
                    key={convo.id}
                    chat={convo}
                    type="conversation"
                    isActive={activeChatId === convo.id}
                    onSelect={onChatSelect}
                    currentUser={user}
                    otherUser={otherUser}
                />
            )
        })}
    </SidebarMenu>
  );
}
