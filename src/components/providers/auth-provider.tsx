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

    // --- Purely Client-Side Presence Management ---
    const userDocRef = doc(firestore, 'users', user.uid);

    // Set user online on login
    setDoc(userDocRef, {
      isOnline: true,
      lastSeen: serverTimestamp(),
    }, { merge: true });

    // Set user offline on closing the tab/browser
    const handleBeforeUnload = () => {
      // Note: This is a synchronous operation. We can't use async/await.
      // Firestore's offline capabilities will queue this write.
      if (auth.currentUser) {
        setDoc(doc(firestore, 'users', auth.currentUser.uid), {
            isOnline: false,
            lastSeen: serverTimestamp(),
        }, { merge: true });
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);

    // This cleanup function will run on component unmount (e.g., user logs out)
    return () => {
        window.removeEventListener('beforeunload', handleBeforeUnload);
        // Set user offline on explicit logout
        if (auth.currentUser) {
             setDoc(userDocRef, {
                isOnline: false,
                lastSeen: serverTimestamp(),
            }, { merge: true });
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
