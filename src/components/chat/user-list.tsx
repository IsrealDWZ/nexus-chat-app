'use client';

import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { useCollection, useFirestore, useUser, useMemoFirebase } from '@/firebase';
import { collection, query, where, doc, getDoc, setDoc, serverTimestamp, addDoc } from 'firebase/firestore';
import { SidebarMenu, SidebarMenuItem, SidebarMenuButton, SidebarMenuSkeleton, useSidebar } from '@/components/ui/sidebar';
import UserAvatar from '@/components/user-avatar';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '../ui/scroll-area';
import { Checkbox } from '../ui/checkbox';
import { Label } from '../ui/label';
import { Plus, Search } from 'lucide-react';

interface UserListProps {
  onChatSelect: (id: string, type: 'conversation' | 'group') => void;
}

export default function UserList({ onChatSelect }: UserListProps) {
  const { user: currentUser } = useUser();
  const firestore = useFirestore();
  const { toast } = useToast();
  const { setOpenMobile } = useSidebar();
  const [isCreatingGroup, setIsCreatingGroup] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const usersQuery = useMemoFirebase(() => {
    if (!currentUser?.uid || !firestore) return null;
    return query(collection(firestore, 'users'), where('uid', '!=', currentUser.uid));
  }, [currentUser?.uid, firestore]);

  const { data: users, isLoading } = useCollection<User>(usersQuery);

  const filteredUsers = useMemo(() => {
    if (!users) return [];
    if (!searchQuery) return []; // Only show users when searching
    return users.filter(user => 
      user.displayName?.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [users, searchQuery]);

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
      setOpenMobile(false);
      setSearchQuery(''); // Clear search after selection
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
    if (selectedMembers.length === 0) {
      toast({
        variant: 'destructive',
        title: 'No members selected',
        description: 'Please select at least one member for the group.'
      });
      return;
    }

    const newGroup = {
      name: groupName.trim(),
      ownerId: currentUser.uid,
      members: [currentUser.uid, ...selectedMembers],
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
      setSelectedMembers([]);
      onChatSelect(newGroupRef.id, 'group');
      setOpenMobile(false);
    } catch (error: any) {
       toast({
            variant: 'destructive',
            title: 'Error creating group',
            description: error.message
        })
    }
  };
  
  const handleMemberSelection = (uid: string) => {
    setSelectedMembers(prev => 
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  };

  return (
    <>
      <div className="p-2 space-y-2">
          <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input 
                  type="search"
                  placeholder="Find users..."
                  className="pl-8"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
              />
          </div>
          <Button variant="outline" className="w-full" onClick={() => setIsCreatingGroup(true)}>
            <Plus className="mr-2 h-4 w-4" />
            New Group
          </Button>
      </div>

      <SidebarMenu>
        {isLoading && searchQuery && (
           <div className="p-2 space-y-2 mt-4">
              <SidebarMenuSkeleton />
           </div>
        )}
        {searchQuery && filteredUsers.length === 0 && !isLoading && (
          <p className="p-2 text-center text-sm text-muted-foreground">No users found.</p>
        )}
        {filteredUsers.map(user => (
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
                      Enter a name and select members for your new group.
                  </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateGroup} className="space-y-4">
                  <Input 
                      placeholder="Group Name"
                      value={groupName}
                      onChange={(e) => setGroupName(e.target.value)}
                  />
                  <h3 className="text-sm font-medium">Select Members</h3>
                  <ScrollArea className="h-40">
                    <div className="space-y-2">
                      {users && users.map(user => (
                        <div key={user.uid} className="flex items-center space-x-2">
                          <Checkbox 
                            id={`member-${user.uid}`}
                            onCheckedChange={() => handleMemberSelection(user.uid)}
                            checked={selectedMembers.includes(user.uid)}
                          />
                          <Label htmlFor={`member-${user.uid}`} className="w-full flex items-center gap-2 cursor-pointer">
                            <UserAvatar user={user} className="h-6 w-6" />
                            {user.displayName}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                  <Button type="submit" className="w-full" disabled={!groupName.trim() || selectedMembers.length === 0}>Create Group</Button>
              </form>
          </DialogContent>
      </Dialog>
    </>
  );
}
