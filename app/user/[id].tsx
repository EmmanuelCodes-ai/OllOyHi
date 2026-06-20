import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    ViewToken
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import PostCard from '../../components/PostCard';
import RankBadge from '../../components/RankBadge';
import { getRankDetails, useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { databases } from '../../lib/appwrite';

import { APPWRITE_CONFIG } from '../../constants/AppwriteConfig';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    PROFILES: PROFILES_COLLECTION_ID,
    POSTS: POSTS_COLLECTION_ID,
    FRIENDSHIPS: FRIENDSHIPS_COLLECTION_ID,
    NOTIFICATIONS: NOTIFICATIONS_COLLECTION_ID,
    ROOMS: ROOMS_COLLECTION_ID,
    BLOCKS: BLOCKS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

export default function UserProfileScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const { user, refreshProfile } = useAuth();
    const { colors, isDark } = useTheme();
    const { showToast } = useToast();
    const [profile, setProfile] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [friendship, setFriendship] = useState<any>(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [posts, setPosts] = useState<any[]>([]);
    const [loadingPosts, setLoadingPosts] = useState(true);
    const [activePostId, setActivePostId] = useState<string | null>(null);
    const [blockStatus, setBlockStatus] = useState(false);
    const [blockDocId, setBlockDocId] = useState<string | null>(null);

    useEffect(() => {
        if (id) {
            fetchUserProfile();
            fetchFriendshipStatus();
            fetchUserPosts();
            fetchBlockStatus();
        }
    }, [id, user?.$id]);

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const fetchBlockStatus = async () => {
        if (!user?.$id || !id || user.$id === id) return;
        try {
            const res = await databases.listDocuments(
                DATABASE_ID,
                BLOCKS_COLLECTION_ID,
                [
                    Query.equal('blocker_id', user.$id),
                    Query.equal('blocked_id', id as string),
                    Query.limit(1)
                ]
            );
            if (res.total > 0) {
                setBlockStatus(true);
                setBlockDocId(res.documents[0].$id);
            } else {
                setBlockStatus(false);
                setBlockDocId(null);
            }
        } catch (e) {
            console.error('Error fetching block status:', e);
        }
    };

    const handleBlock = async () => {
        if (!user?.$id || !profile) return;
        Alert.alert(
            `Block ${profile.full_name || profile.username}? 🚫`,
            'They won\'t be able to see your posts and you won\'t see theirs. Your friendship will also be removed. 💔',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Block',
                    style: 'destructive',
                    onPress: async () => {
                        setActionLoading(true);
                        try {
                            // Create block document
                            const doc = await databases.createDocument(
                                DATABASE_ID,
                                BLOCKS_COLLECTION_ID,
                                ID.unique(),
                                { blocker_id: user.$id, blocked_id: profile.id }
                            );
                            setBlockDocId(doc.$id);
                            setBlockStatus(true);

                            // Remove friendship if exists
                            if (friendship) {
                                await databases.deleteDocument(DATABASE_ID, FRIENDSHIPS_COLLECTION_ID, friendship.id);
                                setFriendship(null);
                            }
                        } catch (e: any) {
                            showToast(e.message || 'Block failed', 'error');
                        } finally {
                            setActionLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const handleUnblock = async () => {
        if (!blockDocId) return;
        Alert.alert(
            `Unblock ${profile?.full_name || profile?.username}? ✨`,
            'They\'ll see your climb again! 🧗‍♂️',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Unblock',
                    onPress: async () => {
                        setActionLoading(true);
                        try {
                            await databases.deleteDocument(DATABASE_ID, BLOCKS_COLLECTION_ID, blockDocId);
                            setBlockStatus(false);
                            setBlockDocId(null);
                        } catch (e: any) {
                            showToast(e.message || 'Unblock failed', 'error');
                        } finally {
                            setActionLoading(false);
                        }
                    }
                }
            ]
        );
    };

    const handleMoreOptions = () => {
        if (!profile || user?.$id === profile.id) return;
        const options = blockStatus
            ? [
                { text: `Unblock ${profile.full_name || profile.username}`, onPress: handleUnblock },
                { text: 'Cancel', style: 'cancel' as const }
              ]
            : [
                { text: `Block ${profile.full_name || profile.username}`, style: 'destructive' as const, onPress: handleBlock },
                { text: 'Cancel', style: 'cancel' as const }
              ];
        Alert.alert('Options', undefined, options);
    };

    const fetchUserProfile = async () => {
        try {
            const data = await databases.getDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                id as string
            );

            // Sync post count
            const postsResponse = await databases.listDocuments(
                DATABASE_ID,
                POSTS_COLLECTION_ID,
                [Query.equal('user_id', id as string), Query.limit(1)]
            );
            const actualPostCount = postsResponse.total;

            if (actualPostCount !== data.post_count) {
                const updatedProfile = await databases.updateDocument(
                    DATABASE_ID,
                    PROFILES_COLLECTION_ID,
                    id as string,
                    { post_count: actualPostCount }
                );
                setProfile({ ...updatedProfile, id: updatedProfile.$id });
            } else {
                setProfile({ ...data, id: data.$id });
            }
        } catch (error) {
            console.error('Error fetching user profile in Appwrite:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchUserPosts = async () => {
        if (!id) return;
        setLoadingPosts(true);
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                POSTS_COLLECTION_ID,
                [
                    Query.equal('user_id', id as string),
                    Query.orderDesc('$createdAt'),
                    Query.limit(50)
                ]
            );

            // Enrich posts with profile
            const enriched = response.documents.map(post => ({
                ...post,
                id: post.$id,
                created_at: post.created_at || post.$createdAt,
                profiles: profile // Use already fetched profile
            }));

            setPosts(enriched);
        } catch (err) {
            console.error('Error fetching user posts in Appwrite:', err);
        } finally {
            setLoadingPosts(false);
        }
    };

    const fetchFriendshipStatus = async () => {
        if (!user?.$id || user.$id === id) return;

        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.or([
                        Query.and([Query.equal('user_id', user.$id), Query.equal('friend_id', id as string)]),
                        Query.and([Query.equal('user_id', id as string), Query.equal('friend_id', user.$id)])
                    ]),
                    Query.limit(1)
                ]
            );

            if (response.total > 0) {
                const data = response.documents[0];
                setFriendship({ ...data, id: data.$id });
            } else {
                setFriendship(null);
            }
        } catch (error) {
            console.error('Error fetching friendship status in Appwrite:', error);
        }
    };

    const handleFriendAction = async () => {
        if (!user?.$id || !profile) return;
        setActionLoading(true);

        try {
            if (!friendship) {
                // Send Request
                const data = await databases.createDocument(
                    DATABASE_ID,
                    FRIENDSHIPS_COLLECTION_ID,
                    ID.unique(),
                    {
                        user_id: user.$id,
                        friend_id: profile.id,
                        status: 'pending'
                    }
                );

                // Notification
                await databases.createDocument(
                    DATABASE_ID,
                    NOTIFICATIONS_COLLECTION_ID,
                    ID.unique(),
                    {
                        user_id: profile.id,
                        actor_id: user.$id,
                        type: 'friend_request'
                    }
                );

                setFriendship({ ...data, id: data.$id });
                fetchUserProfile();
            } else if (friendship.status === 'pending') {
                if (friendship.friend_id === user.$id) {
                    // Accept Request
                    const data = await databases.updateDocument(
                        DATABASE_ID,
                        FRIENDSHIPS_COLLECTION_ID,
                        friendship.id,
                        { status: 'accepted' }
                    );

                    // Update friend counts
                    const profile1 = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id);
                    const profile2 = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, friendship.user_id);

                    await Promise.all([
                        databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id, { friend_count: (profile1.friend_count || 0) + 1 }),
                        databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, friendship.user_id, { friend_count: (profile2.friend_count || 0) + 1 })
                    ]);

                    // Notification
                    await databases.createDocument(
                        DATABASE_ID,
                        NOTIFICATIONS_COLLECTION_ID,
                        ID.unique(),
                        {
                            user_id: friendship.user_id,
                            actor_id: user.$id,
                            type: 'friend_accept'
                        }
                    );

                    setFriendship({ ...data, id: data.$id });
                    fetchUserProfile();
                    refreshProfile();
                } else {
                    // Cancel Request
                    await databases.deleteDocument(
                        DATABASE_ID,
                        FRIENDSHIPS_COLLECTION_ID,
                        friendship.id
                    );
                    setFriendship(null);
                }
            } else if (friendship.status === 'accepted') {
                // Unfriend
                Alert.alert('Unfriend? 💔', `Are you sure? It's been a great climb together! 🥺`, [
                    { text: 'Cancel', style: 'cancel' },
                    {
                        text: 'Unfriend',
                        style: 'destructive',
                        onPress: async () => {
                            await databases.deleteDocument(
                                DATABASE_ID,
                                FRIENDSHIPS_COLLECTION_ID,
                                friendship.id
                            );
                            showToast('Unfriended 💔 Hope to see you back together soon!', 'info');

                            // Update friend counts
                            const profile1 = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id);
                            const otherId = friendship.user_id === user.$id ? friendship.friend_id : friendship.user_id;
                            const profile2 = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, otherId);

                            await Promise.all([
                                databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id, { friend_count: Math.max(0, (profile1.friend_count || 0) - 1) }),
                                databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, otherId, { friend_count: Math.max(0, (profile2.friend_count || 0) - 1) })
                            ]);

                            setFriendship(null);
                            fetchUserProfile();
                            refreshProfile();
                        }
                    }
                ]);
            }
        } catch (error: any) {
            showToast(error.message || 'Action failed', 'error');
        } finally {
            setActionLoading(false);
        }
    };

    const getFriendButtonConfig = () => {
        if (user?.id === id) return null;
        if (!friendship) return { text: 'Add Friend', style: styles.followBtn, textStyle: styles.followBtnText };

        if (friendship.status === 'pending') {
            if (friendship.friend_id === user?.id) {
                return { text: 'Accept Request', style: styles.acceptBtn, textStyle: styles.acceptBtnText };
            }
            return { text: 'Requested', style: styles.requestedBtn, textStyle: styles.requestedBtnText };
        }

        if (friendship.status === 'accepted') {
            return { text: 'Friends', style: styles.friendsBtn, textStyle: styles.friendsBtnText };
        }

        return { text: 'Add Friend', style: styles.followBtn, textStyle: styles.followBtnText };
    };

    const buttonConfig = getFriendButtonConfig();


    const viewabilityConfig = React.useRef({
        itemVisiblePercentThreshold: 50
    }).current;

    const onViewableItemsChanged = React.useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
        if (viewableItems.length > 0) {
            setActivePostId(viewableItems[0].item.id);
        }
    }).current;

    const renderHeader = () => (
        <View style={{ paddingBottom: 10 }}>
            <View style={styles.profileCard}>
                <View style={styles.avatarContainer}>
                    <Image
                        source={{ uri: profile.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.full_name || profile.username)}&background=D4FF31&color=000&size=150` }}
                        style={styles.avatar}
                    />
                </View>

                <Text style={styles.profileName}>{displayName}</Text>

                <RankBadge rank={getRankDetails(profile.xp || profile.points || 0)} />

                {profile.location && (
                    <View style={styles.locationContainer}>
                        <Ionicons name="location-sharp" size={14} color="#6b7280" />
                        <Text style={styles.locationText}>{profile.location}</Text>
                    </View>
                )}

                {profile.gender && (
                    <View style={styles.locationContainer}>
                        <Ionicons name="person-sharp" size={14} color="#6b7280" />
                        <Text style={styles.locationText}>{profile.gender}</Text>
                    </View>
                )}

                <View style={styles.statsContainer}>
                    <View style={styles.statItem}>
                        <Text style={styles.statValue}>{profile.post_count || 0}</Text>
                        <Text style={styles.statLabel}>Posts</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <TouchableOpacity
                        style={styles.statItem}
                        onPress={() => router.push(`/friends/${id}` as any)}
                        activeOpacity={0.7}
                    >
                        <Text style={styles.statValue}>{profile?.friend_count || 0}</Text>
                        <Text style={styles.statLabel}>Friends</Text>
                    </TouchableOpacity>
                </View>

                {profile.bio && (
                    <View style={styles.bioContainer}>
                        <Text style={styles.bioText}>{profile.bio}</Text>
                    </View>
                )}

                <View style={styles.actionRow}>
                    {buttonConfig && (
                        <TouchableOpacity
                            style={[buttonConfig.style, actionLoading && { opacity: 0.7 }]}
                            onPress={handleFriendAction}
                            disabled={actionLoading}
                        >
                            {actionLoading ? (
                                <ActivityIndicator size="small" color={buttonConfig.textStyle.color} />
                            ) : (
                                <Text style={buttonConfig.textStyle}>{buttonConfig.text}</Text>
                            )}
                        </TouchableOpacity>
                    )}
                    <TouchableOpacity
                        style={[styles.messageBtn, friendship?.status !== 'accepted' && { opacity: 0.4 }]}
                        onPress={async () => {
                            if (friendship?.status === 'accepted') {
                                if (!user || !profile) return;
                                setActionLoading(true);
                                try {
                                    const checkRoom = await databases.listDocuments(
                                        DATABASE_ID,
                                        ROOMS_COLLECTION_ID,
                                        [
                                            Query.contains('participant_ids', user.$id),
                                            Query.contains('participant_ids', profile.id)
                                        ]
                                    );

                                    if (checkRoom.total > 0) {
                                        const room = checkRoom.documents[0];
                                        router.push({
                                            pathname: `/chat/${room.$id}`,
                                            params: {
                                                name: profile.full_name || '',
                                                username: profile.username || ''
                                            }
                                        } as any);
                                        return;
                                    }

                                    const newRoom = await databases.createDocument(
                                        DATABASE_ID,
                                        ROOMS_COLLECTION_ID,
                                        ID.unique(),
                                        {
                                            participant_ids: [user.$id, profile.id],
                                            last_message: 'New conversation started',
                                            last_message_at: new Date().toISOString()
                                        }
                                    );

                                    router.push({
                                        pathname: `/chat/${newRoom.$id}`,
                                        params: {
                                            name: profile.full_name || '',
                                            username: profile.username || ''
                                        }
                                    } as any);
                                } catch (error: any) {
                                    showToast(error.message || 'Failed to open chat', 'error');
                                } finally {
                                    setActionLoading(false);
                                }
                            } else {
                                showToast('Friends only! 🤝 Be buddies first.', 'info');
                            }
                        }}
                    >
                        <Ionicons name="chatbubble-outline" size={20} color={colors.text} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Posts Section Header */}
            <View style={styles.postsSection}>
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Posts</Text>
                    <Text style={styles.postCountText}>{posts.length} {posts.length === 1 ? 'post' : 'posts'}</Text>
                </View>

                {loadingPosts && posts.length === 0 && (
                    <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 20 }} />
                )}

                {!loadingPosts && posts.length === 0 && (
                    <View style={styles.emptyPostsContent}>
                        <Ionicons name="images-outline" size={48} color="#e5e7eb" />
                        <Text style={styles.emptyText}>No posts yet</Text>
                    </View>
                )}
            </View>
        </View >
    );

    const renderItem = ({ item: post }: { item: any }) => (
        <PostCard
            post={post}
            isActive={post.id === activePostId}
            onRefresh={fetchUserPosts}
        />
    );

    if (loading) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <ActivityIndicator size="large" color={colors.primary} />
            </SafeAreaView>
        );
    }

    if (!profile) {
        return (
            <SafeAreaView style={styles.centerContainer}>
                <Text>User not found</Text>
                <TouchableOpacity onPress={() => router.back()}>
                    <Text style={{ marginTop: 20, color: '#3b82f6' }}>Go Back</Text>
                </TouchableOpacity>
            </SafeAreaView>
        );
    }

    const displayName = profile.full_name || profile.username || 'Member';

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>@{profile.username}</Text>
                <TouchableOpacity style={styles.moreButton} onPress={handleMoreOptions}>
                    <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
                </TouchableOpacity>
            </View>

            {blockStatus ? (
                <View style={styles.blockedBanner}>
                    <Ionicons name="ban" size={40} color={colors.textMuted} />
                    <Text style={[styles.blockedTitle, { color: colors.text }]}>You blocked this user</Text>
                    <Text style={[styles.blockedSub, { color: colors.textMuted }]}>Their content is hidden. You can unblock them from the options menu above.</Text>
                    <TouchableOpacity style={[styles.unblockBtn, { borderColor: colors.border }]} onPress={handleUnblock}>
                        <Text style={[styles.unblockBtnText, { color: colors.text }]}>Unblock</Text>
                    </TouchableOpacity>
                </View>
            ) : (
                <FlatList
                    data={posts}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.id}
                    ListHeaderComponent={renderHeader}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                    onViewableItemsChanged={onViewableItemsChanged}
                    viewabilityConfig={viewabilityConfig}
                    refreshing={loadingPosts && posts.length > 0}
                    onRefresh={fetchUserPosts}
                />
            )}
        </SafeAreaView>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 10,
        backgroundColor: colors.background,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: isDark ? 0.3 : 0.05,
        shadowRadius: 5,
        elevation: 1,
    },
    headerTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    moreButton: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    scrollContent: {
        paddingBottom: 40,
    },
    profileCard: {
        backgroundColor: colors.surface,
        padding: 30,
        alignItems: 'center',
        marginBottom: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isDark ? 0.2 : 0.05,
        shadowRadius: 10,
        elevation: 3,
    },
    avatarContainer: {
        marginBottom: 16,
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
        borderWidth: 3,
        borderColor: colors.border,
    },
    profileName: {
        fontSize: 24,
        fontWeight: '800',
        color: colors.text,
        marginBottom: 8,
        textAlign: 'center',
    },
    rankContainer: {
        marginBottom: 16,
        alignItems: 'center',
    },
    rankBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        gap: 6,
    },
    rankText: {
        fontSize: 12,
        fontWeight: '800',
        color: '#000',
        textTransform: 'uppercase',
    },
    starsContainer: {
        flexDirection: 'row',
        gap: 2,
        marginTop: 4,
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
    statsContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 24,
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
    bioContainer: {
        marginBottom: 24,
        paddingHorizontal: 10,
    },
    bioText: {
        fontSize: 15,
        color: colors.text,
        textAlign: 'center',
        lineHeight: 22,
        opacity: 0.8,
    },
    actionRow: {
        flexDirection: 'row',
        gap: 12,
        width: '100%',
        justifyContent: 'center',
    },
    followBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 40,
        paddingVertical: 12,
        borderRadius: 25,
        minWidth: 140,
        alignItems: 'center',
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.2 : 0.3,
        shadowRadius: 8,
        elevation: 4,
    },
    followBtnText: {
        fontWeight: '700',
        color: '#000',
    },
    requestedBtn: {
        backgroundColor: colors.input,
        paddingHorizontal: 40,
        paddingVertical: 12,
        borderRadius: 25,
        minWidth: 140,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    requestedBtnText: {
        fontWeight: '700',
        color: colors.textMuted,
    },
    acceptBtn: {
        backgroundColor: colors.text,
        paddingHorizontal: 40,
        paddingVertical: 12,
        borderRadius: 25,
        minWidth: 140,
        alignItems: 'center',
    },
    acceptBtnText: {
        fontWeight: '700',
        color: colors.background,
    },
    friendsBtn: {
        backgroundColor: isDark ? 'transparent' : '#ffffff',
        paddingHorizontal: 40,
        paddingVertical: 12,
        borderRadius: 25,
        minWidth: 140,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: colors.success,
    },
    friendsBtnText: {
        fontWeight: '700',
        color: colors.success,
    },
    messageBtn: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyText: {
        marginTop: 12,
        fontSize: 16,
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
        paddingHorizontal: 24,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: colors.text,
    },
    postCountText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.textMuted,
    },
    postsList: {
        // Full width container
    },
    interactionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
    },
    interactionText: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
    },
    captionContainer: {
        marginTop: 2,
    },
    captionText: {
        fontSize: 14,
        color: colors.text,
        lineHeight: 20,
        opacity: 0.9,
    },
    captionUser: {
        fontWeight: '700',
        color: colors.text,
    },
    emptyPostsContent: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 60,
    },
    blockedBanner: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 40,
        gap: 12,
    },
    blockedTitle: {
        fontSize: 18,
        fontWeight: '800',
        textAlign: 'center',
        marginTop: 8,
    },
    blockedSub: {
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
    },
    unblockBtn: {
        marginTop: 8,
        paddingHorizontal: 24,
        paddingVertical: 10,
        borderRadius: 20,
        borderWidth: 1,
    },
    unblockBtnText: {
        fontSize: 15,
        fontWeight: '700',
    },
});
