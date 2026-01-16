'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  signInWithEmailAndPassword,
  signInWithRedirect,
  GoogleAuthProvider,
  getRedirectResult,
  type User,
} from 'firebase/auth';
import { useAuth, useFirestore } from '@/firebase';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { ensureKeyPair } from '@/lib/crypto';

const formSchema = z.object({
  email: z.string().email({ message: 'Please enter a valid email.' }),
  password: z.string().min(1, { message: 'Password is required.' }),
});

// This function creates a user profile ONLY if one doesn't already exist.
// It's critical for the Google Redirect flow to ensure new users get a profile doc.
const syncUserProfileOnLogin = async (user: User, firestore: any) => {
  if (!user || !firestore) return;
  const userDocRef = doc(firestore, 'users', user.uid);
  try {
    const userDoc = await getDoc(userDocRef);
    if (!userDoc.exists()) {
      // User is new, create the document with all info from Google/Auth
      await setDoc(userDocRef, {
        uid: user.uid,
        displayName: user.displayName,
        email: user.email,
        photoURL: user.photoURL,
        isOnline: true,
        createdAt: serverTimestamp(),
        lastSeen: serverTimestamp(),
        unreadCounts: {},
      });
      // Also ensure keypair is created for new users
      await ensureKeyPair(user, firestore);
    }
    // If user already exists, we do nothing here.
    // The AuthProvider's own sync will handle updating the `isOnline` status.
  } catch (error) {
    console.error("Error creating user profile on login:", error);
    // This is a critical error but we'll let the user proceed.
    // The AuthProvider might recover this, or they'll have a degraded experience.
  }
};


export default function LoginPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(true); // Start true to handle redirect
  const auth = useAuth();
  const firestore = useFirestore();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  useEffect(() => {
    if (!auth || !firestore) return;

    const processRedirect = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result) {
          // A user has signed in via redirect.
          // Create their profile if they are new, then redirect.
          await syncUserProfileOnLogin(result.user, firestore);
          router.push('/');
        } else {
          // No redirect in progress, so we're not loading for Google.
          setIsGoogleLoading(false);
        }
      } catch (error: any) {
        toast({
          variant: 'destructive',
          title: 'Google Sign-In Failed',
          description: error.message,
        });
        setIsGoogleLoading(false);
      }
    };
    processRedirect();
  }, [auth, firestore, router, toast]);

  const onSubmit = async (values: z.infer<typeof formSchema>) => {
    setIsLoading(true);
    try {
      await signInWithEmailAndPassword(auth, values.email, values.password);
      // On success, redirect. AuthProvider will handle the 'isOnline' update.
      router.push('/');
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Login Failed',
        description: error.message,
      });
      setIsLoading(false); // Only set to false on error
    }
  };

  const handleGoogleSignIn = async () => {
    setIsGoogleLoading(true);
    const provider = new GoogleAuthProvider();
    try {
      await signInWithRedirect(auth, provider);
      // The page will redirect, so no further code here will execute.
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Google Sign-In Failed',
        description: error.message,
      });
      setIsGoogleLoading(false);
    }
  };


  return (
    <main className="flex items-center justify-center min-h-screen bg-background p-4">
      <Card className="w-full max-w-sm shadow-2xl">
        <CardHeader>
          <CardTitle className="text-2xl font-headline text-center">Login to Nexus Chat</CardTitle>
          <CardDescription className="text-center">Enter your credentials to access your account.</CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input placeholder="name@example.com" {...field} disabled={isLoading || isGoogleLoading} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Password</FormLabel>
                    <FormControl>
                      <Input type="password" placeholder="••••••••" {...field} disabled={isLoading || isGoogleLoading}/>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" className="w-full" disabled={isLoading || isGoogleLoading}>
                {isLoading ? 'Signing In...' : 'Sign In'}
              </Button>
            </form>
          </Form>
          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">Or continue with</span>
            </div>
          </div>
          <Button variant="outline" className="w-full" onClick={handleGoogleSignIn} disabled={isLoading || isGoogleLoading}>
             {isGoogleLoading ? 'Redirecting...' : (
                <>
                    <svg className="mr-2 h-4 w-4" aria-hidden="true" focusable="false" role="img" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 488 512">
                        <path fill="currentColor" d="M488 261.8C488 403.3 381.5 512 244 512 111.3 512 0 398.7 0 256S111.3 0 244 0c73 0 135.3 28.5 182.2 73.8l-67.6 66.2C324.3 102.3 287.4 83 244 83 157.5 83 86.8 154.4 86.8 240.5s70.7 157.5 157.2 157.5c60.3 0 100.2-25.2 122.2-46.8 17-17 29.5-42.3 33.8-74.5h-156V261.8h245.9c1.3 14.7 2.1 29.8 2.1 45.9z"></path>
                    </svg>
                    Google
                </>
             )}
          </Button>
          <div className="mt-4 text-center text-sm">
            Don&apos;t have an account?{' '}
            <Link href="/signup" className="underline text-primary hover:text-secondary">
              Sign up
            </Link>
          </div>
        </CardContent>
      </Card>
    </main>
  );
}
