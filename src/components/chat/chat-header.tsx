'use client';

import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { useAuth } from '@/hooks/use-auth';
import { useCollection } from '@/lib/firebase/hooks/use-collection';
import { collection, query, where, doc, updateDoc, arrayRemove, arrayUnion } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';
import { SidebarTrigger } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';
import { Skeleton } from '../ui/skeleton';
import { Button } from '../ui/button';
import { MoreVertical, UserPlus, LogOut } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator } from '../ui/dropdown-menu';
import ManageMembersDialog from './manage-members-dialog';
import { useToast } from '@/hooks/use-toast';

interface ChatHeaderProps {
  type: 'conversation' | 'group';
  chatId: string;
  members?: string[];
  name?: string;
  ownerId?: string;
}

export default function ChatHeader({ type, chatId, members, name, ownerId }: ChatHeaderProps) {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [isManageMembersOpen, setIsManageMembersOpen] = useState(false);

  const otherMemberId = useMemo(() => {
    if (type !== 'conversation' || !members || !currentUser) return null;
    return members.find(uid => uid !== currentUser.uid);
  }, [type, members, currentUser]);

  const usersRef = collection(firestore, 'users');
  const otherUserQuery = useMemo(() => {
    if (!otherMemberId) return null;
    return query(usersRef, where('uid', '==', otherMemberId));
  }, [otherMemberId]);

  const { data: otherUserData, isLoading: isUserLoading } = useCollection<User>(otherUserQuery);
  const otherUser = otherUserData?.[0];

  const isGroupOwner = useMemo(() => {
    return type === 'group' && currentUser?.uid === ownerId;
  }, [type, currentUser, ownerId]);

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
        // Optional: Add logic to redirect the user away from the chat
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Error leaving group',
            description: error.message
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
                <SidebarTrigger />
            </div>
            
            {type === 'conversation' ? (
                 isUserLoading || !otherUser ? (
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
                                {otherUser.isOnline ? 'Online' : `Last seen ${new Date(otherUser.lastSeen).toLocaleTimeString()}`}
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
                        <span className="font-semibold">{name}</span>
                        <span className="text-xs text-muted-foreground">{members?.length} members</span>
                    </div>
                </>
            )}
        </div>

        {type === 'group' && (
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
                            <DropdownMenuItem onClick={() => setIsManageMembersOpen(true)}>
                                <UserPlus className="mr-2 h-4 w-4" />
                                <span>Manage Members</span>
                            </DropdownMenuItem>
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
