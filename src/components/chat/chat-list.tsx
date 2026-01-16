'use client';

import { useMemo } from 'react';
import { useUser } from '@/firebase';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarMenuSkeleton } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';
import type { Conversation, Group, UserProfile } from '@/lib/types';
import { Badge } from '@/components/ui/badge';

interface ChatListProps {
  onChatSelect: (id: string | null, type: 'conversation' | 'group' | null) => void;
  activeChatId?: string;
  conversations: Conversation[];
  groups: Group[];
  usersMap: Map<string, UserProfile>;
  isUsersLoading: boolean;
  currentUserProfile: UserProfile | null;
}

const ChatListItem = ({ chat, type, isActive, onSelect, otherUser, unreadCount }: any) => {
  const isConversation = type === 'conversation';
  const name = isConversation ? otherUser?.displayName : chat.name;
  const lastMessage = isConversation ? chat.lastMessage : `${chat.members.length} members`;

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
          <div className="flex flex-1 flex-col overflow-hidden">
            <span className="truncate font-medium">{name || 'Loading...'}</span>
            <span className="truncate text-xs text-muted-foreground">{lastMessage}</span>
          </div>
          {unreadCount > 0 && (
            <Badge className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-full">
              {unreadCount}
            </Badge>
          )}
        </div>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
};


export default function ChatList({ onChatSelect, activeChatId, conversations, groups, usersMap, isUsersLoading, currentUserProfile }: ChatListProps) {
  const { user, isUserLoading: authLoading } = useUser();
  
  const sortedConversations = useMemo(() => {
    if (!conversations) return [];
    return [...conversations].sort((a, b) => b.updatedAt?.toMillis() - a.updatedAt?.toMillis());
  }, [conversations]);
  
  const sortedGroups = useMemo(() => {
      if (!groups) return [];
      return [...groups].sort((a,b) => b.createdAt?.toMillis() - a.createdAt?.toMillis());
  }, [groups]);

  if (authLoading || isUsersLoading) {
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
        {sortedGroups && sortedGroups.map(group => {
            const unreadCount = currentUserProfile?.unreadCounts?.[group.id] ?? 0;
            return (
                <ChatListItem
                    key={group.id}
                    chat={group}
                    type="group"
                    isActive={activeChatId === group.id}
                    onSelect={onChatSelect}
                    unreadCount={unreadCount}
                />
            );
        })}

        {/* Render Private Conversations */}
        {sortedConversations && sortedConversations.map(convo => {
            const otherUserId = convo.members.find(uid => uid !== user?.uid);
            const otherUser = otherUserId ? usersMap.get(otherUserId) : null;
            const unreadCount = currentUserProfile?.unreadCounts?.[convo.id] ?? 0;
            return (
                <ChatListItem
                    key={convo.id}
                    chat={convo}
                    type="conversation"
                    isActive={activeChatId === convo.id}
                    onSelect={onChatSelect}
                    otherUser={otherUser}
                    unreadCount={unreadCount}
                />
            )
        })}
    </SidebarMenu>
  );
}
