import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Dimensions,
    FlatList,
    Modal,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming
} from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { databases } from '../lib/appwrite';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.7;

interface ShareBottomSheetProps {
    isVisible: boolean;
    onClose: () => void;
    post: any;
}

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const FRIENDSHIPS_COLLECTION_ID = 'friendships';
const PROFILES_COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles';
const ROOMS_COLLECTION_ID = 'rooms';
const MESSAGES_COLLECTION_ID = 'messages';
const NOTIFICATIONS_COLLECTION_ID = 'notifications';

export default function ShareBottomSheet({ isVisible, onClose, post }: ShareBottomSheetProps) {
    const { colors, isDark } = useTheme();
    const { user, awardXp } = useAuth();
    const translateY = useSharedValue(SCREEN_HEIGHT);
    const [friends, setFriends] = useState<any[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(false);
    const [sendingIds, setSendingIds] = useState<string[]>([]);
    const [sentIds, setSentIds] = useState<string[]>([]);
    const [mounted, setMounted] = useState(isVisible);
    const [hasAwardedXp, setHasAwardedXp] = useState(false);

    useEffect(() => {
        if (isVisible) {
            setMounted(true);
            translateY.value = withSpring(0, {
                damping: 20,
                stiffness: 90,
            });
            fetchFriends();
        } else {
            translateY.value = withTiming(SHEET_HEIGHT, {}, (finished) => {
                if (finished) {
                    runOnJS(setMounted)(false);
                    runOnJS(setHasAwardedXp)(false);
                }
            });
        }
    }, [isVisible]);

    const fetchFriends = async () => {
        if (!user?.$id) return;
        setLoading(true);
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.equal('status', 'accepted'),
                    Query.or([
                        Query.equal('user_id', user.$id),
                        Query.equal('friend_id', user.$id)
                    ]),
                    Query.limit(100)
                ]
            );

            const friendList = await Promise.all(response.documents.map(async (f: any) => {
                const friendId = f.user_id === user.$id ? f.friend_id : f.user_id;
                try {
                    const prof = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, friendId);
                    return { ...prof, id: prof.$id };
                } catch (e) {
                    return null;
                }
            }));

            setFriends(friendList.filter(p => p !== null));
        } catch (error) {
            console.error('Error fetching friends for sharing in Appwrite:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleSend = async (friend: any) => {
        if (!user?.$id || sendingIds.includes(friend.id)) return;

        setSendingIds(prev => [...prev, friend.id]);
        try {
            // 1. Find or create a room
            const participants = [user.$id, friend.id].sort();
            const roomsResponse = await databases.listDocuments(
                DATABASE_ID,
                ROOMS_COLLECTION_ID,
                [
                    Query.contains('participant_ids', participants[0]),
                    Query.contains('participant_ids', participants[1])
                ]
            );

            let roomId;
            if (roomsResponse.total > 0) {
                roomId = roomsResponse.documents[0].$id;
            } else {
                const newRoom = await databases.createDocument(
                    DATABASE_ID,
                    ROOMS_COLLECTION_ID,
                    ID.unique(),
                    {
                        participant_ids: participants,
                        type: 'direct'
                    }
                );
                roomId = newRoom.$id;
            }

            // 2. Send message with post_id
            await databases.createDocument(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                ID.unique(),
                {
                    room_id: roomId,
                    sender_id: user.$id,
                    content: `Sent a post by ${post.profiles?.full_name || post.profiles?.username || 'someone'}`,
                    post_id: post.$id || post.id
                }
            );

            // 3. Update room last message
            await databases.updateDocument(
                DATABASE_ID,
                ROOMS_COLLECTION_ID,
                roomId,
                {
                    last_message: 'Shared a post',
                    last_message_at: new Date().toISOString()
                }
            );

            // 4. Trigger In-App Notification
            await databases.createDocument(
                DATABASE_ID,
                NOTIFICATIONS_COLLECTION_ID,
                ID.unique(),
                {
                    user_id: friend.id,
                    actor_id: user.$id,
                    type: 'share',
                    post_id: post.$id || post.id
                }
            );

            // Award XP (only once per share session to prevent spam)
            if (!hasAwardedXp) {
                setHasAwardedXp(true);
                // Award XP to the post owner for having their post shared
                const postOwnerId = post.user_id;
                if (postOwnerId && postOwnerId !== user.$id) {
                    try {
                        const targetProfile = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, postOwnerId);
                        await databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, postOwnerId, {
                            xp: (targetProfile.xp || 0) + 2
                        });
                    } catch (e) { }
                }
                // Award XP to the user sharing the post
                await awardXp(1, 'shared_post');
            }

            setSentIds(prev => [...prev, friend.id]);
        } catch (error) {
            console.error('Error sharing post internally in Appwrite:', error);
        } finally {
            setSendingIds(prev => prev.filter(id => id !== friend.id));
        }
    };

    const gesture = Gesture.Pan()
        .onUpdate((event) => {
            if (event.translationY > 0) {
                translateY.value = event.translationY;
            }
        })
        .onEnd((event) => {
            if (event.translationY > 100 || event.velocityY > 500) {
                translateY.value = withTiming(SHEET_HEIGHT, {}, () => {
                    runOnJS(onClose)();
                });
            } else {
                translateY.value = withSpring(0);
            }
        });

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));

    const filteredFriends = friends.filter(friend =>
        friend.username?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        friend.full_name?.toLowerCase().includes(searchQuery.toLowerCase())
    );

    const styles = getStyles(colors, isDark);

    if (!mounted) return null;

    return (
        <Modal
            visible={isVisible}
            transparent
            animationType="none"
            onRequestClose={onClose}
        >
            <View style={styles.modalContainer}>
                <TouchableOpacity
                    activeOpacity={1}
                    style={styles.backdrop}
                    onPress={() => {
                        translateY.value = withTiming(SHEET_HEIGHT, {}, () => {
                            runOnJS(onClose)();
                        });
                    }}
                />
                <GestureDetector gesture={gesture}>
                    <Animated.View style={[styles.sheet, animatedStyle]}>
                        <View style={styles.handle} />
                        <View style={styles.header}>
                            <Text style={styles.title}>Send to Friends</Text>
                            <TouchableOpacity onPress={onClose}>
                                <Ionicons name="close-circle" size={24} color={colors.textMuted} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.searchContainer}>
                            <Ionicons name="search" size={20} color={colors.textMuted} style={styles.searchIcon} />
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Search friends..."
                                placeholderTextColor={colors.textMuted}
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                            />
                        </View>

                        {loading ? (
                            <View style={styles.loader}>
                                <ActivityIndicator size="large" color={colors.primary} />
                            </View>
                        ) : (
                            <FlatList
                                data={filteredFriends}
                                keyExtractor={item => item.id}
                                renderItem={({ item }) => (
                                    <View style={styles.friendItem}>
                                        <View style={styles.friendInfo}>
                                            <Image
                                                source={{ uri: item.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(item.full_name || item.username)}` }}
                                                style={styles.avatar}
                                            />
                                            <View>
                                                <Text style={styles.friendName}>{item.full_name || item.username}</Text>
                                                <Text style={styles.friendUsername}>@{item.username}</Text>
                                            </View>
                                        </View>
                                        <TouchableOpacity
                                            style={[
                                                styles.sendBtn,
                                                sentIds.includes(item.id) && styles.sentBtn
                                            ]}
                                            onPress={() => handleSend(item)}
                                            disabled={sentIds.includes(item.id) || sendingIds.includes(item.id)}
                                        >
                                            {sendingIds.includes(item.id) ? (
                                                <ActivityIndicator size="small" color="#000" />
                                            ) : (
                                                <Text style={styles.sendBtnText}>
                                                    {sentIds.includes(item.id) ? 'Sent' : 'Send'}
                                                </Text>
                                            )}
                                        </TouchableOpacity>
                                    </View>
                                )}
                                ListEmptyComponent={() => (
                                    <View style={styles.emptyContainer}>
                                        <Text style={styles.emptyText}>No friends found</Text>
                                    </View>
                                )}
                                contentContainerStyle={styles.listContent}
                            />
                        )}
                    </Animated.View>
                </GestureDetector>
            </View>
        </Modal>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    modalContainer: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.5)',
    },
    sheet: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: SHEET_HEIGHT,
        backgroundColor: colors.background,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingTop: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 20,
    },
    handle: {
        width: 40,
        height: 5,
        backgroundColor: colors.border,
        borderRadius: 3,
        alignSelf: 'center',
        marginBottom: 10,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        marginBottom: 15,
    },
    title: {
        fontSize: 20,
        fontWeight: '800',
        color: colors.text,
    },
    searchContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        marginHorizontal: 20,
        paddingHorizontal: 15,
        height: 45,
        borderRadius: 12,
        marginBottom: 15,
        borderWidth: 1,
        borderColor: colors.border,
    },
    searchIcon: {
        marginRight: 10,
    },
    searchInput: {
        flex: 1,
        color: colors.text,
        fontSize: 16,
    },
    loader: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        paddingHorizontal: 20,
        paddingBottom: 40,
    },
    friendItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    friendInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.surface,
    },
    friendName: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    friendUsername: {
        fontSize: 13,
        color: colors.textMuted,
    },
    sendBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 15,
        paddingVertical: 8,
        borderRadius: 12,
        minWidth: 70,
        alignItems: 'center',
    },
    sentBtn: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    sendBtnText: {
        color: '#000',
        fontWeight: '700',
        fontSize: 14,
    },
    emptyContainer: {
        alignItems: 'center',
        paddingTop: 50,
    },
    emptyText: {
        color: colors.textMuted,
        fontSize: 15,
    },
});
