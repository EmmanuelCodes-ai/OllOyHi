import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { account } from '../lib/appwrite';

// Required for web browser to close correctly on some platforms
WebBrowser.maybeCompleteAuthSession();

export function useOAuth() {
    const [loadingProvider, setLoadingProvider] = useState<string | null>(null);

    const signInWithProvider = async (provider: string) => {
        try {
            setLoadingProvider(provider);

            // Get a deep link to our app for the redirect
            const returnUrl = makeRedirectUri();
            console.log('Generated Appwrite Redirect URI:', returnUrl);

            // Appwrite's OAuth flow
            await account.createOAuth2Session(
                provider as any, // Cast to any to avoid strict provider enum issues if needed
                returnUrl,
                returnUrl
            );

        } catch (err: any) {
            console.error('Appwrite OAuth Error:', err);
            throw err; // Re-throw to let the caller handle UI
        } finally {
            setLoadingProvider(null);
        }
    };

    return {
        signInWithProvider,
        loadingProvider
    };
}
