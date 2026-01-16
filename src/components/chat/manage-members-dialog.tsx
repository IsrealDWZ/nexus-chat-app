'use client';

import { useState, useMemo } from 'react';
import type { UserProfile } from '@/lib/types';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import UserAvatar from '@/components/user-avatar';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection, query, doc, runTransaction } from 'firebase/firestore';
import { useToast } from '@/hooks/use-toast';

interface ManageMembersDialogProps {
    isOpen: boolean;
    onOpenChange: (isOpen: boolean) => void;
    groupId: string;
    currentMembers: string[];
}

export default function ManageMembersDialog({ isOpen, onOpenChange, groupId, currentMembers }: ManageMembersDialogProps) {
    const { toast } = useToast();
    const firestore = useFirestore();
    
    const allUsersQuery = useMemoFirebase(() => query(collection(firestore, 'users')), [firestore]);
    const { data: allUsers, isLoading: usersLoading } = useCollection<UserProfile>(allUsersQuery);

    const [selectedMembers, setSelectedMembers] = useState<string[]>(currentMembers);

    const handleMemberSelectionChange = (uid: string, isSelected: boolean) => {
        if (isSelected) {
            setSelectedMembers(prev => [...prev, uid]);
        } else {
            setSelectedMembers(prev => prev.filter(id => id !== uid));
        }
    };
    
    const handleSaveChanges = async () => {
        const groupRef = doc(firestore, 'groups', groupId);

        try {
            await runTransaction(firestore, async (transaction) => {
                const groupDoc = await transaction.get(groupRef);
                if (!groupDoc.exists()) {
                    throw "Group does not exist!";
                }

                // Start with the existing members from the document
                const existingMembers: string[] = groupDoc.data().members || [];
                
                // Create a Set for efficient lookup
                const newMembersSet = new Set(existingMembers);

                // Add newly selected members
                selectedMembers.forEach(uid => newMembersSet.add(uid));
                
                // Determine who was removed
                const membersToRemove = currentMembers.filter(uid => !selectedMembers.includes(uid));
                membersToRemove.forEach(uid => newMembersSet.delete(uid));
                
                const finalMembers = Array.from(newMembersSet);

                transaction.update(groupRef, { members: finalMembers });
            });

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
                                <div key={user.id} className="flex items-center space-x-2">
                                    <Checkbox
                                        id={`manage-${user.id}`}
                                        checked={selectedMembers.includes(user.id)}
                                        onCheckedChange={(checked) => handleMemberSelectionChange(user.id, !!checked)}
                                    />
                                    <Label htmlFor={`manage-${user.id}`} className="w-full flex items-center gap-2 cursor-pointer">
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
