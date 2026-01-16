'use client';

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PlaceHolderImages } from '@/lib/placeholder-images';

// Extend the User type to include our custom isOnline property
interface CustomUser {
  uid: string;
  displayName?: string | null;
  photoURL?: string | null;
  email?: string | null;
  isOnline?: boolean;
}

interface UserAvatarProps {
  user: Partial<CustomUser>;
  className?: string;
}

export default function UserAvatar({ user, className }: UserAvatarProps) {
  const getInitials = (name: string | null | undefined) => {
    if (!name) return 'U';
    const names = name.split(' ');
    const initials = names.map(n => n[0]).join('');
    return initials.toUpperCase().slice(0, 2);
  };
  
  const defaultAvatar = PlaceHolderImages.find(img => img.id === 'default-avatar');
  const avatarUrl = user.photoURL || defaultAvatar?.imageUrl || '';
  const avatarHint = user.photoURL ? '' : defaultAvatar?.imageHint || 'avatar person';

  // Backward compatibility: check for old 'status' field as well as new 'isOnline' field.
  const isUserOnline = user.isOnline === true || (user as any).status === 'online';

  return (
    <div className="relative shrink-0">
      <Avatar className={className}>
        <AvatarImage src={avatarUrl} alt={user.displayName || 'User'} data-ai-hint={avatarHint} />
        <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
      </Avatar>
      {isUserOnline && (
        <span className="absolute bottom-0 right-0 block h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-background" />
      )}
    </div>
  );
}
