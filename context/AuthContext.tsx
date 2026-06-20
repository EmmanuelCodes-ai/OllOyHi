import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { ID, OAuthProvider, Query } from 'react-native-appwrite';
import { APPWRITE_CONFIG } from '../constants/AppwriteConfig';
import { account, avatars, client, databases } from '../lib/appwrite';

WebBrowser.maybeCompleteAuthSession();

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const PROFILES_COLLECTION_ID = APPWRITE_CONFIG.COLLECTIONS.PROFILES;
const XP_CONFIG_COLLECTION_ID = 'xp_config';

export type Profile = {
    id: string;
    username: string | null;
    full_name: string | null;
    avatar_url: string | null;
    xp: number;
    points: number; // kept for legacy compatibility
    bio: string | null;
    phone_number: string | null;
    location: string | null;
    gender: string | null;
    email: string | null;
    role: string;
    friend_count: number;
    post_count: number;
    created_at?: string; // legacy/optional
    last_seen_at: string | null;
    deletion_scheduled_at?: string | null;
    $id?: string;
    $createdAt?: string;
    $updatedAt?: string;
    warning_count?: number;
    suspended_until?: string | null;
};

// The 7 ranks in order (index matches rank_index in xp_config)
export const RANKS = ['Novice', 'Explorer', 'Contributor', 'Influencer', 'Elite', 'Legend', 'Titan'] as const;
export type RankName = typeof RANKS[number];

// Roman numeral labels for star levels 1–5
export const STAR_LABELS = ['I', 'II', 'III', 'IV', 'V'] as const;
export type StarLabel = typeof STAR_LABELS[number];

// A single cell from the xp_config table
export type XpConfigRow = {
    rank_index: number;
    star_level: number;
    xp_required: number;
};

export type RankDetails = {
    name: RankName;
    rankIndex: number; // 0-6
    stars: number;     // 1-5 (active filled stars shown)
    starLabel: StarLabel; // 'I'..'V'
    color: string;
    minPoints: number; // XP required for current tier
    nextPoints: number | null; // XP required for next tier (null if Titan V)
    xp: number;        // current XP of the user
};

// Color for each rank
const RANK_COLORS: Record<RankName, string> = {
    Novice: '#94a3b8',      // slate
    Explorer: '#22c55e',    // green
    Contributor: '#3b82f6', // blue
    Influencer: '#8b5cf6',  // purple
    Elite: '#f59e0b',       // amber
    Legend: '#ef4444',      // red
    Titan: '#FFD700',       // gold
};

// Flat sorted list of all tiers derived from xp_config rows
// Falls back to hardcoded defaults if config hasn't loaded yet
const DEFAULT_CONFIG: XpConfigRow[] = [
    // Novice
    { rank_index: 0, star_level: 1, xp_required: 0 },
    { rank_index: 0, star_level: 2, xp_required: 50 },
    { rank_index: 0, star_level: 3, xp_required: 100 },
    { rank_index: 0, star_level: 4, xp_required: 150 },
    { rank_index: 0, star_level: 5, xp_required: 200 },
    // Explorer
    { rank_index: 1, star_level: 1, xp_required: 250 },
    { rank_index: 1, star_level: 2, xp_required: 350 },
    { rank_index: 1, star_level: 3, xp_required: 450 },
    { rank_index: 1, star_level: 4, xp_required: 550 },
    { rank_index: 1, star_level: 5, xp_required: 650 },
    // Contributor
    { rank_index: 2, star_level: 1, xp_required: 750 },
    { rank_index: 2, star_level: 2, xp_required: 900 },
    { rank_index: 2, star_level: 3, xp_required: 1050 },
    { rank_index: 2, star_level: 4, xp_required: 1200 },
    { rank_index: 2, star_level: 5, xp_required: 1350 },
    // Influencer
    { rank_index: 3, star_level: 1, xp_required: 1500 },
    { rank_index: 3, star_level: 2, xp_required: 1750 },
    { rank_index: 3, star_level: 3, xp_required: 2000 },
    { rank_index: 3, star_level: 4, xp_required: 2250 },
    { rank_index: 3, star_level: 5, xp_required: 2500 },
    // Elite
    { rank_index: 4, star_level: 1, xp_required: 2750 },
    { rank_index: 4, star_level: 2, xp_required: 3250 },
    { rank_index: 4, star_level: 3, xp_required: 3750 },
    { rank_index: 4, star_level: 4, xp_required: 4250 },
    { rank_index: 4, star_level: 5, xp_required: 4750 },
    // Legend
    { rank_index: 5, star_level: 1, xp_required: 5250 },
    { rank_index: 5, star_level: 2, xp_required: 6250 },
    { rank_index: 5, star_level: 3, xp_required: 7250 },
    { rank_index: 5, star_level: 4, xp_required: 8250 },
    { rank_index: 5, star_level: 5, xp_required: 9250 },
    // Titan
    { rank_index: 6, star_level: 1, xp_required: 10000 },
    { rank_index: 6, star_level: 2, xp_required: 12000 },
    { rank_index: 6, star_level: 3, xp_required: 14000 },
    { rank_index: 6, star_level: 4, xp_required: 16000 },
    { rank_index: 6, star_level: 5, xp_required: 18000 },
];

