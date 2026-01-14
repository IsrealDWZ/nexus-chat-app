'use client';

import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { useAuth } from '@/hooks/use-auth';
import { useCollection } from '@/lib/firebase/hooks/use-collection';
import { collection, query, where, doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarMenuSkeleton } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

interface UserListProps {
  onChatSelect: (id: string, type: 'conversation') => void;
}

export default function UserList({ onChatSelect }: UserListProps) {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [groupName, setGroupName] = useState('');

  const usersQuery = useMemo(() => {
    if (!currentUser) return null;
    // Query all users except the current user
    return query(collection(firestore, 'users'), where('uid', '!=', currentUser.uid));
  }, [currentUser]);

  const { data: users, isLoading } = useCollection<User>(usersQuery);

  const getConversationId = (uid1: string, uid2: string): string => {
    return uid1 < uid2 ? `${uid1}_${uid2}` : `${uid2}_${uid1}`;
  };

  const handleUserSelect = async (selectedUser: User) => {
    if (!currentUser) return;

    const conversationId = getConversationId(currentUser.uid, selectedUser.uid);
    const conversationRef = doc(firestore, 'conversations', conversationId);

    try {
      const docSnap = await getDoc(conversationRef);
      if (!docSnap.exists()) {
        await setDoc(conversationRef, {
          members: [currentUser.uid, selectedUser.uid],
          updatedAt: serverTimestamp(),
          lastMessage: 'Conversation started',
        });
      }
      onChatSelect(conversationId, 'conversation');
    } catch (error: any) {
        toast({
            variant: 'destructive',
            title: 'Error starting conversation',
            description: error.message
        })
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim() || !currentUser) return;

    // This is a simplified group creation. In a real app, you'd have a multi-select for members.
    // For now, we'll create a group with just the current user.
    const newGroup = {
      name: groupName.trim(),
      ownerId: currentUser.uid,
      members: [currentUser.uid],
      createdAt: serverTimestamp(),
    };

    try {
      const groupCollection = collection(firestore, 'groups');
      const newGroupRef = await addDoc(groupCollection, newGroup);
      toast({
        title: 'Group Created!',
        description: `Group "${groupName.trim()}" has been created.`,
      });
      setIsCreatingGroup(false);
      setGroupName('');
      onChatSelect(newGroupRef.id, 'group');
    } catch (error: any) {
       toast({
            variant: 'destructive',
            title: 'Error creating group',
            description: error.message
        })
    }
  };


  if (isLoading) {
    return (
      <div className="p-2 space-y-2 mt-4">
        <SidebarMenuSkeleton />
        <SidebarMenuSkeleton />
      </div>
    );
  }

  return (
    <>
    <div className="p-2">
        <Button className="w-full" onClick={() => setIsCreatingGroup(true)}>Create New Group</Button>
    </div>
    <SidebarMenu>
      {users && users.map(user => (
        <SidebarMenuItem key={user.uid}>
          <SidebarMenuButton
            onClick={() => handleUserSelect(user)}
            className="h-auto py-2"
          >
            <div className="flex w-full items-center gap-3">
              <UserAvatar user={user} className="h-8 w-8" />
              <div className="flex flex-col overflow-hidden">
                <span className="truncate font-medium">{user.displayName}</span>
              </div>
            </div>
          </SidebarMenuButton>
        </SidebarMenuItem>
      ))}
    </SidebarMenu>

    <Dialog open={isCreatingGroup} onOpenChange={setIsCreatingGroup}>
        <DialogContent>
            <DialogHeader>
                <DialogTitle>Create a new group</DialogTitle>
                <DialogDescription>
                    Enter a name for your new group chat. You will be the owner.
                </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateGroup} className="space-y-4">
                <Input 
                    placeholder="Group Name"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                />
                <Button type="submit" className="w-full" disabled={!groupName.trim()}>Create Group</Button>
            </form>
        </DialogContent>
    </Dialog>

    </>
  );
}
