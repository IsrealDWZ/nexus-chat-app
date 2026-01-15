'use client';

import React, { createContext, useState, useEffect } from 'react';
import type { User } from 'firebase/auth';
import { onAuthStateChanged } from 'firebase/auth';
import { useAuth, useFirestore } from '@/firebase';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { usePathname, useRouter } from 'next/navigation';
import type { AuthContextType } from '@/hooks/use-auth';

function LoadingScreen() {
    return (
        <div className="flex items-center justify-center h-screen bg-background">
            <div className="flex flex-col items-center gap-4">
                <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="48"
                    height="48"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-primary animate-pulse"
                >
                    <path d="M12 22a10 10 0 0 0 10-10h-2a8 8 0 0 1-8 8v2z"></path>
                    <path d="M22 12a10 10 0 0 0-10-10V0a12 12 0 0 1 12 12h-2z"></path>
                    <path d="M10 12a2 2 0 1 0-4 0 2 2 0 0 0 4 0z"></path>
                    <path d="M12 2a10 10 0 0 0-10 10H0A12 12 0 0 1 12 0v2z"></path>
                </svg>
                <p className="text-muted-foreground">Initializing Nexus Chat...</p>
            </div>
      </div>
    );
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const publicRoutes = ['/login', '/signup'];

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  const auth = useAuth();
  const firestore = useFirestore();

  useEffect(() => {
    if (!auth) return;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [auth]);

  useEffect(() => {
    if (loading) return;

    const isPublicRoute = publicRoutes.includes(pathname);

    if (!user && !isPublicRoute) {
      router.push('/login');
    } else if (user && isPublicRoute) {
      router.push('/');
    }
  }, [user, loading, pathname, router]);
  
  useEffect(() => {
    if (!user || !firestore) return;
  
    // Capture the UID for the cleanup function to use.
    const userUid = user.uid;
  
    // Set user online on login
    const userDocRef = doc(firestore, 'users', userUid);
    setDoc(userDocRef, { isOnline: true }, { merge: true });
  
    // Function to mark user as offline
    const goOffline = () => {
      setDoc(userDocRef, {
        isOnline: false,
        lastSeen: serverTimestamp(),
      }, { merge: true });
    };
  
    // Set user offline on closing the tab/browser
    const handleBeforeUnload = () => {
      if (auth.currentUser?.uid === userUid) {
        goOffline();
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
  
    // This cleanup function will run when the user logs out or the component unmounts.
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      
      // Check if the currently signed-in user (if any) matches the user from this effect's scope.
      // This is a safeguard for when the component unmounts for reasons other than logout.
      // On explicit logout, this will set the correct user offline.
      if (auth.currentUser && auth.currentUser.uid === userUid) {
        goOffline();
      } else if (!auth.currentUser) {
        // This case handles explicit sign-out where auth.currentUser is already null.
        goOffline();
      }
    };
  }, [user, auth, firestore]);


  const isPublicRoute = publicRoutes.includes(pathname);
  if (loading || (!user && !isPublicRoute) || (user && isPublicRoute)) {
    return <LoadingScreen />;
  }

  return (
    <AuthContext.Provider value={{ user, loading }}>
      {children}
    </AuthContext.Provider>
  );
}