/**
 * Given a user's XP and the loaded config rows, returns full RankDetails.
 * Config is sorted ascending by xp_required. Falls back to DEFAULT_CONFIG.
 */
export const getRankDetails = (xp: number, config?: XpConfigRow[]): RankDetails => {
    const rows = (config && config.length === 35 ? config : DEFAULT_CONFIG)
        .slice()
        .sort((a, b) => a.xp_required - b.xp_required);

    // Find the highest tier the user qualifies for (XP >= required)
    let tierIndex = 0;
    for (let i = 0; i < rows.length; i++) {
        if (xp >= rows[i].xp_required) {
            tierIndex = i;
        } else {
            // Since it's sorted, we can stop early
            break;
        }
    }

    const currentTier = rows[tierIndex] || rows[0];
    const nextTier = tierIndex < rows.length - 1 ? rows[tierIndex + 1] : null;

    const rankIndex = Math.max(0, Math.min(6, currentTier.rank_index));
    const starLevel = Math.max(1, Math.min(5, currentTier.star_level));
    const rankName = RANKS[rankIndex];

    return {
        name: rankName,
        rankIndex,
        stars: starLevel,
        starLabel: STAR_LABELS[starLevel - 1] || 'I',
        color: RANK_COLORS[rankName] || RANK_COLORS.Novice,
        minPoints: currentTier.xp_required,
        nextPoints: nextTier ? nextTier.xp_required : null,
        xp,
    };
};

type AuthContextType = {
    session: any | null; // Compatibility
    user: any | null;
    profile: Profile | null;
    rank: RankDetails | null;
    xpConfig: XpConfigRow[];
    onlineUsers: any;
    loading: boolean;
    signIn: (email: string, pass: string) => Promise<void>;
    signUp: (email: string, pass: string, username: string, fullName: string) => Promise<string>;
    verifySignUpOtp: (userId: string, secret: string, username: string, fullName: string, email: string, referralCode?: string) => Promise<void>;
    resendSignUpOtp: (userId: string, email: string) => Promise<void>;
    sendPasswordResetOtp: (email: string) => Promise<string>;
    verifyPasswordResetOtp: (userId: string, secret: string, newPass: string) => Promise<void>;
    signInWithOAuth: (provider: OAuthProvider) => Promise<void>;
    signOut: () => Promise<void>;
    refreshProfile: () => Promise<void>;
    updatePassword: (oldPass: string, newPass: string) => Promise<void>;
    updateName: (name: string) => Promise<void>;
    awardXp: (delta: number, reason: string) => Promise<void>;
    updateLastSeen: (userId: string) => Promise<void>;
    scheduleDeletion: () => Promise<void>;
    cancelDeletion: () => Promise<void>;
    issueWarning: (reason: string) => Promise<{ count: number, suspendedUntil: string | null, isNowSuspended: boolean } | undefined>;
    isSuspended: boolean;
};

