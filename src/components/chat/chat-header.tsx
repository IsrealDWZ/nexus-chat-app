'use client';

import { useMemo } from 'react';
import type { User } from 'firebase/auth';
import { useAuth } from '@/hooks/use-auth';
import { useCollection } from '@/lib/firebase/hooks/use-collection';
import { collection, query, where } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';
import { SidebarTrigger } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';
import { Skeleton } from '../ui/skeleton';

interface ChatHeaderProps {
  type: 'conversation' | 'group';
  chatId: string;
  members?: string[];
  name?: string;
}

export default function ChatHeader({ type, chatId, members, name }: ChatHeaderProps) {
  const { user: currentUser } = useAuth();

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
    <header className="flex h-16 shrink-0 items-center justify-start gap-3 border-b p-4">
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
    </header>
  );
}
