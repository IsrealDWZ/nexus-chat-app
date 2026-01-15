'use client';

import { useMemo, useState } from 'react';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarInset,
} from '@/components/ui/sidebar';
import { signOut } from 'firebase/auth';
import { useAuth, useFirestore, useUser, useCollection, useMemoFirebase } from '@/firebase';
import UserAvatar from '@/components/user-avatar';
import { LogOut, MessageSquare, Users, Settings } from 'lucide-react';
import { Button } from './ui/button';
import { useRouter } from 'next/navigation';
import ChatList from './chat/chat-list';
import UserList from './chat/user-list';
import ChatView from './chat/chat-view';
import { collection, query, where } from 'firebase/firestore';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from './ui/dropdown-menu';
import ProfileDialog from './chat/profile-dialog';

type ActiveTab = 'chats' | 'contacts';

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
    ownerId: string;
    archived?: boolean;
}

export default function ChatLayout() {
  const { user } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ActiveTab>('chats');
  const [activeChat, setActiveChat] = useState<{ id: string; type: 'conversation' | 'group' } | null>(null);
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);

  const handleSignOut = async () => {
    await signOut(auth);
    router.push('/login');
  };

  const handleChatSelect = (id: string, type: 'conversation' | 'group') => {
    setActiveChat({ id, type });
    if (type === 'group' && activeTab !== 'chats') {
      setActiveTab('chats');
    }
  };
  
  const conversationsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, 'conversations'),
      where('members', 'array-contains', user.uid)
    );
  }, [user, firestore]);
  const { data: conversations } = useCollection<Conversation>(conversationsQuery);

  const groupsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, 'groups'),
      where('members', 'array-contains', user.uid)
    );
  }, [user, firestore]);
  const { data: groups } = useCollection<Group>(groupsQuery);


  const activeChatDetails = useMemo(() => {
    if (!activeChat) return null;

    if (activeChat.type === 'conversation') {
        const convo = conversations?.find(c => c.id === activeChat.id);
        if (!convo) return null;
        return {
            id: convo.id,
            type: 'conversation' as const,
            members: convo.members,
            name: '',
            ownerId: '',
            isArchived: false,
        }
    } else { 
        const group = groups?.find(g => g.id === activeChat.id);
        if (!group) return null;
        return {
            id: group.id,
            type: 'group' as const,
            members: group.members,
            name: group.name,
            ownerId: group.ownerId,
            isArchived: group.archived || false,
        }
    }

  }, [activeChat, conversations, groups]);


  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="flex h-auto w-full items-center justify-start gap-3 p-0 hover:bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0">
                        {user && <UserAvatar user={user} />}
                        <div className="flex flex-col items-start overflow-hidden">
                            <span className="font-semibold text-sm truncate">{user?.displayName ?? 'User'}</span>
                            <span className="text-xs text-muted-foreground truncate">{user?.email}</span>
                        </div>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-[var(--sidebar-width)]">
                    <DropdownMenuItem onSelect={(e) => e.preventDefault()} onClick={() => setIsProfileDialogOpen(true)}>
                        <Settings className="mr-2" />
                        <span>Profile Settings</span>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={handleSignOut} className="text-destructive">
                        <LogOut className="mr-2" />
                        <span>Sign Out</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </SidebarHeader>
        <SidebarContent className="p-0">
            <SidebarMenu className="p-2">
                <SidebarMenuItem>
                    <SidebarMenuButton isActive={activeTab === 'chats'} onClick={() => setActiveTab('chats')}>
                        <MessageSquare />
                        Chats
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton isActive={activeTab === 'contacts'} onClick={() => setActiveTab('contacts')}>
                        <Users />
                        Contacts
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>

             {activeTab === 'chats' ? (
                <ChatList onChatSelect={handleChatSelect} activeChatId={activeChat?.id} conversations={conversations || []} groups={groups || []} />
             ) : (
                <UserList onChatSelect={handleChatSelect} />
             )}

        </SidebarContent>
        <SidebarFooter>
            <Button variant="ghost" className="w-full justify-start gap-2" onClick={handleSignOut}>
                <LogOut size={16} />
                Sign Out
            </Button>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <ChatView 
            chatId={activeChatDetails?.id || null} 
            chatType={activeChatDetails?.type || null}
            chatMembers={activeChatDetails?.members}
            chatName={activeChatDetails?.name}
            chatOwnerId={activeChatDetails?.ownerId}
            isArchived={activeChatDetails?.isArchived}
        />
      </SidebarInset>
      <ProfileDialog isOpen={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen} />
    </SidebarProvider>
  );
}
