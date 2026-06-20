import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import RankBadge from '../../components/RankBadge';

import { Query } from 'react-native-appwrite';
import { APPWRITE_CONFIG } from '../../constants/AppwriteConfig';
import { client, databases } from '../../lib/appwrite';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    MESSAGES: MESSAGES_COLLECTION_ID,
    FRIENDSHIPS: FRIENDSHIPS_COLLECTION_ID,
    NOTIFICATIONS: NOTIFICATIONS_COLLECTION_ID,
    PROFILES: PROFILES_COLLECTION_ID,
    POSTS: POSTS_COLLECTION_ID,
    BLOCKS: BLOCKS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

export default function NotificationsScreen() {
    const { user, profile, rank, refreshProfile } = useAuth();
    const { colors, isDark } = useTheme();
    const router = useRouter();
    const [notifications, setNotifications] = useState<any[]>([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [pendingRequestCount, setPendingRequestCount] = useState(0);
    const [refreshing, setRefreshing] = useState(false);
    const [blockedIds, setBlockedIds] = useState<string[]>([]);

    const fetchData = async () => {
        if (!user?.$id) return;
        try {
            // Count unread messages sent TO this user specifically
            const msgResponse = await databases.listDocuments(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                [
                    Query.equal('receiver_id', user.$id),
                    Query.equal('is_read', false),
                ]
            );
            setUnreadCount(msgResponse.total || 0);

            // Count pending requests
            const reqResponse = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.equal('friend_id', user.$id),
                    Query.equal('status', 'pending')
                ]
            );
            setPendingRequestCount(reqResponse.total || 0);

            // Fetch actual notifications
            const notifyResponse = await databases.listDocuments(
                DATABASE_ID,
                NOTIFICATIONS_COLLECTION_ID,
                [
                    Query.equal('user_id', user.$id),
                    Query.orderDesc('$createdAt'),
                    Query.limit(50)
                ]
            );

            const data = notifyResponse.documents;

            // --- Optimized Actor & Post Fetching (Batch) ---
            const actorIds = [...new Set(data.map(item => item.actor_id).filter(Boolean))];
            const postIds = [...new Set(data.map(item => item.post_id).filter(Boolean))];

            let actorMap: Record<string, any> = {};
            let postMap: Record<string, any> = {};

            await Promise.all([
                (async () => {
                    if (actorIds.length > 0) {
                        try {
                            const actorsResponse = await databases.listDocuments(DATABASE_ID, PROFILES_COLLECTION_ID, [Query.equal('$id', actorIds)]);
                            actorsResponse.documents.forEach(p => { actorMap[p.$id] = p; });
                        } catch (e) {
                            console.warn('Error batch fetching actors for notifications:', e);
                        }
                    }
                })(),
                (async () => {
                    if (postIds.length > 0) {
                        try {
                            const postsResponse = await databases.listDocuments(DATABASE_ID, POSTS_COLLECTION_ID, [Query.equal('$id', postIds)]);
                            postsResponse.documents.forEach(p => { postMap[p.$id] = p; });
                        } catch (e) {
                            console.warn('Error batch fetching posts for notifications:', e);
                        }
                    }
                })()
            ]);

            const enriched = data.map((item: any) => ({
                ...item,
                id: item.$id,
                created_at: item.$createdAt,
                actor: actorMap[item.actor_id] || null,
                post: postMap[item.post_id] || null
            }));

            // Fetch blocked users
            const blocksRes = await databases.listDocuments(DATABASE_ID, BLOCKS_COLLECTION_ID, [
                Query.or([
                    Query.equal('blocker_id', user.$id),
                    Query.equal('blocked_id', user.$id)
                ]),
                Query.limit(100)
            ]);
            const bIds = blocksRes.documents.map(b => b.blocker_id === user.$id ? b.blocked_id : b.blocker_id);
            setBlockedIds(bIds);

            // Filter notifications where actor is blocked
            const filtered = enriched.filter(n => !n.actor_id || !bIds.includes(n.actor_id));

            setNotifications(filtered);

        } catch (error) {
            console.error('Error fetching Appwrite data:', error);
        }
    };

    const markAllAsRead = async () => {
        if (!user?.$id) return;
        try {
            const unread = notifications.filter(n => !n.is_read);
            for (const n of unread) {
                await databases.updateDocument(DATABASE_ID, NOTIFICATIONS_COLLECTION_ID, n.id, { is_read: true });
            }
            fetchData();
        } catch (error) {
            console.error('Error marking as read in Appwrite:', error);
        }
    };

    useEffect(() => {
        if (!user?.$id) return;
        fetchData();

        // Subscription for real-time notifications
        const unsubscribe = client.subscribe(
            `databases.${DATABASE_ID}.collections.${NOTIFICATIONS_COLLECTION_ID}.documents`,
            (response: any) => {
                if (response.events.some((e: string) => e.includes('create'))) {
                    if (response.payload.user_id === user.$id) {
                        fetchData();
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    }
                }
            }
        );

        return () => {
            unsubscribe();
        };
    }, [user?.$id]);

    const styles = useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const renderNotificationIcon = (type: string) => {
        switch (type) {
            case 'like':
                return <Ionicons name="heart" size={12} color="#ff4b4b" />;
            case 'like_comment':
                return <Ionicons name="heart-circle" size={12} color="#f43f5e" />;
            case 'like_story':
                return <Ionicons name="heart" size={12} color="#ff4b4b" />;
            case 'comment':
                return <Ionicons name="chatbubble" size={11} color={colors.primary} />;
            case 'reply':
                return <Ionicons name="chatbubbles" size={11} color="#0ea5e9" />;
            case 'share':
                return <Ionicons name="paper-plane" size={11} color="#3b82f6" />;
            case 'friend_request':
                return <Ionicons name="people" size={11} color="#8b5cf6" />;
            case 'friend_accept':
                return <Ionicons name="person-add" size={11} color="#10b981" />;
            default:
                return <Ionicons name="notifications" size={11} color={colors.textMuted} />;
        }
    };

    const getNotificationText = (item: any) => {
        const actorName = item.actor?.full_name || item.actor?.username || 'Someone';
        switch (item.type) {
            case 'like':
                return `liked your post.`;
            case 'like_comment':
                return `liked your comment.`;
            case 'like_story':
                return `liked your story. ✨`;
            case 'comment':
                return `commented on your post.`;
            case 'reply':
                return `replied to a comment.`;
            case 'share':
                return `shared a post with you.`;
            case 'friend_request':
                return `sent you a friend request.`;
            case 'friend_accept':
                return `accepted your friend request!`;
            default:
                return `interacted with you.`;
        }
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

        if (diffInSeconds < 60) return 'now';
        if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m`;
        if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h`;
        if (diffInSeconds < 604800) return `${Math.floor(diffInSeconds / 86400)}d`;
        return date.toLocaleDateString();
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Top Bar - Logo & Search Row */}
            <View style={styles.topBar}>
                <View style={styles.logoContainer}>
                    <Text style={styles.logoText}>olloyhi</Text>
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
                            <Text style={styles.unreadBadgeText}>{pendingRequestCount}</Text>
                        </View>
                    )}
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => { }}
                >
                    <Ionicons name="notifications" size={26} color={colors.primary} />
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/chat' as any)}
                >
                    <Ionicons name="chatbubble-ellipses-outline" size={26} color={colors.text} />
                    {unreadCount > 0 && (
                        <View style={styles.unreadBadge}>
                            <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                        </View>
                    )}
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => router.push('/profile' as any)}
                >
                    <Ionicons name="person-outline" size={26} color={colors.text} />
                </TouchableOpacity>
            </View>

            <View style={styles.headerSub}>
                <View style={styles.headerRow}>
                    <Text style={styles.headerTitle}>Notifications</Text>
                    {notifications.some(n => !n.is_read) && (
                        <TouchableOpacity onPress={markAllAsRead}>
                            <Text style={styles.markReadText}>Mark all as read</Text>
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {notifications.length > 0 ? (
                <View style={styles.flex1}>
                    <ScrollView
                        contentContainerStyle={styles.notificationList}
                        showsVerticalScrollIndicator={false}
                    >
                        {notifications.map((item) => (
                            <TouchableOpacity
                                key={item.id}
                                style={[styles.notificationItem, !item.is_read && styles.unreadItem]}
                                onPress={() => {
                                    if (item.post_id) router.push(`/view-post?id=${item.post_id}` as any);
                                    else if (item.actor_id) router.push(`/user/${item.actor_id}` as any);
                                }}
                            >
                                <View style={styles.actorAvatarContainer}>
                                    <View style={styles.actorAvatar}>
                                        <Text style={styles.avatarInitial}>
                                            {(item.actor?.full_name || item.actor?.username || '?').charAt(0).toUpperCase()}
                                        </Text>
                                    </View>
                                    <View style={[styles.typeIconContainer, { backgroundColor: item.type === 'like' ? '#ff4b4b' : colors.primary }]}>
                                        {renderNotificationIcon(item.type)}
                                    </View>
                                </View>

                                <View style={styles.notificationContent}>
                                    <Text style={styles.notificationText}>
                                        <Text style={styles.boldText}>{item.actor?.username || 'Someone'}</Text>
                                        {' '}{getNotificationText(item)}
                                    </Text>
                                    <Text style={styles.notificationTime}>{formatTime(item.created_at)}</Text>
                                </View>

                                {(item.post?.image_url || item.post?.video_url) && (
                                    <View style={styles.postMediaPreview}>
                                        <Image
                                            source={{ uri: item.post.image_url || item.post.video_url }}
                                            style={[StyleSheet.absoluteFillObject]}
                                            contentFit="cover"
                                        />
                                    </View>
                                )}

                                {!item.is_read && <View style={styles.unreadDot} />}
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>
            ) : (
                <View style={styles.centerContainer}>
                    <View style={styles.emptyIconContainer}>
                        <Ionicons name="notifications-outline" size={48} color={colors.textMuted} />
                    </View>
                    <Text style={styles.emptyTitle}>No New Notifications</Text>
                    <Text style={styles.emptySubtitle}>Likes, comments, and other updates will appear here.</Text>
                </View>
            )}
        </SafeAreaView>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    flex1: {
        flex: 1,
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
        backgroundColor: colors.background,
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
        padding: 4,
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
        paddingHorizontal: 25,
        paddingVertical: 15,
        backgroundColor: colors.background,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: '800',
        color: colors.text,
        letterSpacing: -0.5,
    },
    headerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    markReadText: {
        fontSize: 13,
        color: colors.primary,
        fontWeight: '600',
    },
    notificationList: {
        paddingBottom: 100,
    },
    notificationItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 15,
        backgroundColor: colors.background,
        borderBottomWidth: 1,
        borderBottomColor: colors.border + '40',
    },
    unreadItem: {
        backgroundColor: isDark ? 'rgba(70, 160, 225, 0.05)' : 'rgba(70, 160, 225, 0.03)',
    },
    actorAvatarContainer: {
        position: 'relative',
        marginRight: 15,
    },
    actorAvatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
        overflow: 'hidden',
    },
    avatarInitial: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    typeIconContainer: {
        position: 'absolute',
        bottom: -2,
        right: -2,
        width: 20,
        height: 20,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 2,
        borderColor: colors.background,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
        elevation: 2,
    },
    notificationContent: {
        flex: 1,
    },
    notificationText: {
        fontSize: 15,
        color: colors.text,
        lineHeight: 20,
        marginBottom: 2,
    },
    boldText: {
        fontWeight: '700',
    },
    notificationTime: {
        fontSize: 12,
        color: colors.textMuted,
    },
    postMediaPreview: {
        width: 40,
        height: 40,
        borderRadius: 8,
        backgroundColor: colors.surface,
        marginLeft: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.border,
    },
    mediaPlaceholder: {
        flex: 1,
        backgroundColor: colors.primary + '20',
    },
    unreadDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: colors.primary,
        marginLeft: 10,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 40,
        paddingBottom: 100,
    },
    emptyIconContainer: {
        width: 100,
        height: 100,
        borderRadius: 50,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
        borderWidth: 1,
        borderColor: colors.border,
    },
    emptyTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: colors.text,
        marginBottom: 8,
    },
    emptySubtitle: {
        fontSize: 15,
        color: colors.textMuted,
        textAlign: 'center',
        lineHeight: 22,
    },
});
