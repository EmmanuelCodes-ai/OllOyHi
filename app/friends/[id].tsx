import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../context/ThemeContext';
import { databases } from '../../lib/appwrite';

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const PROFILES_COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles';
const FRIENDSHIPS_COLLECTION_ID = 'friendships';

export default function FriendsListScreen() {
    const { id } = useLocalSearchParams();
    const { colors, isDark } = useTheme();
    const router = useRouter();
    const [friends, setFriends] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [profile, setProfile] = useState<any>(null);

    const fetchData = async () => {
        try {
            if (!id) return;

            // Fetch target user profile for header
            try {
                const userData = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, id as string);
                if (userData) setProfile(userData);
            } catch (e) { }

            // Fetch friends
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.equal('status', 'accepted'),
                    Query.or([
                        Query.equal('user_id', id as string),
                        Query.equal('friend_id', id as string)
                    ]),
                    Query.limit(100)
                ]
            );

            // --- Optimized Profile Fetching (Batch) ---
            const friendIds = response.documents.map((f: any) => f.user_id === id ? f.friend_id : f.user_id);
            let friendProfiles: any[] = [];

            if (friendIds.length > 0) {
                try {
                    const profilesResponse = await databases.listDocuments(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        [Query.equal('$id', friendIds)]
                    );
                    friendProfiles = profilesResponse.documents.map(prof => ({ ...prof, id: prof.$id }));
                } catch (pe) {
                    console.warn('Error batch fetching profiles for friends:', pe);
                }
            }

            setFriends(friendProfiles.filter(p => p !== null));
        } catch (error) {
            console.error('Error fetching friends in Appwrite:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [id]);

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const renderFriendItem = ({ item }: { item: any }) => (
        <TouchableOpacity
            style={styles.friendItem}
            activeOpacity={0.7}
            onPress={() => router.push(`/user/${item.id}` as any)}
        >
            <Image
                source={{ uri: item.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(item.full_name || item.username)}&background=D4FF31&color=000` }}
                style={styles.avatar}
            />
            <View style={styles.friendDetails}>
                <Text style={styles.friendName}>{item.full_name || item.username}</Text>
                <Text style={styles.friendUsername}>@{item.username}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.headerTitleContainer}>
                    <Text style={styles.headerTitle}>Friends</Text>
                    {profile && <Text style={styles.headerSubtitle}>@{profile.username}</Text>}
                </View>
                <View style={{ width: 40 }} />
            </View>

            {loading ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={friends}
                    keyExtractor={(item, index) => item?.id || index.toString()}
                    renderItem={renderFriendItem}
                    contentContainerStyle={styles.listContent}
                    refreshControl={
                        <RefreshControl refreshing={refreshing} onRefresh={fetchData} colors={[colors.primary]} tintColor={colors.primary} />
                    }
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <View style={styles.emptyIconContainer}>
                                <Ionicons name="people-outline" size={48} color={colors.textMuted} />
                            </View>
                            <Text style={styles.emptyTitle}>No Friends Yet</Text>
                            <Text style={styles.emptySubtitle}>When this user makes some friends, they'll appear here.</Text>
                        </View>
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
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingVertical: 15,
        backgroundColor: colors.background,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerTitleContainer: {
        alignItems: 'center',
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    headerSubtitle: {
        fontSize: 12,
        color: colors.textMuted,
        fontWeight: '500',
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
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
    friendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        padding: 12,
        borderRadius: 16,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.border,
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
        backgroundColor: colors.input,
    },
    friendDetails: {
        flex: 1,
        marginLeft: 12,
    },
    friendName: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    friendUsername: {
        fontSize: 14,
        color: colors.textMuted,
    },
    emptyContainer: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 100,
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
});
