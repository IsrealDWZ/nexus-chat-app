'use client';

import { useMemo, useState } from 'react';
import { useUser } from '@/firebase';
import { doc, updateDoc, arrayRemove, serverTimestamp } from 'firebase/firestore';
import { SidebarTrigger } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';
import { Skeleton } from '../ui/skeleton';
import { Button } from '../ui/button';
import { MoreVertical, UserPlus, LogOut, Trash2, ArrowLeft } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '../ui/dropdown-menu';
import ManageMembersDialog from './manage-members-dialog';
import { useToast } from '@/hooks/use-toast';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '../ui/alert-dialog';
import type { UserProfile } from '@/lib/types';
import { useFirestore } from '@/firebase';
import { useIsMobile } from '@/hooks/use-mobile';

interface ChatHeaderProps {
  type: 'conversation' | 'group';
  chatId: string;
  onChatSelect: (id: string | null, type: 'conversation' | 'group' | null) => void;
  members?: string[];
  name?: string;
  ownerId?: string;
  isArchived?: boolean;
  usersMap: Map<string, UserProfile>;
  isUsersLoading: boolean;
}

export default function ChatHeader({ type, chatId, onChatSelect, members, name, ownerId, isArchived, usersMap, isUsersLoading }: ChatHeaderProps) {
  const { user: currentUser } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const [isManageMembersOpen, setIsManageMembersOpen] = useState(false);
  const isMobile = useIsMobile();

  const otherMemberId = useMemo(() => {
    if (type !== 'conversation' || !members || !currentUser) return null;
    return members.find(uid => uid !== currentUser.uid);
  }, [type, members, currentUser]);

  const otherUser = useMemo(() => {
    if (!otherMemberId || !usersMap) return null;
    return usersMap.get(otherMemberId);
  }, [otherMemberId, usersMap]);

  const statusText = useMemo(() => {
    if (!otherUser) return '';

    let isUserOnline = false;
    // Prioritize the new `isOnline` boolean field
    if (otherUser.isOnline !== undefined) {
      isUserOnline = otherUser.isOnline;
    } else {
      // Fallback for older data structure
      isUserOnline = (otherUser as any).status === 'online';
    }
    
    if (isUserOnline) {
      return 'Online';
    }
    const lastSeenDate = otherUser.lastSeen?.toDate();
    if (lastSeenDate) {
      return `Last seen ${new Date(lastSeenDate).toLocaleTimeString()}`;
    }
    return 'Offline';
  }, [otherUser]);


  const isGroupOwner = useMemo(() => {
    return type === 'group' && currentUser?.uid === ownerId;
  }, [type, currentUser, ownerId]);
  
  const handleDeleteConversation = async () => {
    if (!currentUser || type !== 'conversation') return;
    const conversationRef = doc(firestore, 'conversations', chatId);
    try {
      await updateDoc(conversationRef, {
        [`hidden.${currentUser.uid}`]: true
      });
      toast({
        title: 'Chat Deleted',
        description: 'The conversation has been removed from your chat list.'
      });
      onChatSelect(null, null);
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error deleting chat',
        description: error.message,
      });
    }
  };

  const handleLeaveGroup = async () => {
    if (!currentUser || type !== 'group') return;
    const groupRef = doc(firestore, 'groups', chatId);
    try {
        await updateDoc(groupRef, {
            members: arrayRemove(currentUser.uid)
        });
        toast({
            title: 'Success',
            description: `You have left the group "${name}".`
        });
        onChatSelect(null, null);
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Error leaving group',
            description: error.message
        });
    }
  };

  const handleDeleteGroup = async () => {
    if (!currentUser || !isGroupOwner) return;
    const groupRef = doc(firestore, 'groups', chatId);
    try {
      await updateDoc(groupRef, {
        archived: true,
        archivedAt: serverTimestamp(),
        archivedBy: currentUser.uid,
      });
      toast({
        title: 'Group Deleted',
        description: `The group "${name}" has been deleted and is now read-only.`,
      });
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Error deleting group',
        description: error.message,
      });
    }
  };


  if (!chatId) {
    return (
       <header className="flex h-16 shrink-0 items-center justify-start gap-2 border-b p-4 md:justify-between">
          <div className="flex items-center gap-2 md:hidden">
            <SidebarTrigger />
          </div>
       </header>
    );
  }

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-3 border-b p-4">
        <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 md:hidden">
              {isMobile ? (
                  <Button variant="ghost" size="icon" onClick={() => onChatSelect(null, null)}>
                    <ArrowLeft />
                    <span className="sr-only">Back</span>
                  </Button>
                ) : (
                  <SidebarTrigger />
                )
              }
            </div>
            
            {type === 'conversation' ? (
                 isUsersLoading || !otherUser ? (
                    <div className="flex items-center gap-3">
                        <Skeleton className="h-10 w-10 rounded-full" />
                        <div className="space-y-1">
                            <Skeleton className="h-4 w-24" />
                            <Skeleton className="h-3 w-20" />
                        </div>
                    </div>
                 ) : (
                    <>
                        <UserAvatar user={otherUser} />
                        <div className="flex flex-col">
                            <span className="font-semibold">{otherUser.displayName}</span>
                            <span className="text-xs text-muted-foreground">
                                {statusText}
                            </span>
                        </div>
                    </>
                 )
            ) : (
                <>
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted">
                        <span className="text-xl font-bold">#</span>
                    </div>
                     <div className="flex flex-col">
                        <span className="font-semibold">{name}{isArchived && ' (Read-only)'}</span>
                        <span className="text-xs text-muted-foreground">{members?.length} members</span>
                    </div>
                </>
            )}
        </div>

        {type === 'conversation' && !isArchived && (
            <AlertDialog>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                            <MoreVertical />
                            <span className="sr-only">Conversation Actions</span>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        <AlertDialogTrigger asChild>
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive">
                                <Trash2 className="mr-2 h-4 w-4" />
                                <span>Delete Chat</span>
                            </DropdownMenuItem>
                        </AlertDialogTrigger>
                    </DropdownMenuContent>
                </DropdownMenu>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This action will remove the conversation from your chat list. The other participant will still be able to see it. This cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDeleteConversation} className="bg-destructive hover:bg-destructive/90">Delete Chat</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        )}

        {type === 'group' && !isArchived && (
            <>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon">
                            <MoreVertical />
                            <span className="sr-only">Group Actions</span>
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                        {isGroupOwner && (
                          <>
                            <DropdownMenuItem onClick={() => setIsManageMembersOpen(true)}>
                                <UserPlus className="mr-2 h-4 w-4" />
                                <span>Manage Members</span>
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                             <AlertDialog>
                                <AlertDialogTrigger asChild>
                                    <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="text-destructive">
                                        <Trash2 className="mr-2 h-4 w-4" />
                                        <span>Delete Group</span>
                                    </DropdownMenuItem>
                                </AlertDialogTrigger>
                                <AlertDialogContent>
                                    <AlertDialogHeader>
                                        <AlertDialogTitle>Are you sure you want to delete this group?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                            This will make the group read-only for all members. You won't be able to send messages or add/remove members. This action cannot be undone.
                                        </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={handleDeleteGroup} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                                    </AlertDialogFooter>
                                </AlertDialogContent>
                            </AlertDialog>
                          </>
                        )}
                        <DropdownMenuItem onClick={handleLeaveGroup} className="text-destructive">
                            <LogOut className="mr-2 h-4 w-4" />
                            <span>Leave Group</span>
                        </DropdownMenuItem>
                    </DropdownMenuContent>
                </DropdownMenu>
                {isGroupOwner && (
                    <ManageMembersDialog
                        isOpen={isManageMembersOpen}
                        onOpenChange={setIsManageMembersOpen}
                        groupId={chatId}
                        currentMembers={members || []}
                    />
                )}
            </>
        )}
    </header>
  );
}
