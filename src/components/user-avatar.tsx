import type { User } from 'firebase/auth';
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { PlaceHolderImages } from '@/lib/placeholder-images';

interface UserAvatarProps {
  user: Partial<User>;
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

  return (
    <div className="relative shrink-0">
      <Avatar className={className}>
        <AvatarImage src={avatarUrl} alt={user.displayName || 'User'} data-ai-hint={avatarHint} />
        <AvatarFallback>{getInitials(user.displayName)}</AvatarFallback>
      </Avatar>
      {/* Real-time Presence Indicator - Note: this won't reflect the user's actual status prop for now */}
      <span className="absolute bottom-0 right-0 block h-2.5 w-2.5 rounded-full bg-green-500 ring-2 ring-background" />
    </div>
  );
}