const AuthContext = createContext<AuthContextType>({
    session: null,
    user: null,
    profile: null,
    rank: null,
    xpConfig: DEFAULT_CONFIG,
    loading: true,
    signIn: async (_email: string, _pass: string) => { },
    signUp: async (_email: string, _pass: string, _username: string, _fullName: string) => { return ''; },
    verifySignUpOtp: async (_userId: string, _secret: string, _username: string, _fullName: string, _email: string, _referralCode?: string) => { },
    resendSignUpOtp: async (_userId: string, _email: string) => { },
    sendPasswordResetOtp: async (_email: string) => { return ''; },
    verifyPasswordResetOtp: async (_userId: string, _secret: string, _newPass: string) => { },
    signInWithOAuth: async (_provider: OAuthProvider) => { },
    signOut: async () => { },
    refreshProfile: async () => { },
    updatePassword: async (_oldPass: string, _newPass: string) => { },
    updateName: async (_name: string) => { },
    awardXp: async (_delta: number, _reason: string) => { },
    onlineUsers: {},
    updateLastSeen: async (_userId: string) => {},
    scheduleDeletion: async () => {},
    cancelDeletion: async () => {},
    issueWarning: async (_reason: string) => undefined,
    isSuspended: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<any | null>(null);
    const [profile, setProfile] = useState<Profile | null>(null);
    const [loading, setLoading] = useState(true);
    const [xpConfig, setXpConfig] = useState<XpConfigRow[]>(DEFAULT_CONFIG);
    const [onlineUsers, setOnlineUsers] = useState<any>({});

    const fetchXpConfig = async () => {
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                XP_CONFIG_COLLECTION_ID,
                [Query.orderAsc('xp_required')]
            );
            if (response.documents.length === 35) {
                setXpConfig(response.documents as unknown as XpConfigRow[]);
            }
        } catch (e) {
            // Fallback to defaults
        }
    };

    const fetchProfile = async (userId: string) => {
        try {
            const response = await databases.getDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                userId
            );
            if (response) {
                const profileData = response as unknown as Profile;
                setProfile(profileData);
                await AsyncStorage.setItem(`profile_${userId}`, JSON.stringify(profileData));
                return profileData;
            }
        } catch (error: any) {
            console.warn('Profile not found for user, attempting auto-creation:', error.message);

            // If the error is 404 (Not Found), try to create it
            if (error.code === 404) {
                try {
                    const currentAccount = await account.get();
                    const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(currentAccount.name)}&background=D4FF31&color=000&size=150`;
                    const newProfile = await databases.createDocument(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        userId,
                        {
                            username: currentAccount.name.toLowerCase().replace(/\s/g, '_'),
                            full_name: currentAccount.name,
                            avatar_url: avatarUrl,
                            xp: 0,
                            role: 'user',
                            email: currentAccount.email,
                            post_count: 0,
                            friend_count: 0,
                            last_seen_at: new Date().toISOString()
                        }
                    );
                    const p = newProfile as unknown as Profile;
                    setProfile(p);
                    return p;
                } catch (createErr) {
                    console.error('Failed to auto-create profile:', createErr);
                    setProfile(null);
                }
            } else {
                setProfile(null);
            }
        }
        return null;
    };

    const memoizedRank = useMemo(() => {
        if (!profile) return null;
        return getRankDetails(profile.xp ?? 0, xpConfig);
    }, [profile?.xp, xpConfig]);

    const memoizedRefreshProfile = useCallback(async () => {
        if (user?.$id) {
            await fetchProfile(user.$id);
        }
    }, [user?.$id]);

    const signIn = useCallback(async (email: string, pass: string) => {
        try {
            await account.deleteSession('current');
        } catch (error) {
            // Ignore if no session exists
        }
        await account.createEmailPasswordSession(email, pass);
        const currentAccount = await account.get();
        setUser(currentAccount);

        // Fetch profile and check suspension status
        const fetchedProfile = await fetchProfile(currentAccount.$id);
        if (fetchedProfile?.suspended_until) {
            const suspDate = new Date(fetchedProfile.suspended_until);
            if (suspDate > new Date()) {
                // Account is suspended — sign out and throw
                await account.deleteSession('current');
                setUser(null);
                setProfile(null);
                const unlockDate = suspDate.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
                throw new Error(`Your account is suspended until ${unlockDate} due to repeated content policy violations.`);
            }
        }
    }, []);

    const signUp = useCallback(async (email: string, pass: string, username: string, fullName: string): Promise<string> => {
        try {
            await account.deleteSession('current');
        } catch (error) {
            // Ignore if no session exists
        }
        const newAccount = await account.create(ID.unique(), email, pass, fullName);
        console.log('[SignUp] Account created:', newAccount.$id, '— sending OTP to:', email);
        try {
            const tokenResult = await account.createEmailToken(newAccount.$id, email);
            console.log('[SignUp] OTP email sent successfully:', tokenResult);
        } catch (tokenErr: any) {
            console.error('[SignUp] FAILED to send OTP email:', tokenErr.message, tokenErr.code);
            throw new Error('Account created but failed to send verification email: ' + tokenErr.message);
        }
        return newAccount.$id;
    }, []);

    const verifySignUpOtp = useCallback(async (userId: string, secret: string, username: string, fullName: string, email: string, referralCode?: string) => {
        await account.createSession(userId, secret);
        const currentAccount = await account.get();

        const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(fullName)}&background=D4FF31&color=000&size=150`;

        // Generate a unique referral code like ASKS11 (4 letters + 2 digits)
        const generateReferralCode = () => {
            const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I/O to avoid confusion
            const digits = '0123456789';
            let code = '';
            for (let i = 0; i < 4; i++) code += letters[Math.floor(Math.random() * letters.length)];
            for (let i = 0; i < 2; i++) code += digits[Math.floor(Math.random() * digits.length)];
            return code;
        };
        const myReferralCode = generateReferralCode();

        // Validate referral code if provided
        let referredByUserId: string | null = null;
        if (referralCode && referralCode.trim().length > 0) {
            try {
                const referrerDocs = await databases.listDocuments(
                    DATABASE_ID,
                    PROFILES_COLLECTION_ID,
                    [Query.equal('referral_code', referralCode.trim().toUpperCase())]
                );
                if (referrerDocs.documents.length > 0) {
                    referredByUserId = referralCode.trim().toUpperCase();
                    // Award the referrer 50 XP bonus
                    const referrerDoc = referrerDocs.documents[0];
                    await databases.updateDocument(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        referrerDoc.$id,
                        { xp: (referrerDoc.xp || 0) + 50 }
                    );
                }
            } catch (e) {
                console.warn('[Referral] Could not validate referral code:', e);
            }
        }

        const profileData: Record<string, any> = {
            username,
            full_name: fullName,
            avatar_url: avatarUrl,
            xp: referredByUserId ? 25 : 0, // new user gets 25 XP if they used a referral
            role: 'user',
            email: email,
            last_seen_at: new Date().toISOString(),
            referral_code: myReferralCode,
        };
        if (referredByUserId) profileData.referred_by = referredByUserId;

        const newProfile = await databases.createDocument(
            DATABASE_ID,
            PROFILES_COLLECTION_ID,
            userId,
            profileData
        );

        setUser(currentAccount);
        setProfile(newProfile as unknown as Profile);
    }, []);

    const resendSignUpOtp = useCallback(async (userId: string, email: string) => {
        await account.createEmailToken(userId, email);
    }, []);

    const sendPasswordResetOtp = useCallback(async (email: string): Promise<string> => {
        const userDocs = await databases.listDocuments(
            DATABASE_ID,
            PROFILES_COLLECTION_ID,
            [Query.equal('email', email.toLowerCase())]
        );
        if (userDocs.documents.length === 0) {
            throw new Error('No account found with that email.');
        }
        const userId = userDocs.documents[0].$id;
        await account.createEmailToken(userId, email.toLowerCase());
        return userId;
    }, []);

    const updatePassword = useCallback(async (oldPass: string, newPass: string) => {
        await account.updatePassword(newPass, oldPass);
    }, []);

    const updateName = useCallback(async (name: string) => {
        await account.updateName(name);
        if (user?.$id) {
            await databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id, {
                full_name: name
            });
            await fetchProfile(user.$id);
        }
    }, [user?.$id]);

    const verifyPasswordResetOtp = useCallback(async (userId: string, secret: string, newPass: string) => {
        try {
            await account.deleteSession('current');
        } catch (e) {}

        await account.createSession(userId, secret);
        await account.updatePassword(newPass);
        
        const currentAccount = await account.get();
        setUser(currentAccount);
        // Refresh profile using existing utility safely without direct parameter mapping matching useCallback exactly
        try {
            const profileResponse = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, userId);
            setProfile(profileResponse as unknown as Profile);
        } catch (e) {
            console.warn('Failed to load profile post password reset', e);
        }
    }, []);

    const signInWithOAuth = useCallback(async (provider: OAuthProvider) => {
        // deep link to return back to app
        const redirectUrl = Linking.createURL('/');
        console.log(`[OAuth] Starting flow for ${provider} with redirect: ${redirectUrl}`);
        try {
            try {
                await account.deleteSession('current');
            } catch (error) {
                // Ignore if no session exists
            }
            const result = await account.createOAuth2Session(
                provider,
                redirectUrl,
                redirectUrl
            );
            console.log('[OAuth] createOAuth2Session result:', result);

            // In Expo, the SDK might return a URL instead of opening the browser
            if (typeof result === 'string') {
                const browserResult = await WebBrowser.openAuthSessionAsync(result, redirectUrl);
                console.log('[OAuth] WebBrowser result:', browserResult.type);

                if (browserResult.type === 'success') {
                    // Fetch account after successful return
                    const currentAccount = await account.get();
                    setUser(currentAccount);
                    await fetchProfile(currentAccount.$id);
                }
            }
        } catch (error: any) {
            console.error('[OAuth] Error:', error.message, error.code);
            throw error;
        }
    }, []);

    const signOut = useCallback(async () => {
        await account.deleteSession('current');
        setUser(null);
        setProfile(null);
    }, []);

    const awardXp = useCallback(async (delta: number, reason: string) => {
        if (!profile || !user) return;

        // 1. Optimistic UI update
        const newXp = (profile.xp || 0) + delta;
        setProfile(prev => prev ? { ...prev, xp: newXp } : null);

        // 2. Perform network update in background
        (async () => {
            try {
                await databases.updateDocument(
                    DATABASE_ID,
                    PROFILES_COLLECTION_ID,
                    user.$id,
                    { xp: newXp }
                );
                console.log(`[Appwrite] XP awarded: +${delta} for ${reason}`);
            } catch (error) {
                console.error('Critical: Failed Appwrite XP update', error);
            }
        })();
    }, [profile, user]);

    const issueWarning = useCallback(async (reason: string) => {
        if (!user?.$id || !profile) return;

        const newWarningCount = (profile.warning_count || 0) + 1;
        let suspendedUntil = profile.suspended_until || null;
        let isNowSuspended = false;

        if (newWarningCount >= 3) {
            // Three strikes: suspend for 7 days
            const date = new Date();
            date.setDate(date.getDate() + 7);
            suspendedUntil = date.toISOString();
            isNowSuspended = true;
        }

        try {
            await databases.updateDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                user.$id,
                { 
                    warning_count: newWarningCount,
                    suspended_until: suspendedUntil
                }
            );
            
            // Update local state
            setProfile(prev => prev ? { 
                ...prev, 
                warning_count: newWarningCount, 
                suspended_until: suspendedUntil 
            } : null);

            return { count: newWarningCount, suspendedUntil, isNowSuspended };
        } catch (error) {
            console.error('Failed to issue warning in Appwrite:', error);
            throw error;
        }
    }, [user?.$id, profile]);

    const isSuspended = useMemo(() => {
        if (!profile?.suspended_until) return false;
        const suspensionDate = new Date(profile.suspended_until);
        return suspensionDate > new Date();
    }, [profile?.suspended_until]);

    const scheduleDeletion = useCallback(async () => {
        if (!user?.$id) return;
        try {
            await databases.updateDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                user.$id,
                { deletion_scheduled_at: new Date().toISOString() }
            );
            await memoizedRefreshProfile();
        } catch (error: any) {
            console.error('Failed to schedule deletion:', error.message);
            throw error;
        }
    }, [user?.$id, memoizedRefreshProfile]);

    const cancelDeletion = useCallback(async () => {
        if (!user?.$id) return;
        try {
            await databases.updateDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                user.$id,
                { deletion_scheduled_at: null }
            );
            await memoizedRefreshProfile();
        } catch (error: any) {
            console.error('Failed to cancel deletion:', error.message);
            throw error;
        }
    }, [user?.$id, memoizedRefreshProfile]);

    // --- Last Seen Tracking ---
    const lastSeenIntervalRef = useRef<any>(null);

    const updateLastSeen = useCallback(async (userId: string) => {
        if (!userId) return;
        try {
            // Update presence on Appwrite directly (Heartbeat)
            await databases.updateDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                userId,
                { last_seen_at: new Date().toISOString() }
            );

            // Mark as online locally
            setOnlineUsers((prev: any) => ({ ...prev, [userId]: true }));
        } catch (e: any) {
            console.warn(`[LastSeen] FAILED update for ${userId}: ${e.message}`);
        }
    }, []);

    useEffect(() => {
        fetchXpConfig();

        const checkSession = async () => {
            try {
                const currentAccount = await account.get();
                setUser(currentAccount);
                await fetchProfile(currentAccount.$id);
            } catch (error) {
                setUser(null);
                setProfile(null);
            } finally {
                setLoading(false);
            }
        };

        checkSession();

        // Initialize Appwrite Realtime for Presence/Online Status
        const unsubscribe = client.subscribe(
            `databases.${DATABASE_ID}.collections.${PROFILES_COLLECTION_ID}.documents`,
            (response: any) => {
                const updatedProfile = response.payload as Profile;
                const userId = updatedProfile.$id || updatedProfile.id;
                
                // Calculate online status based on last_seen_at (within 2 mins)
                const lastSeen = updatedProfile.last_seen_at;
                if (lastSeen) {
                    const diffMs = Date.now() - new Date(lastSeen).getTime();
                    const isOnline = diffMs < 2 * 60 * 1000;
                    setOnlineUsers((prev: any) => ({ ...prev, [userId]: isOnline }));
                }
            }
        );

        // Listen for deep links (specifically for OAuth return)
        const subscription = Linking.addEventListener('url', (event) => {
            if (event.url.startsWith('olloyhi://')) {
                // Return from OAuth — re-check session
                checkSession();
            }
        });

        return () => {
            subscription.remove();
            unsubscribe();
        };
    }, []);

    // Effect to handle Last Seen tracking based on current user
    useEffect(() => {
        if (!user?.$id) {
            if (lastSeenIntervalRef.current) {
                clearInterval(lastSeenIntervalRef.current);
                lastSeenIntervalRef.current = null;
            }
            return;
        }

        // Write last_seen_at immediately on login/startup
        updateLastSeen(user.$id);

        // Then every 60 seconds (Heartbeat)
        lastSeenIntervalRef.current = setInterval(() => {
            updateLastSeen(user.$id);
        }, 60000);

        // Update last_seen when app comes to foreground
        const appStateSub = AppState.addEventListener('change', (state) => {
            if (state === 'active' && user?.$id) {
                updateLastSeen(user.$id);
            }
        });

        return () => {
            if (lastSeenIntervalRef.current) {
                clearInterval(lastSeenIntervalRef.current);
                lastSeenIntervalRef.current = null;
            }
            appStateSub.remove();
        };
    }, [user?.$id, updateLastSeen]);

    const contextValue = useMemo(() => ({
        session: user,
        user,
        profile,
        rank: memoizedRank,
        xpConfig,
        loading,
        signIn,
        signUp,
        verifySignUpOtp,
        resendSignUpOtp,
        sendPasswordResetOtp,
        verifyPasswordResetOtp,
        signInWithOAuth,
        signOut,
        refreshProfile: memoizedRefreshProfile,
        updatePassword,
        updateName,
        awardXp,
        onlineUsers,
        updateLastSeen,
        scheduleDeletion,
        cancelDeletion,
        issueWarning,
        isSuspended
    }), [
        user,
        profile,
        memoizedRank,
        xpConfig,
        onlineUsers,
        loading,
        signIn,
        signUp,
        verifySignUpOtp,
        resendSignUpOtp,
        sendPasswordResetOtp,
        verifyPasswordResetOtp,
        signInWithOAuth,
        signOut,
        memoizedRefreshProfile,
        updatePassword,
        updateName,
        awardXp,
        updateLastSeen,
        scheduleDeletion,
        cancelDeletion,
        issueWarning,
        isSuspended
    ]);

    return (
        <AuthContext.Provider value={contextValue}>
            {children}
        </AuthContext.Provider>
    );
}

export const useAuth = () => useContext(AuthContext);
