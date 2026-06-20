import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Image,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getRankDetails, useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { databases } from '../../lib/appwrite';
import RankBadge from '../../components/RankBadge';

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const MESSAGES_COLLECTION_ID = 'messages';
const FRIENDSHIPS_COLLECTION_ID = 'friendships';
const BLOCKS_COLLECTION_ID = 'blocks';
const PROFILES_COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles';

export default function SearchScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const [searchQuery, setSearchQuery] = useState('');
    const [results, setResults] = useState<any[]>([]);
    const [loading, setLoading] = useState(false);
    const [blockedIds, setBlockedIds] = useState<string[]>([]);
    const { user, rank } = useAuth();
    const [unreadCount, setUnreadCount] = useState(0);
    const [pendingRequestCount, setPendingRequestCount] = useState(0);

    const fetchUnreadCount = async () => {
        if (!user?.$id) return;
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                [
                    Query.equal('is_read', false),
                    Query.notEqual('sender_id', user.$id)
                ]
            );
            setUnreadCount(response.total || 0);
        } catch (error) {
            console.error('Error in Appwrite fetchUnreadCount:', error);
        }
    };

    const fetchPendingRequestCount = async () => {
        if (!user?.$id) return;
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.equal('friend_id', user.$id),
                    Query.equal('status', 'pending')
                ]
            );
            setPendingRequestCount(response.total || 0);
        } catch (error) {
            console.error('Error in Appwrite fetchPendingRequestCount:', error);
        }
    };

    const fetchBlockList = async () => {
        if (!user?.$id) return;
        try {
            const res = await databases.listDocuments(
                DATABASE_ID,
                BLOCKS_COLLECTION_ID,
                [
                    Query.or([
                        Query.equal('blocker_id', user.$id),
                        Query.equal('blocked_id', user.$id)
                    ]),
                    Query.limit(100)
                ]
            );
            const ids = res.documents.map(b => b.blocker_id === user.$id ? b.blocked_id : b.blocker_id);
            setBlockedIds(ids);
        } catch (e) {
            console.error('Error fetching block list:', e);
        }
    };

    useEffect(() => {
        if (user) {
            fetchUnreadCount();
            fetchPendingRequestCount();
            fetchBlockList();
        }
    }, [user]);

    useEffect(() => {
        if (searchQuery.trim().length === 0) {
            setResults([]);
            setLoading(false);
            return;
        }

        const delayDebounceFn = setTimeout(() => {
            performSearch(searchQuery);
        }, 500);

        return () => clearTimeout(delayDebounceFn);
    }, [searchQuery]);

    const performSearch = async (query: string) => {
        const trimmedQuery = query.trim();
        if (trimmedQuery.length === 0) {
            setResults([]);
            setLoading(false);
            return;
        }

        setLoading(true);
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                [
                    Query.or([
                        Query.contains('username', trimmedQuery.toLowerCase()),
                        Query.contains('full_name', trimmedQuery)
                    ]),
                    Query.limit(50)
                ]
            );

            const data = response.documents
                .filter(doc => doc.$id !== user?.$id && !blockedIds.includes(doc.$id))
                .map(doc => ({
                    ...doc,
                    id: doc.$id
                }));

            setResults(data);
        } catch (error) {
            console.error('Appwrite Search error:', error);
        } finally {
            setLoading(false);
        }
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const renderUserItem = ({ item }: { item: any }) => (
        <TouchableOpacity
            style={styles.userItem}
            onPress={() => router.push(`/user/${item.id}` as any)}
            activeOpacity={0.7}
        >
            <Image
                source={{ uri: item.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(item.full_name || item.username)}&background=D4FF31&color=000&size=150` }}
                style={styles.avatar}
            />
            <View style={styles.userInfo}>
                <Text style={styles.fullName}>{item.full_name || 'Member'}</Text>
                <View style={styles.userMeta}>
                    <Text style={styles.username}>@{item.username || 'user'}</Text>
                    <View style={styles.dot} />
                    <Text style={styles.friendCount}>{item.post_count || 0} posts</Text>
                    <View style={styles.dot} />
                    <RankBadge rank={getRankDetails(item.points || 0)} />
                </View>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </TouchableOpacity>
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
                        onPress={() => { }}
                    >
                        <Ionicons name="search" size={26} color={colors.primary} />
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
                    onPress={() => router.push('/profile' as any)}
                >
                    <Ionicons name="person-outline" size={26} color={colors.text} />
                </TouchableOpacity>
            </View>

            <View style={styles.searchHeaderSub}>
                <View style={styles.searchBarWrapper}>
                    <Ionicons name="search" size={20} color={colors.textMuted} style={styles.searchIcon} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search for friends..."
                        placeholderTextColor={colors.textMuted}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {loading ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={results}
                    keyExtractor={(item) => item.id}
                    renderItem={renderUserItem}
                    contentContainerStyle={styles.listContent}
                    ListEmptyComponent={
                        searchQuery.trim().length > 0 ? (
                            <View style={styles.centerContainer}>
                                <Text style={styles.emptyText}>No friends found matching "{searchQuery}"</Text>
                            </View>
                        ) : (
                            <View style={styles.centerContainer}>
                                <Text style={styles.emptyText}>Start typing to search for friends</Text>
                            </View>
                        )
                    }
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
        marginTop: 4,
    },
    headerRankText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#000',
        textTransform: 'uppercase',
    },
    rankBadge: {
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 99,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginLeft: 10,
        marginTop: 5,
    },
    rankText: {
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
    searchHeaderSub: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 15,
        backgroundColor: colors.background,
    },
    searchBarWrapper: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 48,
        borderWidth: 1,
        borderColor: colors.border,
    },
    searchIcon: {
        marginRight: 8,
    },
    searchInput: {
        flex: 1,
        fontSize: 16,
        color: colors.text,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 50,
    },
    listContent: {
        paddingVertical: 10,
        paddingBottom: 40,
    },
    userItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
        backgroundColor: colors.surface,
        marginBottom: 8,
        borderRadius: 12,
        marginHorizontal: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: isDark ? 0.2 : 0.05,
        shadowRadius: 5,
        elevation: 1,
    },
    avatar: {
        width: 50,
        height: 50,
        borderRadius: 25,
        marginRight: 15,
    },
    userInfo: {
        flex: 1,
    },
    fullName: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    username: {
        fontSize: 14,
        color: colors.textMuted,
    },
    userMeta: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 2,
    },
    dot: {
        width: 3,
        height: 3,
        borderRadius: 1.5,
        backgroundColor: colors.border,
        marginHorizontal: 6,
    },
    friendCount: {
        fontSize: 13,
        color: colors.textMuted,
        fontWeight: '500',
    },
    emptyText: {
        fontSize: 14,
        color: colors.textMuted,
        textAlign: 'center',
    },
    rankMiniBadge: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 4,
    },
    rankMiniText: {
        fontSize: 10,
        fontWeight: '800',
        color: '#000',
        textTransform: 'uppercase',
    },
});
