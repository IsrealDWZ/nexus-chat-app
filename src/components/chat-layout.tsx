'use client';

import { useMemo, useState, useEffect } from 'react';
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
import { useAuth, useFirestore, useUser, useCollection, useMemoFirebase, useDoc } from '@/firebase';
import UserAvatar from '@/components/user-avatar';
import { LogOut, MessageSquare, Users, Settings } from 'lucide-react';
import { Button } from './ui/button';
import ChatList from './chat/chat-list';
import UserList from './chat/user-list';
import ChatView from './chat/chat-view';
import { collection, query, where, doc, setDoc, serverTimestamp, updateDoc, deleteField, onSnapshot } from 'firebase/firestore';
import ProfileDialog from './chat/profile-dialog';
import type { Conversation, Group, UserProfile } from '@/lib/types';
import { useIsMobile } from '@/hooks/use-mobile';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from './ui/alert-dialog';


type ActiveTab = 'chats' | 'contacts';

export default function ChatLayout() {
  const { user } = useUser();
  const auth = useAuth();
  const firestore = useFirestore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('chats');
  const [activeChat, setActiveChat] = useState<{ id: string; type: 'conversation' | 'group' } | null>(null);
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);
  const [isSignOutDialogOpen, setIsSignOutDialogOpen] = useState(false);
  const isMobile = useIsMobile();
  
  const currentUserProfileRef = useMemoFirebase(() => {
    if (!user) return null;
    return doc(firestore, 'users', user.uid);
  }, [user, firestore]);
  const { data: currentUserProfile } = useDoc<UserProfile>(currentUserProfileRef);

  useEffect(() => {
    if (activeChat && user) {
        const userDocRef = doc(firestore, 'users', user.uid);
        updateDoc(userDocRef, {
            [`unreadCounts.${activeChat.id}`]: deleteField()
        }).catch(err => {
            console.error("Failed to clear unread count:", err);
        });
    }
  }, [activeChat, user, firestore]);

  const handleSignOut = async () => {
    if (user && firestore) {
      const userDocRef = doc(firestore, 'users', user.uid);
      await setDoc(userDocRef, {
          isOnline: false,
          lastSeen: serverTimestamp(),
          status: null,
      }, { merge: true });
    }
    await signOut(auth);
  };

  const handleChatSelect = (id: string | null, type: 'conversation' | 'group' | null) => {
    setActiveChat(id && type ? { id, type } : null);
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
  const { data: allConversations } = useCollection<Conversation>(conversationsQuery);

  const conversations = useMemo(() => {
    if (!allConversations || !user) return [];
    return allConversations.filter(convo => !(convo.hidden && convo.hidden[user.uid]));
  }, [allConversations, user]);


  const groupsQuery = useMemoFirebase(() => {
    if (!user || !firestore) return null;
    return query(
      collection(firestore, 'groups'),
      where('members', 'array-contains', user.uid)
    );
  }, [user, firestore]);
  const { data: groups } = useCollection<Group>(groupsQuery);
  
  const allMemberIds = useMemo(() => {
    const ids = new Set<string>();
    if (allConversations) {
        allConversations.forEach(c => c.members.forEach(id => ids.add(id)));
    }
    if (groups) {
        groups.forEach(g => g.members.forEach(id => ids.add(id)));
    }
    if (user) {
        ids.delete(user.uid);
    }
    return Array.from(ids).sort();
  }, [allConversations, groups, user]);

  const [usersMap, setUsersMap] = useState<Map<string, UserProfile>>(new Map());
  const [isUsersLoading, setIsUsersLoading] = useState(false);

  useEffect(() => {
    if (!firestore || allMemberIds.length === 0) {
        setUsersMap(new Map());
        setIsUsersLoading(false);
        return;
    }

    setIsUsersLoading(true);
    const uniqueUserIds = Array.from(new Set(allMemberIds));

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

            setUsersMap(new Map(usersData));

            if (!initialLoads.has(String(index))) {
                initialLoads.add(String(index));
                if (initialLoads.size === chunks.length) {
                    setIsUsersLoading(false);
                }
            }
        }, (error) => {
            console.error(`Error fetching user batch ${index}:`, error);
            if (!initialLoads.has(String(index))) {
                initialLoads.add(String(index));
                if (initialLoads.size === chunks.length) {
                    setIsUsersLoading(false);
                }
            }
        });
    });

    return () => {
        unsubscribes.forEach(unsub => unsub());
    };
}, [firestore, allMemberIds]);


  const activeChatDetails = useMemo(() => {
    if (!activeChat) return null;

    if (activeChat.type === 'conversation') {
        const convo = allConversations?.find(c => c.id === activeChat.id);
        if (!convo) return null;
        return {
            id: convo.id,
            type: 'conversation' as const,
            members: convo.members,
            name: '',
            ownerId: '',
            isArchived: false,
            clearedAt: convo.clearedAt,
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
            clearedAt: group.clearedAt,
        }
    }

  }, [activeChat, allConversations, groups]);

  const otherUserId = useMemo(() => {
    if (activeChatDetails?.type !== 'conversation' || !activeChatDetails.members || !user) return null;
    return activeChatDetails.members.find(uid => uid !== user.uid) ?? null;
  }, [activeChatDetails, user]);


  const sidebarView = (
    <>
      <SidebarHeader>
        <div className="flex w-full items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            {user && <UserAvatar user={user} />}
            <div className="flex flex-col overflow-hidden">
              <span className="font-semibold text-sm truncate">{user?.displayName ?? 'User'}</span>
              <span className="text-xs text-muted-foreground truncate">{user?.email}</span>
            </div>
          </div>
          <Button variant="ghost" size="icon" onClick={() => setIsProfileDialogOpen(true)} className="h-8 w-8">
            <Settings size={16} />
          </Button>
        </div>
      </SidebarHeader>
      <SidebarContent className="p-0 flex flex-col">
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
        <div className="flex-1 min-h-0 overflow-y-auto">
            {activeTab === 'chats' ? (
            <ChatList
                onChatSelect={handleChatSelect}
                activeChatId={activeChat?.id}
                conversations={conversations || []}
                groups={groups || []}
                usersMap={usersMap}
                isUsersLoading={isUsersLoading}
                currentUserProfile={currentUserProfile}
            />
            ) : (
            <UserList onChatSelect={handleChatSelect} />
            )}
        </div>
      </SidebarContent>
      <SidebarFooter>
        <Button variant="ghost" className="w-full justify-start gap-2" onClick={() => setIsSignOutDialogOpen(true)}>
          <LogOut size={16} />
          Sign Out
        </Button>
      </SidebarFooter>
    </>
  );

  if (isMobile) {
    return (
      <SidebarProvider>
        {activeChatDetails ? (
          <ChatView
            chatId={activeChatDetails?.id || null}
            chatType={activeChatDetails?.type || null}
            otherUserId={otherUserId}
            chatMembers={activeChatDetails?.members}
            chatName={activeChatDetails?.name}
            chatOwnerId={activeChatDetails?.ownerId}
            isArchived={activeChatDetails?.isArchived}
            usersMap={usersMap}
            isUsersLoading={isUsersLoading}
            onChatSelect={handleChatSelect}
            chatClearedAt={activeChatDetails?.clearedAt}
          />
        ) : (
          <div className="flex h-svh flex-col bg-sidebar text-sidebar-foreground">
            {sidebarView}
          </div>
        )}
        <ProfileDialog isOpen={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen} />
        <AlertDialog open={isSignOutDialogOpen} onOpenChange={setIsSignOutDialogOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>Are you sure you want to sign out?</AlertDialogTitle>
                    <AlertDialogDescription>
                        You will be returned to the login screen.
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={handleSignOut} className="bg-destructive hover:bg-destructive/90">Sign Out</AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
      </SidebarProvider>
    );
  }

  return (
    <SidebarProvider>
      <Sidebar variant="floating">
        {sidebarView}
      </Sidebar>
      <SidebarInset>
        <ChatView 
            chatId={activeChatDetails?.id || null} 
            chatType={activeChatDetails?.type || null}
            otherUserId={otherUserId}
            chatMembers={activeChatDetails?.members}
            chatName={activeChatDetails?.name}
            chatOwnerId={activeChatDetails?.ownerId}
            isArchived={activeChatDetails?.isArchived}
            usersMap={usersMap}
            isUsersLoading={isUsersLoading}
            onChatSelect={handleChatSelect}
            chatClearedAt={activeChatDetails?.clearedAt}
        />
      </SidebarInset>
      <ProfileDialog isOpen={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen} />
      <AlertDialog open={isSignOutDialogOpen} onOpenChange={setIsSignOutDialogOpen}>
        <AlertDialogContent>
            <AlertDialogHeader>
                <AlertDialogTitle>Are you sure you want to sign out?</AlertDialogTitle>
                <AlertDialogDescription>
                    You will be returned to the login screen.
                </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={handleSignOut} className="bg-destructive hover:bg-destructive/90">Sign Out</AlertDialogAction>
            </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarProvider>
  );
}
