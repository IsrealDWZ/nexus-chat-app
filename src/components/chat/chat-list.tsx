'use client';

import { useMemo } from 'react';
import type { User } from 'firebase/auth';
import { useAuth } from '@/hooks/use-auth';
import { useCollection } from '@/lib/firebase/hooks/use-collection';
import { collection, query, where, orderBy } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarMenuSkeleton } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';

interface ChatListProps {
  onChatSelect: (id: string, type: 'conversation' | 'group') => void;
  activeChatId?: string;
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
  const isConversation = type === 'conversation';
  const name = isConversation ? otherUser?.displayName : chat.name;
  const lastMessage = isConversation ? chat.lastMessage : '...';

  const handleClick = () => {
    onSelect(chat.id, type);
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


export default function ChatList({ onChatSelect, activeChatId }: ChatListProps) {
  const { user } = useAuth();

  // Fetch conversations
  const conversationsQuery = useMemo(() => {
    if (!user) return null;
    return query(
      collection(firestore, 'conversations'),
      where('members', 'array-contains', user.uid),
      orderBy('updatedAt', 'desc')
    );
  }, [user]);
  const { data: conversations, isLoading: conversationsLoading } = useCollection<Conversation>(conversationsQuery);

  // Fetch groups
  const groupsQuery = useMemo(() => {
    if (!user) return null;
    return query(
      collection(firestore, 'groups'),
      where('members', 'array-contains', user.uid),
      orderBy('createdAt', 'desc')
    );
  }, [user]);
  const { data: groups, isLoading: groupsLoading } = useCollection<Group>(groupsQuery);
  
  const otherMemberIds = useMemo(() => {
    if(!conversations || !user) return [];
    return conversations.map(c => c.members.find(m => m !== user.uid)).filter(Boolean) as string[];
  }, [conversations, user]);

  const usersQuery = useMemo(() => {
    if(otherMemberIds.length === 0) return null;
    return query(collection(firestore, 'users'), where('uid', 'in', otherMemberIds));
  }, [otherMemberIds]);

  const { data: otherUsersData, isLoading: usersLoading } = useCollection<User>(usersQuery);

  const otherUsersMap = useMemo(() => {
    if(!otherUsersData) return new Map();
    return new Map(otherUsersData.map(u => [u.uid, u]));
  }, [otherUsersData]);


  if (conversationsLoading || groupsLoading || usersLoading) {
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
        {groups && groups.map(group => (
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
        {conversations && conversations.map(convo => {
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
