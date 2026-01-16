'use client';

import { useMemo, useState } from 'react';
import { useFirestore, useUser } from '@/firebase';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarMenuSkeleton, useSidebar, SidebarMenuAction } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';
import type { Conversation, Group, UserProfile } from '@/lib/types';
import { Trash2 } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '../ui/alert-dialog';
import { doc, updateDoc, arrayRemove } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

interface ChatListProps {
  onChatSelect: (id: string | null, type: 'conversation' | 'group' | null) => void;
  activeChatId?: string;
  conversations: Conversation[];
  groups: Group[];
  usersMap: Map<string, UserProfile>;
  isUsersLoading: boolean;
}

const ChatListItem = ({ chat, type, isActive, onSelect, otherUser, onDeletionRequest }: any) => {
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
      <SidebarMenuAction
        onClick={() => onDeletionRequest(chat, type)}
        className="group-hover/menu-item:opacity-100 md:opacity-0"
        aria-label="Delete chat"
      >
        <Trash2 />
      </SidebarMenuAction>
    </SidebarMenuItem>
  );
};


export default function ChatList({ onChatSelect, activeChatId, conversations, groups, usersMap, isUsersLoading }: ChatListProps) {
  const { user, isUserLoading: authLoading } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [dialogState, setDialogState] = useState<{ isOpen: boolean; chat: any; type: 'conversation' | 'group' | null }>({ isOpen: false, chat: null, type: null });

  const openDeleteDialog = (chat: any, type: 'conversation' | 'group') => {
    setDialogState({ isOpen: true, chat, type });
  };
  
  const closeDeleteDialog = () => {
    setDialogState({ isOpen: false, chat: null, type: null });
  };
  
  const handleDeleteChat = async () => {
    if (!dialogState.chat || !dialogState.type || !user) return;
    
    const { chat, type } = dialogState;
    
    try {
      if (type === 'conversation') {
        const conversationRef = doc(firestore, 'conversations', chat.id);
        await updateDoc(conversationRef, {
          [`hidden.${user.uid}`]: true
        });
      } else if (type === 'group') {
        const groupRef = doc(firestore, 'groups', chat.id);
        await updateDoc(groupRef, {
          members: arrayRemove(user.uid)
        });
      }
      
      toast({
        title: 'Chat removed',
        description: `The chat has been removed from your list.`
      });
      
      if (activeChatId === chat.id) {
        onChatSelect(null, null);
      }
      
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error removing chat',
        description: error.message,
      });
    } finally {
        closeDeleteDialog();
    }
  };
  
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

  const getDialogDescription = () => {
    if (!dialogState.chat || !dialogState.type) return '';
    if (dialogState.type === 'group') {
      return `This action will remove you from the group "${dialogState.chat.name}". You will no longer receive messages from this group.`;
    }
    return 'This action will remove the conversation from your chat list. The other participant will still be able to see it. This cannot be undone.';
  }

  return (
    <>
      <SidebarMenu>
          {/* Render Group Chats */}
          {sortedGroups && sortedGroups.map(group => (
              <ChatListItem
                  key={group.id}
                  chat={group}
                  type="group"
                  isActive={activeChatId === group.id}
                  onSelect={onChatSelect}
                  onDeletionRequest={openDeleteDialog}
              />
          ))}

          {/* Render Private Conversations */}
          {sortedConversations && sortedConversations.map(convo => {
              const otherUserId = convo.members.find(uid => uid !== user?.uid);
              const otherUser = otherUserId ? usersMap.get(otherUserId) : null;
              return (
                  <ChatListItem
                      key={convo.id}
                      chat={convo}
                      type="conversation"
                      isActive={activeChatId === convo.id}
                      onSelect={onChatSelect}
                      otherUser={otherUser}
                      onDeletionRequest={openDeleteDialog}
                  />
              )
          })}
      </SidebarMenu>
      <AlertDialog open={dialogState.isOpen} onOpenChange={(open) => !open && closeDeleteDialog()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              {getDialogDescription()}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={closeDeleteDialog}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteChat} className="bg-destructive hover:bg-destructive/90">
              {dialogState.type === 'group' ? 'Leave Group' : 'Delete Chat'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
