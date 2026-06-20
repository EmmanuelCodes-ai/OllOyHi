import { Ionicons } from '@expo/vector-icons';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    Modal,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { client, databases } from '../../lib/appwrite';

import { APPWRITE_CONFIG } from '../../constants/AppwriteConfig';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    ROOMS: ROOMS_COLLECTION_ID,
    MESSAGES: MESSAGES_COLLECTION_ID,
    PROFILES: PROFILES_COLLECTION_ID,
    FRIENDSHIPS: FRIENDSHIPS_COLLECTION_ID,
    BLOCKS: BLOCKS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

export default function ChatListScreen() {
    const { user, onlineUsers } = useAuth();
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const { showToast } = useToast();

    // Helper to check if a user is online
    const isOnline = (userObj: any) => {
        if (!userObj) return false;
        const uid = userObj.id || userObj.$id;
        if (onlineUsers[uid] !== undefined) return !!onlineUsers[uid];
        
        const lastSeen = userObj?.last_seen_at || userObj?.$updatedAt;
        if (!lastSeen) return false;
        try {
            const diffMs = Date.now() - new Date(lastSeen).getTime();
            return diffMs < 3 * 60 * 1000;
        } catch (e) {
            return false;
        }
    };

    const getOfflineTime = (userObj: any) => {
        const timeToUse = userObj?.last_seen_at || userObj?.$updatedAt;
        if (!timeToUse) return '';
        try {
            const diffSecs = Math.floor((Date.now() - new Date(timeToUse).getTime()) / 1000);
            if (diffSecs < 60) return '';
            if (diffSecs < 3600) return `${Math.floor(diffSecs / 60)}m`;
            if (diffSecs < 86400) return `${Math.floor(diffSecs / 3600)}h`;
            return `${Math.floor(diffSecs / 86400)}d`;
        } catch (e) {
            return '';
        }
    };

    const [rooms, setRooms] = useState<any[]>([]);
    const [allUsers, setAllUsers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [blockedIds, setBlockedIds] = useState<string[]>([]);

    // New Chat Modal states
    const [modalVisible, setModalVisible] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [searching, setSearching] = useState(false);

    const fetchAllUsers = async () => {
        try {
            if (!user?.$id) return;

            // 1. Get friend IDs from friendships collection
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.or([
                        Query.equal('user_id', user.$id),
                        Query.equal('friend_id', user.$id)
                    ]),
                    Query.equal('status', 'accepted')
                ]
            );

            const friendIds = response.documents.map((f: any) => f.user_id === user.$id ? f.friend_id : f.user_id);

            if (friendIds.length === 0) {
                setAllUsers([]);
                return;
            }

            // 2. Fetch profiles for friends
            const profilesResponse = await databases.listDocuments(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                [
                    Query.equal('$id', friendIds),
                    Query.orderAsc('username')
                ]
            );

            setAllUsers(profilesResponse.documents.map((p: any) => ({ ...p, id: p.$id })) || []);
        } catch (error) {
            console.error('Error fetching friends for chat in Appwrite:', error);
        }
    };

    const fetchRooms = async () => {
        try {
            if (!user?.$id) return;
            setLoading(true);

            // Fetch rooms where current user is a participant
            const roomsRes = await databases.listDocuments(
                DATABASE_ID,
                ROOMS_COLLECTION_ID,
                [Query.contains('participant_ids', user.$id)]
            );

            const roomsResDocuments = roomsRes.documents;

            // --- Optimized Participant Fetching (Batch) ---
            const participantIds = [...new Set(roomsResDocuments.flatMap(room => room.participant_ids))].filter(id => id !== user.$id);
            let profileMap: Record<string, any> = {};

            if (participantIds.length > 0) {
                try {
                    const profilesResponse = await databases.listDocuments(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        [Query.equal('$id', participantIds)]
                    );
                    profilesResponse.documents.forEach(p => {
                        profileMap[p.$id] = p;
                    });
                } catch (pe) {
                    console.warn('Error batch fetching participants for chat rooms:', pe);
                }
            }

            const fetchedRooms = roomsResDocuments.map((room: any) => {
                const otherId = room.participant_ids.find((id: string) => id !== user.$id);
                const otherParticipant = otherId ? profileMap[otherId] : null;

                return {
                    ...room,
                    id: room.$id,
                    otherParticipant: otherParticipant ? { ...otherParticipant, id: otherParticipant.$id } : null
                };
            });

            setRooms(fetchedRooms.sort((a, b) => 
                new Date(b.last_message_at || b.$updatedAt).getTime() - 
                new Date(a.last_message_at || a.$updatedAt).getTime()
            ));
        } catch (error: any) {
            console.error('Error fetching rooms from Appwrite:', error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (!user) {
            // If user is null (not logged in), don't keep spinner forever
            setLoading(false);
            return;
        }
        fetchAllUsers();
        fetchRooms();
    }, [user]);

    // 3. Realtime updates for Rooms (Last Message etc.)
    useEffect(() => {
        if (!user?.$id) return;

        const unsubscribe = client.subscribe(
            `databases.${DATABASE_ID}.collections.${ROOMS_COLLECTION_ID}.documents`,
            (response: any) => {
                // If the room involves the current user, refresh the list
                if (response.payload.participant_ids?.includes(user.$id)) {
                    fetchRooms();
                }
            }
        );

        return () => unsubscribe();
    }, [user?.$id]);

    const searchUsers = (query: string) => {
        const trimmedQuery = query.trim().toLowerCase();
        if (!trimmedQuery) {
            setSearchResults([]);
            return;
        }

        // Filter search results from the already loaded friends (allUsers)
        const filtered = allUsers.filter(u => 
            (u.username && u.username.toLowerCase().includes(trimmedQuery)) ||
            (u.full_name && u.full_name.toLowerCase().includes(trimmedQuery))
        );

        setSearchResults(filtered);
    };

    const startChat = async (otherUser: any) => {
        try {
            if (!user?.$id) return;
            const otherUserId = otherUser.$id || otherUser.id;

            // 1. Check if room already exists
            const existingRooms = await databases.listDocuments(
                DATABASE_ID,
                ROOMS_COLLECTION_ID,
                [
                    Query.contains('participant_ids', user.$id),
                    Query.contains('participant_ids', otherUserId)
                ]
            );

            let roomId;
            if (existingRooms.documents.length > 0) {
                roomId = existingRooms.documents[0].$id;
            } else {
                // 2. Create new room if it doesn't exist
                const newRoom = await databases.createDocument(
                    DATABASE_ID,
                    ROOMS_COLLECTION_ID,
                    ID.unique(),
                    {
                        participant_ids: [user.$id, otherUserId],
                        last_message: 'Start a conversation',
                        last_message_at: new Date().toISOString()
                        // created_at is handled by Appwrite as $createdAt
                    }
                );
                roomId = newRoom.$id;
            }

            setModalVisible(false);
            router.push({
                pathname: `/chat/${roomId}`,
                params: {
                    name: otherUser.full_name || '',
                    username: otherUser.username || ''
                }
            } as any);
        } catch (error: any) {
            console.error('Error starting chat in Appwrite:', error);
            showToast('Chat Error! 💬 Could not create the room. 🔧', 'error');
        }
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const renderRoomItem = ({ item }: { item: any }) => {
        const lastMsg = item.actualLastMsg;
        const msgText = lastMsg ? lastMsg.content : (item.last_message || 'Start a conversation');
        const isMyLastMsg = lastMsg && lastMsg.sender_id === user?.id;

        return (
            <TouchableOpacity
                style={styles.roomItem}
                onPress={() => router.push({
                    pathname: `/chat/${item.id}`,
                    params: {
                        name: item.otherParticipant?.full_name || '',
                        username: item.otherParticipant?.username || ''
                    }
                } as any)}
            >
                <View>
                    <Image
                        source={
                            item.otherParticipant?.avatar_url
                                ? { uri: item.otherParticipant.avatar_url }
                                : { uri: `https://ui-avatars.com/api/?name=${item.otherParticipant?.username || 'user'}` }
                        }
                        style={styles.avatar}
                    />
                    {isOnline(item.otherParticipant) ? (
                        <View style={styles.onlineBadgeSmall} />
                    ) : (
                        <View style={styles.offlineBadgeSmall}>
                            <Text style={styles.offlineBadgeText}>{getOfflineTime(item.otherParticipant)}</Text>
                        </View>
                    )}
                </View>
                <View style={[styles.roomInfo, { flex: 1, paddingRight: 10 }]}>
                    <View style={styles.roomHeader}>
                        <Text style={styles.userName}>
                            {item.otherParticipant?.full_name || item.otherParticipant?.username || 'user'}
                        </Text>
                        <Text style={styles.timeText}>
                            {(item.last_message_at || item.$updatedAt) ? new Date(item.last_message_at || item.$updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 2 }}>
                        {isMyLastMsg && (
                            <Ionicons
                                name={lastMsg.is_read ? "checkmark-done" : "checkmark"}
                                size={14}
                                color={lastMsg.is_read ? colors.primary : colors.textMuted}
                                style={{ marginRight: 4 }}
                            />
                        )}
                        <Text
                            style={[
                                styles.lastMessage,
                                { flex: 1 },
                                (!isMyLastMsg && lastMsg && !lastMsg.is_read) ? { fontWeight: 'bold', color: colors.text } : {}
                            ]}
                            numberOfLines={1}
                        >
                            {msgText}
                        </Text>
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    const renderHeader = () => (
        <View>
            <Text style={styles.sectionTitle}>Active Now</Text>
            <FlatList
                horizontal
                showsHorizontalScrollIndicator={false}
                data={allUsers.filter(u => isOnline(u))}
                keyExtractor={item => item.id}
                renderItem={({ item }) => (
                    <TouchableOpacity style={styles.activeUser} onPress={() => startChat(item)}>
                        <View>
                            <Image
                                source={item.avatar_url ? { uri: item.avatar_url } : { uri: `https://ui-avatars.com/api/?name=${item.username}` }}
                                style={styles.activeAvatar}
                            />
                            <View style={styles.onlineBadge} />
                        </View>
                        <Text style={styles.activeUserName} numberOfLines={1}>
                            {item.username}
                        </Text>
                    </TouchableOpacity>
                )}
                contentContainerStyle={styles.activeUsersContainer}
                ListEmptyComponent={<Text style={styles.noActiveText}>No users online</Text>}
            />
            <Text style={styles.sectionTitle}>Recent Chats</Text>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Messages</Text>
                <TouchableOpacity
                    style={styles.newChatBtn}
                    onPress={() => setModalVisible(true)}
                >
                    <Ionicons name="create-outline" size={24} color={colors.text} />
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={rooms}
                    keyExtractor={item => item.id}
                    renderItem={renderRoomItem}
                    ListHeaderComponent={renderHeader}
                    ListEmptyComponent={
                        <View style={styles.emptyContainer}>
                            <Ionicons name="chatbubbles-outline" size={64} color={isDark ? '#334155' : '#f3f4f6'} />
                            <Text style={styles.emptyText}>No recent messages</Text>
                            <TouchableOpacity
                                style={styles.startBtn}
                                onPress={() => setModalVisible(true)}
                            >
                                <Text style={styles.startBtnText}>Start a Chat</Text>
                            </TouchableOpacity>
                        </View>
                    }
                    contentContainerStyle={styles.listContent}
                    onRefresh={fetchRooms}
                    refreshing={loading}
                />
            )}

            {/* New Chat Modal */}
            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent={true}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>New Message</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.modalBody}>
                            <View style={styles.searchBar}>
                                <Ionicons name="search" size={20} color={colors.textMuted} />
                                <TextInput
                                    style={styles.searchInput}
                                    placeholder="Search users..."
                                    placeholderTextColor={colors.textMuted}
                                    value={searchQuery}
                                    onChangeText={(text) => {
                                        setSearchQuery(text);
                                        searchUsers(text);
                                    }}
                                    autoFocus
                                />
                            </View>

                            {searching ? (
                                <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />
                            ) : (
                                <FlatList
                                    data={searchResults}
                                    keyExtractor={item => item.id}
                                    renderItem={({ item }) => (
                                        <TouchableOpacity
                                            style={styles.userRow}
                                            onPress={() => startChat(item)}
                                        >
                                            <Image
                                                source={item.avatar_url ? { uri: item.avatar_url } : { uri: `https://ui-avatars.com/api/?name=${item.username}` }}
                                                style={styles.userAvatar}
                                            />
                                            <View style={styles.userInfoSmall}>
                                                <Text style={styles.userUsername}>@{item.username}</Text>
                                                {item.full_name ? <Text style={styles.userFullName}>{item.full_name}</Text> : null}
                                            </View>
                                        </TouchableOpacity>
                                    )}
                                    ListEmptyComponent={
                                        searchQuery ? (
                                            <Text style={styles.emptySearchResults}>No users found</Text>
                                        ) : null
                                    }
                                    style={styles.resultsList}
                                />
                            )}
                        </View>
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
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    backBtn: {
        width: 40,
    },
    newChatBtn: {
        width: 40,
        alignItems: 'flex-end',
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        paddingHorizontal: 20,
    },
    roomItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    avatar: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: colors.input,
    },
    onlineBadgeSmall: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        width: 14,
        height: 14,
        borderRadius: 7,
        backgroundColor: colors.success,
        borderWidth: 2,
        borderColor: colors.background,
    },
    offlineBadgeSmall: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        backgroundColor: colors.background,
        borderRadius: 10,
        paddingHorizontal: 4,
        paddingVertical: 1,
        borderWidth: 1,
        borderColor: colors.border,
        justifyContent: 'center',
        alignItems: 'center',
    },
    offlineBadgeText: {
        fontSize: 9,
        fontWeight: '700',
        color: colors.textMuted,
    },
    roomInfo: {
        flex: 1,
        marginLeft: 15,
    },
    roomHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 5,
    },
    userName: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    timeText: {
        fontSize: 12,
        color: colors.textMuted,
    },
    lastMessage: {
        fontSize: 14,
        color: colors.textMuted,
    },
    sectionTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 1,
        marginTop: 20,
        marginBottom: 15,
    },
    activeUsersContainer: {
        paddingBottom: 10,
    },
    activeUser: {
        alignItems: 'center',
        marginRight: 20,
        width: 70,
    },
    activeAvatar: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: colors.input,
    },
    onlineBadge: {
        position: 'absolute',
        bottom: 2,
        right: 2,
        width: 16,
        height: 16,
        borderRadius: 8,
        backgroundColor: colors.success,
        borderWidth: 3,
        borderColor: colors.background,
    },
    activeUserName: {
        fontSize: 12,
        color: colors.text,
        marginTop: 5,
        textAlign: 'center',
    },
    noActiveText: {
        fontSize: 14,
        color: colors.textMuted,
        fontStyle: 'italic',
        paddingVertical: 10,
    },
    emptyContainer: {
        marginTop: 50,
        alignItems: 'center',
    },
    emptyText: {
        marginTop: 10,
        fontSize: 16,
        color: colors.textMuted,
        marginBottom: 20,
    },
    startBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 30,
        paddingVertical: 12,
        borderRadius: 25,
    },
    startBtnText: {
        fontWeight: '700',
        color: '#000',
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: colors.background,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        height: '80%',
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: 20,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    modalBody: {
        flex: 1,
        padding: 20,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 50,
        gap: 10,
        borderWidth: 1,
        borderColor: colors.border,
    },
    searchInput: {
        flex: 1,
        fontSize: 16,
        color: colors.text,
    },
    resultsList: {
        marginTop: 10,
    },
    userRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
    },
    userAvatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.input,
    },
    userInfoSmall: {
        marginLeft: 12,
    },
    userUsername: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
    },
    userFullName: {
        fontSize: 13,
        color: colors.textMuted,
    },
    emptySearchResults: {
        textAlign: 'center',
        color: colors.textMuted,
        marginTop: 40,
    },
});

