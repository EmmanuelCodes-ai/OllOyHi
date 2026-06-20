import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    RefreshControl,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { databases } from '../../lib/appwrite';
import { APPWRITE_CONFIG } from '../../constants/AppwriteConfig';
import RankBadge from '../../components/RankBadge';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    MESSAGES: MESSAGES_COLLECTION_ID,
    FRIENDSHIPS: FRIENDSHIPS_COLLECTION_ID,
    PROFILES: PROFILES_COLLECTION_ID,
    NOTIFICATIONS: NOTIFICATIONS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

export default function FriendRequestsScreen() {
    const { user, profile, rank, refreshProfile } = useAuth();
    const { colors, isDark } = useTheme();
    const router = useRouter();
    const [requests, setRequests] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionId, setActionId] = useState<string | null>(null);
    const [unreadCount, setUnreadCount] = useState(0);
    const [suggestions, setSuggestions] = useState<any[]>([]);
    const [loadingSuggestions, setLoadingSuggestions] = useState(false);

    const fetchUnreadCount = async () => {
        if (!user?.$id) return;
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                [
                    Query.equal('is_read', false),
                    Query.equal('receiver_id', user.$id)
                ]
            );
            setUnreadCount(response.total || 0);
        } catch (error) {
            console.error('Error in Appwrite fetchUnreadCount:', error);
        }
    };

    const fetchRequests = async () => {
        try {
            if (!user?.$id) return;
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.equal('friend_id', user.$id),
                    Query.equal('status', 'pending'),
                    Query.orderDesc('$createdAt')
                ]
            );
            const data = response.documents;
            const enrichedRequests = await Promise.all(data.map(async (req: any) => {
                try {
                    const senderProfile = await databases.getDocument(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        req.user_id
                    );
                    return {
                        ...req,
                        id: req.$id,
                        profiles: { ...senderProfile, id: senderProfile.$id }
                    };
                } catch (e) {
                    return { ...req, id: req.$id, profiles: null };
                }
            }));
            setRequests(enrichedRequests.filter(r => r.profiles !== null));
        } catch (error) {
            console.error('Error fetching friend requests:', error);
        }
    };

    const fetchSuggestions = async () => {
        if (!user?.$id) return;
        setLoadingSuggestions(true);
        try {
            // Get already related users (including researchers and ourselves)
            const friendshipsResponse = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.or([
                        Query.equal('user_id', user.$id),
                        Query.equal('friend_id', user.$id)
                    ]),
                    Query.limit(100)
                ]
            );

            const relatedIds = friendshipsResponse.documents.map((f: any) => 
                f.user_id === user.$id ? f.friend_id : f.user_id
            );
            relatedIds.push(user.$id); // Don't suggest ourselves

            // Get some profiles as suggestions
            const profilesResponse = await databases.listDocuments(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                [
                    Query.notEqual('$id', user.$id), // Exclude self
                    Query.limit(25) // Fetch more than needed to account for filtering
                ]
            );

            // Filter out related users client-side
            const filtered = profilesResponse.documents
                .filter(p => !relatedIds.includes(p.$id))
                .slice(0, 10);

            setSuggestions(filtered.map(p => ({ ...p, id: p.$id })));
        } catch (error) {
            console.error('Error fetching suggestions:', error);
        } finally {
            setLoadingSuggestions(false);
        }
    };

    const fetchAllData = async () => {
        setLoading(true);
        await Promise.all([
            fetchRequests(),
            fetchSuggestions(),
            fetchUnreadCount()
        ]);
        setLoading(false);
        setRefreshing(false);
    };

    useEffect(() => {
        if (user) {
            fetchAllData();
        }
    }, [user]);

    const sendFriendRequest = async (targetUserId: string) => {
        if (!user?.$id) return;
        setActionId(targetUserId);
        try {
            const friendship = await databases.createDocument(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                ID.unique(),
                {
                    user_id: user.$id,
                    friend_id: targetUserId,
                    status: 'pending'
                }
            );
            
            // Create notification
            await databases.createDocument(
                DATABASE_ID,
                NOTIFICATIONS_COLLECTION_ID,
                ID.unique(),
                {
                    user_id: targetUserId,
                    actor_id: user.$id,
                    type: 'friend_request'
                }
            );

            // Update suggestions list - instead of removing, mark as pending
            setSuggestions(prev => prev.map(s => 
                s.id === targetUserId ? { ...s, requestId: friendship.$id } : s
            ));
            alert('Friend request sent!');
        } catch (error) {
            console.error('Error sending friend request:', error);
        } finally {
            setActionId(null);
        }
    };

    const cancelFriendRequest = async (requestId: string, targetUserId: string) => {
        if (!user?.$id) return;
        setActionId(targetUserId);
        try {
            await databases.deleteDocument(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                requestId
            );
            
            // Delete associated notification (optional but cleaner)
            // For now, just update local state
            setSuggestions(prev => prev.map(s => 
                s.id === targetUserId ? { ...s, requestId: undefined } : s
            ));
            alert('Friend request cancelled.');
        } catch (error) {
            console.error('Error cancelling friend request:', error);
        } finally {
            setActionId(null);
        }
    };

    const handleRemoveSuggestion = (targetUserId: string) => {
        setSuggestions(prev => prev.filter(s => s.id !== targetUserId));
    };

    const handleAction = async (requestId: string, action: 'accepted' | 'declined') => {
        if (!user?.$id) return;
        setActionId(requestId);
        try {
            if (action === 'accepted') {
                await databases.updateDocument(
                    DATABASE_ID,
                    FRIENDSHIPS_COLLECTION_ID,
                    requestId,
                    { status: 'accepted' }
                );

                // Update friend counts
                const request = requests.find(r => r.id === requestId);
                if (request) {
                    const profile1 = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id);
                    const profile2 = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, request.user_id);

                    await Promise.all([
                        databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id, { friend_count: (profile1.friend_count || 0) + 1 }),
                        databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, request.user_id, { friend_count: (profile2.friend_count || 0) + 1 })
                    ]);
                }

                // Create Notification
                if (request) {
                    await databases.createDocument(
                        DATABASE_ID,
                        NOTIFICATIONS_COLLECTION_ID,
                        ID.unique(),
                        {
                            user_id: request.user_id,
                            actor_id: user.$id,
                            type: 'friend_accept'
                        }
                    );
                }
            } else {
                await databases.deleteDocument(
                    DATABASE_ID,
                    FRIENDSHIPS_COLLECTION_ID,
                    requestId
                );
            }

            // Remove from list
            setRequests(prev => prev.filter(req => req.id !== requestId));
            refreshProfile();
        } catch (error) {
            console.error(`Error ${action} friend request in Appwrite:`, error);
        } finally {
            setActionId(null);
        }
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const renderRequestItem = ({ item }: { item: any }) => (
        <View style={styles.requestItem}>
            <TouchableOpacity
                style={styles.userInfo}
                onPress={() => router.push(`/user/${item.profiles.id}` as any)}
            >
                <Image
                    source={{ uri: item.profiles.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(item.profiles.full_name || item.profiles.username)}&background=D4FF31&color=000` }}
                    style={styles.avatar}
                />
                <View style={styles.userDetails}>
                    <Text style={styles.userName}>{item.profiles.full_name || item.profiles.username}</Text>
                    <Text style={styles.userUsername}>@{item.profiles.username}</Text>
                </View>
            </TouchableOpacity>

            <View style={styles.actions}>
                <TouchableOpacity
                    style={[styles.actionBtn, styles.acceptBtn]}
                    onPress={() => handleAction(item.id, 'accepted')}
                    disabled={!!actionId}
                >
                    {actionId === item.id ? (
                        <ActivityIndicator size="small" color="#000" />
                    ) : (
                        <>
                            <Ionicons name="person-add" size={18} color="#000" />
                            <Text style={styles.actionText}>Accept</Text>
                        </>
                    )}
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.actionBtn, styles.declineBtn]}
                    onPress={() => handleAction(item.id, 'declined')}
                    disabled={!!actionId}
                >
                    <Text style={[styles.actionText, styles.declineText]}>Decline</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    const renderSuggestionItem = (item: any) => (
        <View style={styles.requestItem} key={item.id}>
            <TouchableOpacity
                style={styles.userInfo}
                onPress={() => router.push(`/user/${item.id}` as any)}
            >
                <Image
                    source={{ uri: item.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(item.full_name || item.username)}&background=D4FF31&color=000` }}
                    style={styles.avatar}
                />
                <View style={styles.userDetails}>
                    <Text style={styles.userName}>{item.full_name || item.username}</Text>
                    <Text style={styles.userUsername}>@{item.username}</Text>
                </View>
            </TouchableOpacity>

            <View style={styles.actions}>
                {item.requestId ? (
                    <TouchableOpacity
                        style={[styles.actionBtn, styles.declineBtn]}
                        onPress={() => cancelFriendRequest(item.requestId, item.id)}
                        disabled={!!actionId}
                    >
                        {actionId === item.id ? (
                            <ActivityIndicator size="small" color={colors.error} />
                        ) : (
                            <>
                                <Ionicons name="close-circle-outline" size={18} color={colors.error} />
                                <Text style={[styles.actionText, styles.declineText]}>Cancel Request</Text>
                            </>
                        )}
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity
                        style={[styles.actionBtn, styles.acceptBtn]}
                        onPress={() => sendFriendRequest(item.id)}
                        disabled={!!actionId}
                    >
                        {actionId === item.id ? (
                            <ActivityIndicator size="small" color="#000" />
                        ) : (
                            <>
                                <Ionicons name="person-add" size={18} color="#000" />
                                <Text style={styles.actionText}>Add Friend</Text>
                            </>
                        )}
                    </TouchableOpacity>
                )}
                {!item.requestId && (
                    <TouchableOpacity
                        style={[styles.actionBtn, styles.declineBtn]}
                        onPress={() => handleRemoveSuggestion(item.id)}
                        disabled={!!actionId}
                    >
                        <Text style={[styles.actionText, styles.declineText]}>Remove</Text>
                    </TouchableOpacity>
                )}
            </View>
        </View>
    );

    const renderHeader = () => (
        <View style={styles.headerSub}>
            <Text style={styles.headerTitle}>{requests.length > 0 ? 'Friend Requests' : ''}</Text>
        </View>
    );

    const renderFooter = () => (
        <View style={styles.suggestionsSection}>
            <View style={styles.headerSub}>
                <Text style={styles.headerTitle}>People You May Know</Text>
            </View>
            <View style={styles.listContent}>
                {loadingSuggestions && suggestions.length === 0 ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                    suggestions.map(item => renderSuggestionItem(item))
                )}
                {!loadingSuggestions && suggestions.length === 0 && (
                    <Text style={styles.noSuggestionsText}>No suggestions at the moment.</Text>
                )}
            </View>
        </View>
    );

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
                    onPress={() => fetchAllData()}
                >
                    <Ionicons name="people" size={26} color={colors.primary} />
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
                    onPress={() => router.push('/profile' as any)}
                >
                    <Ionicons name="person-outline" size={26} color={colors.text} />
                </TouchableOpacity>
            </View>

            <FlatList
                data={requests}
                keyExtractor={item => item.id}
                renderItem={renderRequestItem}
                contentContainerStyle={styles.listContent}
                ListHeaderComponent={renderHeader}
                ListFooterComponent={renderFooter}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={fetchAllData} colors={[colors.primary]} tintColor={colors.primary} />
                }
                ListEmptyComponent={
                    <View style={styles.emptyContainer}>
                        <View style={styles.emptyIconContainer}>
                            <Ionicons name="people-outline" size={48} color={colors.textMuted} />
                        </View>
                        <Text style={styles.emptyTitle}>No New Requests</Text>
                        <Text style={styles.emptySubtitle}>When people send you friend requests, they will appear here.</Text>
                    </View>
                }
            />
        </SafeAreaView>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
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
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        padding: 20,
        flexGrow: 1,
    },
    requestItem: {
        backgroundColor: colors.surface,
        padding: 16,
        borderRadius: 24,
        marginBottom: 16,
        borderWidth: 1,
        borderColor: colors.border,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: isDark ? 0.3 : 0.05,
        shadowRadius: 10,
        elevation: 2,
    },
    userInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    avatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: colors.input,
    },
    userDetails: {
        marginLeft: 12,
    },
    userName: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    userUsername: {
        fontSize: 14,
        color: colors.textMuted,
    },
    actions: {
        flexDirection: 'row',
        gap: 12,
        marginTop: 16,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: 16,
    },
    actionBtn: {
        flex: 1,
        height: 48,
        borderRadius: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    acceptBtn: {
        backgroundColor: colors.primary,
    },
    declineBtn: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    actionText: {
        fontSize: 15,
        fontWeight: '700',
        color: '#000',
    },
    declineText: {
        color: colors.error,
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 60,
        paddingHorizontal: 40,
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
    suggestionsSection: {
        marginTop: 10,
        paddingBottom: 40,
    },
    noSuggestionsText: {
        fontSize: 14,
        color: colors.textMuted,
        textAlign: 'center',
        marginTop: 20,
        fontStyle: 'italic',
    },
});
