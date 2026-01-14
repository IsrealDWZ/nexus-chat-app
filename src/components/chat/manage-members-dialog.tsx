'use client';

import { useState, useMemo } from 'react';
import type { User } from 'firebase/auth';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import UserAvatar from '@/components/user-avatar';
import { useCollection } from '@/lib/firebase/hooks/use-collection';
import { collection, query, where, doc, updateDoc, arrayUnion, arrayRemove } from 'firebase/firestore';
import { firestore } from '@/lib/firebase/client';
import { useToast } from '@/hooks/use-toast';

interface ManageMembersDialogProps {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    groupId: string;
    currentMembers: string[];
}

export default function ManageMembersDialog({ isOpen, onOpenChange, groupId, currentMembers }: ManageMembersDialogProps) {
    const { toast } = useToast();
    
    // Fetch all users to display in the member list
    const allUsersQuery = useMemo(() => query(collection(firestore, 'users')), []);
    const { data: allUsers, isLoading: usersLoading } = useCollection<User>(allUsersQuery);

    // State to track who is selected to be added/removed
    const [selectedMembers, setSelectedMembers] = useState<string[]>(currentMembers);

    const handleMemberSelectionChange = (uid: string, isSelected: boolean) => {
        if (isSelected) {
            setSelectedMembers(prev => [...prev, uid]);
        } else {
            setSelectedMembers(prev => prev.filter(id => id !== uid));
        }
    };
    
    const handleSaveChanges = async () => {
        const membersToAdd = selectedMembers.filter(uid => !currentMembers.includes(uid));
        const membersToRemove = currentMembers.filter(uid => !selectedMembers.includes(uid));

        const groupRef = doc(firestore, 'groups', groupId);

        try {
            // Firestore transactions would be better for complex updates, but this is fine for now.
            if (membersToAdd.length > 0) {
                await updateDoc(groupRef, {
                    members: arrayUnion(...membersToAdd)
                });
            }
            if (membersToRemove.length > 0) {
                 await updateDoc(groupRef, {
                    members: arrayRemove(...membersToRemove)
                });
            }

            toast({
                title: 'Members updated successfully!',
            });
            onOpenChange(false);
        } catch (error: any) {
            toast({
                variant: 'destructive',
                title: 'Error updating members',
                description: error.message,
            });
        }
    };


    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Manage Group Members</DialogTitle>
                    <DialogDescription>
                        Add or remove members from this group.
                    </DialogDescription>
                </DialogHeader>
                <ScrollArea className="h-64">
                    <div className="space-y-2">
                        {usersLoading ? (
                            <p>Loading users...</p>
                        ) : (
                            allUsers?.map(user => (
                                <div key={user.uid} className="flex items-center space-x-2">
                                    <Checkbox
                                        id={`manage-${user.uid}`}
                                        checked={selectedMembers.includes(user.uid)}
                                        onCheckedChange={(checked) => handleMemberSelectionChange(user.uid, !!checked)}
                                    />
                                    <Label htmlFor={`manage-${user.uid}`} className="w-full flex items-center gap-2 cursor-pointer">
                                        <UserAvatar user={user} className="h-8 w-8" />
                                        <span>{user.displayName}</span>
                                    </Label>
                                </div>
                            ))
                        )}
                    </div>
                </ScrollArea>
                <Button onClick={handleSaveChanges}>Save Changes</Button>
            </DialogContent>
        </Dialog>
    )
}
