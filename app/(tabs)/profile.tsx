import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { ActivityIndicator, Alert, Clipboard, Dimensions, FlatList, Modal, ScrollView, Share, StyleSheet, Text, TouchableOpacity, View, ViewToken } from 'react-native';
import { Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import PostCard from '../../components/PostCard';
import RankBadge from '../../components/RankBadge';
import { getRankDetails, useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { databases } from '../../lib/appwrite';

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const MESSAGES_COLLECTION_ID = 'messages';
const FRIENDSHIPS_COLLECTION_ID = 'friendships';
const POSTS_COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_POSTS_COLLECTION_ID || 'posts';
const PROFILES_COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles';

const { width } = Dimensions.get('window');

export default function ProfileScreen() {
    const { user, profile, rank, signOut, refreshProfile } = useAuth();
    const router = useRouter();
    const { themeMode, setThemeMode, colors, isDark } = useTheme();
    const { showToast } = useToast();
    const [pendingRequestCount, setPendingRequestCount] = React.useState<number>(0);
    const [signingOut, setSigningOut] = React.useState(false);
    const [posts, setPosts] = React.useState<any[]>([]);
    const [postCount, setPostCount] = React.useState(0);
    const [loadingPosts, setLoadingPosts] = React.useState(true);
    const [showSettings, setShowSettings] = React.useState(false);
    const [unreadCount, setUnreadCount] = React.useState(0);
    const [activePostId, setActivePostId] = React.useState<string | null>(null);
    const lastFetchRef = React.useRef<number>(0);
    const FETCH_COOLDOWN = 60000; // 1 minute cooldown for heavy refreshes

    const fetchUnreadCount = async () => {
        if (!user?.$id) return;
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                [
                    Query.equal('receiver_id', user.$id),
                    Query.equal('is_read', false),
                    Query.limit(1)
                ]
            );
            setUnreadCount(response.total || 0);
        } catch (error) {
            console.error('Error in Appwrite fetchUnreadCount:', error);
        }
    };

    useFocusEffect(
        useCallback(() => {
            if (!user?.$id) return;

            const now = Date.now();
            if (now - lastFetchRef.current > FETCH_COOLDOWN) {
                lastFetchRef.current = now;
                refreshProfile();
                fetchPendingRequestCount();
                fetchUserPosts();
                fetchUnreadCount();
            }
        }, [user?.$id])
    );

    const fetchPendingRequestCount = async () => {
        if (!user?.$id) return;
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.equal('friend_id', user.$id),
                    Query.equal('status', 'pending'),
                    Query.limit(1)
                ]
            );
            setPendingRequestCount(response.total || 0);
        } catch (err) {
            console.error('Error fetching Appwrite pending request count:', err);
        }
    };

    const fetchUserPosts = async () => {
        if (!user?.$id) return;
        setLoadingPosts(true);
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                POSTS_COLLECTION_ID,
                [
                    Query.equal('user_id', user.$id),
                    Query.orderDesc('$createdAt')
                ]
            );

            const data = response.documents;

            // Use the live total from Appwrite as the source of truth for post count
            setPostCount(response.total);

            const normalized = data.map((post: any) => ({
                ...post,
                id: post.$id,
                created_at: post.$createdAt,
                profiles: profile, // We are already on our own profile
            }));

            setPosts(normalized);
        } catch (err: any) {
            console.error('Error fetching Appwrite user posts:', err.message);
        } finally {
            setLoadingPosts(false);
        }
    };


    const handleSignOut = async () => {
        if (signingOut) return;
        setSigningOut(true);
        try {
            await signOut();
            // We intentionally do not call router.replace('/signin') here anymore.
            // When signOut() successfully clears the session, our global _layout.tsx
            // detects the auth change and smoothly navigates the user back to the Home screen (/),
            // avoiding a jittery double-route race condition.
        } catch (error) {
            console.error('Error signing out:', error);
            setSigningOut(false);
        }
    };

    const handleDeleteAccount = async () => {
        Alert.alert(
            'Delete Account? 🥺',
            'We\'ll miss you! Your account will be deactivated and scheduled for permanent deletion in 15 days. You can log in anytime before then to cancel. 🧗‍♂️',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await useAuth().scheduleDeletion();
                            setShowSettings(false);
                            showToast('Scheduled! We hope to see you back soon 🕊️', 'info');
                        } catch (err: any) {
                            showToast(err.message || 'Deletion failed', 'error');
                        }
                    }
                }
            ]
        );
    };

    const handleCancelDeletion = async () => {
        try {
            await useAuth().cancelDeletion();
            showToast('Yay! You\'re back! Account is active again ✨', 'success');
        } catch (err: any) {
            showToast(err.message || 'Cancellation failed', 'error');
        }
    };

    // Keep a reference to the last known profile so we don't flash default "Climber" data while animating out
    const lastProfile = React.useRef(profile);
    if (profile) {
        lastProfile.current = profile;
    }

    const displayProfile = signingOut ? lastProfile.current : profile;
    const displayName = displayProfile?.full_name || displayProfile?.username || 'Member';


    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const viewabilityConfig = React.useRef({
        itemVisiblePercentThreshold: 50
    }).current;

    const onViewableItemsChanged = React.useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
        if (viewableItems.length > 0) {
            setActivePostId(viewableItems[0].item.id);
        }
    }).current;

    const renderHeader = () => (
        <View style={{ paddingHorizontal: 24, paddingBottom: 20 }}>
            {/* Header */}
            <View style={styles.headerSub}>
                <Text style={styles.headerTitle}>Profile</Text>
                <TouchableOpacity onPress={() => setShowSettings(true)} style={styles.headerBtn}>
                    <Ionicons name="settings-outline" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Deactivation Banner */}
            {profile?.deletion_scheduled_at && (
                <View style={styles.deactivationBanner}>
                    <View style={styles.deactivationTextContainer}>
                        <Ionicons name="warning" size={20} color="#ef4444" />
                        <Text style={styles.deactivationTitle}>Account Status: Pending Deletion</Text>
                    </View>
                    <Text style={styles.deactivationSub}>
                        Your account is scheduled for permanent deletion. You have until {new Date(new Date(profile.deletion_scheduled_at).getTime() + 15 * 24 * 60 * 60 * 1000).toLocaleDateString()} to cancel this.
                    </Text>
                    <TouchableOpacity style={styles.cancelDeleteBtn} onPress={handleCancelDeletion}>
                        <Text style={styles.cancelDeleteText}>Cancel Deletion</Text>
                    </TouchableOpacity>
                </View>
            )}

            {/* Profile Card */}
            <View style={styles.profileCard}>
                <View style={styles.avatarContainer}>
                    <Image
                        source={{ uri: profile?.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=46A0E1&color=000&size=150` }}
                        style={styles.avatar}
                        contentFit="cover"
                        transition={200}
                    />
                    <TouchableOpacity style={styles.editAvatarBtn} activeOpacity={0.8}>
                        <Ionicons name="camera" size={16} color="#ffffff" />
                    </TouchableOpacity>
                </View>

                <Text style={styles.profileName}>{displayName}</Text>
                
                <RankBadge rank={rank} />

                {/* XP Progress bar */}
                {rank && (
                    <View style={styles.xpSection}>
                        <View style={styles.xpLabelRow}>
                            <Text style={[styles.xpLabel, { color: colors.textMuted }]}>
                                {(profile?.xp ?? 0).toLocaleString()} XP
                            </Text>
                            {rank.nextPoints && (
                                <Text style={[styles.xpLabel, { color: colors.textMuted }]}>
                                    {rank.nextPoints.toLocaleString()} XP
                                </Text>
                            )}
                        </View>
                        <View style={styles.xpTrack}>
                            <View
                                style={[
                                    styles.xpFill,
                                    {
                                        backgroundColor: rank.color,
                                        flex: rank.nextPoints
                                            ? Math.min(1, Math.max(0, ((profile?.xp ?? 0) - rank.minPoints) / (rank.nextPoints - rank.minPoints)))
                                            : 1,
                                    },
                                ]}
                            />
                        </View>
                        {rank.nextPoints ? (
                            <Text style={[styles.xpNext, { color: colors.textMuted }]}>
                                {(rank.nextPoints - (profile?.xp ?? 0)).toLocaleString()} XP to {rank.name} {['I', 'II', 'III', 'IV', 'V'][rank.stars]}
                            </Text>
                        ) : (
                            <Text style={[styles.xpNext, { color: rank.color }]}>Max Rank Achieved 🏆</Text>
                        )}
                    </View>
                )}

                {/* Admin link — only for admins */}
                {profile?.role === 'admin' && (
                    <TouchableOpacity
                        onPress={() => router.push('/admin')}
                        style={[styles.adminBtn, { backgroundColor: '#dc2626' }]}
                    >
                        <Ionicons name="shield-checkmark" size={14} color="#fff" />
                        <Text style={styles.adminBtnText}>Admin Panel</Text>
                    </TouchableOpacity>
                )}
                <View style={styles.statsContainer}>
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{postCount}</Text>
                        <Text style={styles.statLabel}>Posts</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <TouchableOpacity
                        style={styles.statItem}
                        onPress={() => router.push(`/friends/${user?.$id}` as any)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.statValue}>{profile?.friend_count || 0}</Text>
                        <Text style={styles.statLabel}>Friends</Text>
                    </TouchableOpacity>
                </View>
                <Text style={styles.profileEmail}>{user?.email}</Text>

                {profile?.location && (
                    <View style={styles.locationContainer}>
                        <Ionicons name="location-sharp" size={14} color="#6b7280" />
                        <Text style={styles.locationText}>{profile.location}</Text>
                    </View>
                )}

                {profile?.gender && (
                    <View style={styles.locationContainer}>
                        <Ionicons name="person-sharp" size={14} color="#6b7280" />
                        <Text style={styles.locationText}>{profile.gender}</Text>
                    </View>
                )}

                {profile?.bio && (
                    <View style={styles.bioContainer}>
                        <Text style={styles.bioText}>{profile.bio}</Text>
                    </View>
                )}

                <TouchableOpacity
                    style={styles.editProfileBtn}
                    activeOpacity={0.8}
                    onPress={() => router.push('/profile-edit')}
                >
                    <Text style={styles.editProfileText}>Edit Profile</Text>
                </TouchableOpacity>

                {/* Referral Code Card */}
                {(profile as any)?.referral_code && (
                    <View style={styles.referralCard}>
                        <View style={styles.referralHeader}>
                            <Ionicons name="gift" size={16} color="#D4FF31" />
                            <Text style={styles.referralTitle}>Your Referral Code</Text>
                        </View>
                        <View style={styles.referralCodeRow}>
                            <Text style={styles.referralCode}>{(profile as any).referral_code}</Text>
                            <TouchableOpacity
                                style={styles.copyBtn}
                                onPress={() => {
                                    Clipboard.setString((profile as any).referral_code);
                                    showToast('Code copied! 📋 Share it with friends', 'success');
                                }}
                            >
                                <Ionicons name="copy-outline" size={16} color="#D4FF31" />
                                <Text style={styles.copyText}>Copy</Text>
                            </TouchableOpacity>
                        </View>
                        <TouchableOpacity
                            style={styles.shareReferralBtn}
                            onPress={() => Share.share({
                                message: `Join me on Climbly! Use my referral code "${(profile as any).referral_code}" when signing up to earn bonus XP 🚀`,
                                title: 'Join Climbly!'
                            })}
                        >
                            <Ionicons name="share-social-outline" size={16} color={isDark ? '#0f172a' : '#0f172a'} />
                            <Text style={styles.shareReferralText}>Share Invite Link</Text>
                        </TouchableOpacity>
                        <Text style={styles.referralHint}>Friends get +25 XP • You get +50 XP per referral 🔥</Text>
                    </View>
                )}
            </View>

            {/* Posts Section Header */}
            <View style={styles.postsSection}>
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Your Posts</Text>
                    <Text style={styles.postCountText}>{posts.length} {posts.length === 1 ? 'post' : 'posts'}</Text>
                </View>

                {loadingPosts && posts.length === 0 && (
                    <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 20 }} />
                )}

                {!loadingPosts && posts.length === 0 && (
                    <View style={styles.emptyPostsContainer}>
                        <Ionicons name="images-outline" size={32} color="#e5e7eb" />
                        <Text style={styles.emptyPostsText}>No posts yet</Text>
                    </View>
                )}
            </View>
        </View>
    );

    const renderItem = ({ item: post }: { item: any }) => (
        <PostCard
            post={post}
            isActive={post.id === activePostId}
            onRefresh={fetchUserPosts}
        />
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* Top Bar - Logo & Search Row */}
            <View style={styles.topBar}>
                <View style={styles.logoContainer}>
                    <Text style={styles.logoText}>OllOyHi</Text>
                    <View style={styles.headerRankBadge}>
                        <RankBadge rank={rank} />
                    </View>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => router.push('/leaderboard' as any)}
                    >
                        <Ionicons name="trophy-outline" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={styles.iconButton}
                        onPress={() => router.push('/search' as any)}
                    >
                        <Ionicons name="search-outline" size={26} color={colors.text} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Menu Row - Action Icons */}
            <View style={styles.menuBar}>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/(tabs)/' as any)}
                >
                    <Ionicons name="home-outline" size={26} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/create' as any)}
                >
                    <Ionicons name="add-circle-outline" size={28} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/friend-requests' as any)}
                >
                    <Ionicons name="people-outline" size={26} color={colors.text} />
                    {pendingRequestCount > 0 && (
                        <View style={styles.unreadBadge}>
                            <Text style={styles.unreadBadgeText}>
                                {pendingRequestCount > 99 ? '99+' : pendingRequestCount}
                            </Text>
                        </View>
                    )}
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/notifications' as any)}
                >
                    <Ionicons name="notifications-outline" size={26} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/chat' as any)}
                >
                    <Ionicons name="chatbubble-ellipses-outline" size={26} color={colors.text} />
                    {unreadCount > 0 && (
                        <View style={styles.unreadBadge}>
                            <Text style={styles.unreadBadgeText}>
                                {unreadCount > 99 ? '99+' : unreadCount}
                            </Text>
                        </View>
                    )}
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => refreshProfile()}
                >
                    <Ionicons name="person" size={26} color={colors.primary} />
                </TouchableOpacity>
            </View>

            <FlatList
                data={posts}
                renderItem={renderItem}
                keyExtractor={(item) => item.id}
                ListHeaderComponent={renderHeader}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.flatListContent}
                onViewableItemsChanged={onViewableItemsChanged}
                viewabilityConfig={viewabilityConfig}
                refreshing={loadingPosts && posts.length > 0}
                onRefresh={fetchUserPosts}
            />

            <Modal
                visible={showSettings}
                animationType="slide"
                transparent={true}
                onRequestClose={() => setShowSettings(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Settings</Text>
                            <TouchableOpacity onPress={() => setShowSettings(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScroll}>

                            {/* Appearance Section */}
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>Appearance</Text>
                                <View style={styles.themeToggleContainer}>
                                    <TouchableOpacity
                                        style={[styles.themeOption, themeMode === 'light' && styles.themeOptionActive]}
                                        onPress={() => setThemeMode('light')}
                                    >
                                        <Ionicons name="sunny" size={20} color={themeMode === 'light' ? '#000' : colors.textMuted} />
                                        <Text style={[styles.themeOptionText, themeMode === 'light' && styles.themeOptionTextActive]}>Light</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.themeOption, themeMode === 'dark' && styles.themeOptionActive]}
                                        onPress={() => setThemeMode('dark')}
                                    >
                                        <Ionicons name="moon" size={20} color={themeMode === 'dark' ? '#000' : colors.textMuted} />
                                        <Text style={[styles.themeOptionText, themeMode === 'dark' && styles.themeOptionTextActive]}>Dark</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={[styles.themeOption, themeMode === 'system' && styles.themeOptionActive]}
                                        onPress={() => setThemeMode('system')}
                                    >
                                        <Ionicons name="settings" size={20} color={themeMode === 'system' ? '#000' : colors.textMuted} />
                                        <Text style={[styles.themeOptionText, themeMode === 'system' && styles.themeOptionTextActive]}>System</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Settings Section */}
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>Account Settings</Text>

                                <TouchableOpacity 
                                    style={styles.settingRow} 
                                    activeOpacity={0.6}
                                    onPress={() => {
                                        setShowSettings(false);
                                        router.push('/change-password');
                                    }}
                                >
                                    <View style={[styles.settingIcon, { backgroundColor: isDark ? '#1e293b' : '#e0e7ff' }]}>
                                        <Ionicons name="lock-closed" size={20} color={isDark ? '#818cf8' : '#4338ca'} />
                                    </View>
                                    <Text style={styles.settingLabel}>Change Password</Text>
                                    <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                </TouchableOpacity>

                                <TouchableOpacity style={styles.settingRow} activeOpacity={0.6}>
                                    <View style={[styles.settingIcon, { backgroundColor: isDark ? '#1e293b' : '#fef3c7' }]}>
                                        <Ionicons name="notifications" size={20} color={isDark ? '#fbbf24' : '#b45309'} />
                                    </View>
                                    <Text style={styles.settingLabel}>Notifications</Text>
                                    <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                </TouchableOpacity>

                                <TouchableOpacity 
                                    style={styles.settingRow} 
                                    activeOpacity={0.6}
                                    onPress={() => {
                                        setShowSettings(false);
                                        router.push('/privacy');
                                    }}
                                >
                                    <View style={[styles.settingIcon, { backgroundColor: isDark ? '#1e293b' : '#d1fae5' }]}>
                                        <Ionicons name="shield-checkmark" size={20} color={isDark ? '#34d399' : '#047857'} />
                                    </View>
                                    <Text style={styles.settingLabel}>Privacy & Policy</Text>
                                    <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={styles.settingRow}
                                    activeOpacity={0.6}
                                    onPress={() => {
                                        setShowSettings(false);
                                        handleSignOut();
                                    }}
                                    disabled={signingOut}
                                >
                                    <View style={[styles.settingIcon, { backgroundColor: isDark ? '#451a1a' : '#fee2e2' }]}>
                                        <Ionicons name="log-out" size={20} color="#ef4444" />
                                    </View>
                                    <Text style={[styles.settingLabel, { color: '#ef4444' }]}>Log Out</Text>
                                    {signingOut ? (
                                        <ActivityIndicator size="small" color="#ef4444" />
                                    ) : (
                                        <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                    )}
                                </TouchableOpacity>

                                {profile?.deletion_scheduled_at ? (
                                    <TouchableOpacity
                                        style={styles.settingRow}
                                        activeOpacity={0.6}
                                        onPress={() => {
                                            setShowSettings(false);
                                            handleCancelDeletion();
                                        }}
                                    >
                                        <View style={[styles.settingIcon, { backgroundColor: isDark ? '#1e293b' : '#dcfce7' }]}>
                                            <Ionicons name="refresh-circle" size={20} color="#22c55e" />
                                        </View>
                                        <Text style={[styles.settingLabel, { color: '#22c55e' }]}>Restore Account</Text>
                                        <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                    </TouchableOpacity>
                                ) : (
                                    <TouchableOpacity
                                        style={styles.settingRow}
                                        activeOpacity={0.6}
                                        onPress={handleDeleteAccount}
                                    >
                                        <View style={[styles.settingIcon, { backgroundColor: isDark ? '#451a1a' : '#fee2e2' }]}>
                                            <Ionicons name="trash-outline" size={20} color="#ef4444" />
                                        </View>
                                        <Text style={[styles.settingLabel, { color: '#ef4444' }]}>Delete Account</Text>
                                        <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                    </TouchableOpacity>
                                )}
                            </View>

                            {/* Info Section */}
                            <View style={styles.section}>
                                <Text style={styles.sectionTitle}>More Info</Text>

                                <TouchableOpacity 
                                    style={styles.settingRow} 
                                    activeOpacity={0.6}
                                    onPress={() => {
                                        setShowSettings(false);
                                        router.push('/help');
                                    }}
                                >
                                    <View style={[styles.settingIcon, { backgroundColor: isDark ? '#1e293b' : '#f3f4f6' }]}>
                                        <Ionicons name="help-circle" size={20} color={isDark ? '#9ca3af' : '#4b5563'} />
                                    </View>
                                    <Text style={styles.settingLabel}>Help & Support</Text>
                                    <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                </TouchableOpacity>

                                <TouchableOpacity 
                                    style={styles.settingRow} 
                                    activeOpacity={0.6}
                                    onPress={() => {
                                        setShowSettings(false);
                                        router.push('/about');
                                    }}
                                >
                                    <View style={[styles.settingIcon, { backgroundColor: isDark ? '#1e293b' : '#f3f4f6' }]}>
                                        <Ionicons name="information-circle" size={20} color={isDark ? '#9ca3af' : '#4b5563'} />
                                    </View>
                                    <Text style={styles.settingLabel}>About OllOyHi</Text>
                                    <Ionicons name="chevron-forward" size={18} color={colors.border} />
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    flatListContent: {
        paddingBottom: 40,
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 15,
        paddingBottom: 5,
        backgroundColor: colors.background,
    },
    menuBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    logoContainer: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    logoText: {
        fontSize: 28,
        fontWeight: '900',
        color: colors.text,
        letterSpacing: -1.5,
    },
    headerRankBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 99,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginLeft: 10,
        marginTop: 5,
    },
    headerRankText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#000',
        textTransform: 'uppercase',
    },
    iconButton: {
        position: 'relative',
    },
    unreadBadge: {
        position: 'absolute',
        top: -4,
        right: -6,
        backgroundColor: colors.error,
        minWidth: 18,
        height: 18,
        borderRadius: 9,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
        borderColor: colors.background,
        paddingHorizontal: 4,
    },
    unreadBadgeText: {
        color: '#ffffff',
        fontSize: 10,
        fontWeight: '800',
    },
    headerSub: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 15,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: colors.text,
        letterSpacing: -0.5,
    },
    headerBtn: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: isDark ? 0.3 : 0.05,
        shadowRadius: 5,
        elevation: 1,
    },
    deactivationBanner: {
        backgroundColor: isDark ? '#451a1a' : '#fee2e2',
        borderRadius: 16,
        padding: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: '#ef444433',
    },
    deactivationTextContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginBottom: 8,
    },
    deactivationTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: '#ef4444',
    },
    deactivationSub: {
        fontSize: 14,
        color: colors.text,
        opacity: 0.8,
        lineHeight: 20,
        marginBottom: 12,
    },
    cancelDeleteBtn: {
        backgroundColor: colors.text,
        paddingVertical: 10,
        borderRadius: 8,
        alignItems: 'center',
    },
    cancelDeleteText: {
        color: colors.background,
        fontWeight: '700',
        fontSize: 14,
    },
    signOutBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 12,
        backgroundColor: isDark ? '#451a1a' : '#fee2e2',
    },
    signOutText: {
        marginLeft: 6,
        fontSize: 14,
        fontWeight: '700',
        color: '#ef4444',
    },
    profileCard: {
        backgroundColor: colors.surface,
        borderRadius: 24,
        padding: 32,
        alignItems: 'center',
        marginBottom: 32,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isDark ? 0.3 : 0.05,
        shadowRadius: 10,
        elevation: 3,
    },
    avatarContainer: {
        position: 'relative',
        marginBottom: 16,
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
    },
    avatarPlaceholder: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: colors.success,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarInitial: {
        fontSize: 40,
        fontWeight: '800',
        color: '#ffffff',
    },
    editAvatarBtn: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        backgroundColor: colors.text,
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 3,
        borderColor: colors.surface,
    },
    profileName: {
        fontSize: 24,
        fontWeight: '800',
        color: colors.text,
        marginBottom: 8,
        textAlign: 'center',
    },
    rankContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 8,
        gap: 10,
    },
    profileRankBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 10,
        gap: 5,
    },
    profileRankText: {
        fontSize: 12,
        fontWeight: '900',
        color: '#000',
        textTransform: 'uppercase',
    },
    starsContainer: {
        flexDirection: 'row',
        gap: 2,
    },
    // XP Progress bar
    xpSection: {
        width: '100%',
        marginTop: 8,
        marginBottom: 4,
        gap: 4,
    },
    xpLabelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    xpLabel: { fontSize: 11, fontWeight: '600' },
    xpTrack: {
        width: '100%',
        height: 6,
        flexDirection: 'row',
        backgroundColor: isDark ? '#334155' : '#e5e7eb',
        borderRadius: 3,
        overflow: 'hidden',
    },
    xpFill: {
        height: 6,
        borderRadius: 3,
    },
    xpNext: { fontSize: 11, fontWeight: '500', textAlign: 'center', marginTop: 2 },
    adminBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 20,
        marginTop: 8,
    },
    adminBtnText: { color: '#fff', fontSize: 12, fontWeight: '700' },
    statsContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
        gap: 20,
    },
    statItem: {
        alignItems: 'center',
    },
    statValue: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.text,
    },
    statLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    statDivider: {
        width: 1,
        height: 24,
        backgroundColor: colors.border,
    },
    pointsText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.success,
        marginBottom: 8,
    },
    profileEmail: {
        fontSize: 15,
        color: colors.textMuted,
        marginBottom: 8,
    },
    locationContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 16,
        gap: 4,
    },
    locationText: {
        fontSize: 14,
        color: colors.textMuted,
        fontWeight: '500',
    },
    bioContainer: {
        paddingHorizontal: 20,
        marginBottom: 24,
    },
    bioText: {
        fontSize: 15,
        color: colors.text,
        textAlign: 'center',
        lineHeight: 22,
        opacity: 0.8,
    },
    editProfileBtn: {
        backgroundColor: colors.input,
        paddingVertical: 12,
        paddingHorizontal: 24,
        borderRadius: 99,
    },
    editProfileText: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
    },
    referralCard: {
        marginTop: 16,
        alignSelf: 'stretch',
        backgroundColor: isDark ? '#0f172a' : '#1e293b',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: '#D4FF3133',
    },
    referralHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 10,
    },
    referralTitle: {
        fontSize: 13,
        fontWeight: '700',
        color: '#D4FF31',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    referralCodeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    referralCode: {
        fontSize: 28,
        fontWeight: '900',
        color: '#ffffff',
        letterSpacing: 4,
    },
    copyBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: 'rgba(212,255,49,0.15)',
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: '#D4FF3155',
    },
    copyText: {
        color: '#D4FF31',
        fontWeight: '700',
        fontSize: 13,
    },
    shareReferralBtn: {
        backgroundColor: '#D4FF31',
        borderRadius: 10,
        paddingVertical: 11,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginBottom: 10,
    },
    shareReferralText: {
        color: '#0f172a',
        fontWeight: '800',
        fontSize: 14,
    },
    referralHint: {
        color: 'rgba(255,255,255,0.45)',
        fontSize: 12,
        textAlign: 'center',
        fontWeight: '500',
    },
    section: {
        marginBottom: 32,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 16,
        marginLeft: 4,
    },
    themeToggleContainer: {
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderRadius: 20,
        padding: 6,
        gap: 6,
        borderWidth: 1,
        borderColor: colors.border,
    },
    themeOption: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 12,
        borderRadius: 14,
        gap: 8,
    },
    themeOptionActive: {
        backgroundColor: colors.primary,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isDark ? 0.3 : 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    themeOptionText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textMuted,
    },
    themeOptionTextActive: {
        color: '#000',
        fontWeight: '800',
    },
    settingRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        padding: 16,
        borderRadius: 20,
        marginBottom: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: isDark ? 0.2 : 0.03,
        shadowRadius: 5,
        elevation: 1,
    },
    settingIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 16,
    },
    settingLabel: {
        flex: 1,
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
    badge: {
        backgroundColor: colors.error,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
        marginRight: 8,
    },
    badgeText: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
    },
    postsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: -4,
    },
    postThumbWrapper: {
        width: '33.33%',
        padding: 4,
        aspectRatio: 1,
    },
    postThumb: {
        width: '100%',
        height: '100%',
        borderRadius: 12,
        backgroundColor: colors.input,
    },
    emptyPostsContainer: {
        alignItems: 'center',
        paddingVertical: 40,
        backgroundColor: colors.surface,
        borderRadius: 20,
    },
    emptyPostsText: {
        marginTop: 8,
        fontSize: 14,
        color: colors.textMuted,
        fontWeight: '500',
    },
    postsSection: {
        marginTop: 8,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
        paddingHorizontal: 4,
    },
    postCountText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textMuted,
    },
    postsList: {
        marginHorizontal: -24, // Pull full width
    },
    emptyText: {
        marginTop: 12,
        fontSize: 16,
        color: colors.textMuted,
        fontWeight: '500',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: colors.background,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        height: '80%',
        paddingTop: 24,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 24,
        marginBottom: 24,
    },
    modalTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: colors.text,
    },
    closeBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.input,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalScroll: {
        paddingHorizontal: 24,
        paddingBottom: 40,
    },
});
