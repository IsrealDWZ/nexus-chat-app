'use client';

import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarFooter,
  SidebarTrigger,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSkeleton,
  SidebarInset,
} from '@/components/ui/sidebar';
import { signOut } from 'firebase/auth';
import { auth } from '@/lib/firebase/client';
import { useAuth } from '@/hooks/use-auth';
import UserAvatar from '@/components/user-avatar';
import { LogOut, MessageSquare, Users } from 'lucide-react';
import { Button } from './ui/button';
import { useRouter } from 'next/navigation';

export default function ChatLayout() {
  const { user } = useAuth();
  const router = useRouter();

  const handleSignOut = async () => {
    await signOut(auth);
    router.push('/login');
  };

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex items-center gap-3">
             {user && <UserAvatar user={user} />}
             <div className="flex flex-col overflow-hidden">
                <span className="font-semibold text-sm truncate">{user?.displayName ?? 'User'}</span>
                <span className="text-xs text-muted-foreground truncate">{user?.email}</span>
             </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
            <SidebarMenu>
                <SidebarMenuItem>
                    <SidebarMenuButton isActive>
                        <MessageSquare />
                        Chats
                    </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                    <SidebarMenuButton>
                        <Users />
                        Contacts
                    </SidebarMenuButton>
                </SidebarMenuItem>
            </SidebarMenu>

             {/* Placeholder for chat list */}
             <div className="p-2 space-y-2 mt-4">
                <SidebarMenuSkeleton showIcon />
                <SidebarMenuSkeleton showIcon />
                <SidebarMenuSkeleton showIcon />
             </div>

        </SidebarContent>
        <SidebarFooter>
            <Button variant="ghost" className="w-full justify-start gap-2" onClick={handleSignOut}>
                <LogOut size={16} />
                Sign Out
            </Button>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <div className="flex flex-col h-screen">
            <header className="flex items-center h-16 shrink-0 justify-start p-4 border-b md:justify-between">
                <div className="flex items-center gap-2 md:hidden">
                    <SidebarTrigger />
                </div>
                 <div className="flex items-center gap-3">
                    {/* This can be a user profile of the person you are chatting with */}
                 </div>
            </header>
            <main className="flex-1 flex items-center justify-center bg-background/70 text-muted-foreground">
                <div className='text-center'>
                    <MessageSquare className='mx-auto h-12 w-12 text-gray-400' />
                    <h3 className='mt-2 text-sm font-medium text-foreground'>No chat selected</h3>
                    <p className='mt-1 text-sm text-muted-foreground'>Select a chat from the sidebar to start messaging.</p>
                </div>
            </main>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
