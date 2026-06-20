import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Image,
    KeyboardAvoidingView,
    Platform,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    interpolate,
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import MessageReactionsBottomSheet from '../../components/MessageReactionsBottomSheet';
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
    POSTS: POSTS_COLLECTION_ID,
    MESSAGE_REACTIONS: MESSAGE_REACTIONS_COLLECTION_ID,
    BLOCKS: BLOCKS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    flex1: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 12,
        backgroundColor: isDark ? 'rgba(0,0,0,0.7)' : 'rgba(255,255,255,0.85)',
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        zIndex: 10,
    },
    backBtn: {
        padding: 8,
        backgroundColor: 'rgba(0,0,0,0.03)',
        borderRadius: 20,
        marginRight: 10,
    },
    headerUser: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    headerAvatar: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.input,
        marginRight: 10,
    },
    headerName: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    headerStatus: {
        fontSize: 12,
        color: colors.success,
    },
    moreBtn: {
        padding: 8,
        backgroundColor: 'rgba(0,0,0,0.03)',
        borderRadius: 20,
    },
    centerContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 100,
    },
    emptyText: {
        color: colors.textMuted,
        fontSize: 15,
    },
    messagesList: {
        paddingHorizontal: 10,
        paddingBottom: 40,
    },
    messageWrapper: {
        marginBottom: 4,
        maxWidth: '85%',
    },
    myMessageWrapper: {
        alignSelf: 'flex-end',
        alignItems: 'flex-end',
    },
    otherMessageWrapper: {
        alignSelf: 'flex-start',
        alignItems: 'flex-start',
    },
    dateHeader: {
        alignSelf: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 10,
        backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
        marginVertical: 15,
    },
    dateHeaderText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
    },
    messageBubble: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 12,
        position: 'relative',
    },
    myBubble: {
        backgroundColor: isDark ? '#056162' : '#dcf8c6',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 1,
        elevation: 1,
    },
    otherBubble: {
        backgroundColor: isDark ? '#262d31' : '#fff',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 1,
        elevation: 1,
    },
    postBubble: {
        padding: 4,
        borderRadius: 16,
        width: 240,
    },
    postCard: {
        backgroundColor: colors.background,
        borderRadius: 12,
        overflow: 'hidden',
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    postImage: {
        width: '100%',
        height: 140,
        backgroundColor: colors.surface,
    },
    postInfo: {
        padding: 10,
    },
    postAuthorRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        marginBottom: 6,
    },
    postAvatar: {
        width: 20,
        height: 20,
        borderRadius: 10,
    },
    postAuthorName: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.text,
        flex: 1,
    },
    postCaption: {
        fontSize: 13,
        color: colors.text,
        lineHeight: 18,
    },
    messageText: {
        fontSize: 15,
        lineHeight: 20,
    },
    myMessageText: {
        color: isDark ? '#fff' : '#000',
    },
    otherMessageText: {
        color: colors.text,
    },
    messageMetaContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        marginTop: 2,
        marginLeft: 10,
    },
    messageTime: {
        fontSize: 10,
        color: isDark ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.4)',
    },
    otherMessageTime: {
        color: colors.textMuted,
    },
    messageRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 4,
        width: '100%',
    },
    replyIconContainer: {
        position: 'absolute',
        left: -40,
        width: 30,
        height: 30,
        justifyContent: 'center',
        alignItems: 'center',
    },
    replyPreviewContainer: {
        paddingHorizontal: 20,
        paddingVertical: 10,
        backgroundColor: colors.background,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    replyPreviewContent: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 10,
        borderLeftWidth: 4,
        borderLeftColor: colors.primary,
    },
    replySideBar: {
        width: 4,
        height: '100%',
        borderRadius: 2,
    },
    replyPreviewTextContainer: {
        flex: 1,
        marginLeft: 10,
    },
    replyPreviewUser: {
        fontSize: 13,
        fontWeight: '700',
        marginBottom: 2,
    },
    replyPreviewText: {
        fontSize: 13,
        color: colors.textMuted,
    },
    closeReplyBtn: {
        padding: 4,
    },
    bubbleReplyPreview: {
        padding: 10,
        borderRadius: 12,
        marginBottom: 8,
        borderLeftWidth: 4,
        borderLeftColor: 'rgba(255,255,255,0.4)',
    },
    replyUserText: {
        fontSize: 13,
        fontWeight: '700',
        marginBottom: 2,
    },
    replyContentText: {
        fontSize: 13,
        opacity: 0.8,
    },
    hasReplyBubble: {
        paddingTop: 8,
    },
    inputArea: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 15,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: isDark ? 'rgba(0,0,0,0.8)' : 'rgba(255,255,255,0.95)',
    },
    attachBtn: {
        padding: 5,
    },
    inputContainer: {
        flex: 1,
        backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
        borderRadius: 25,
        paddingHorizontal: 15,
        marginHorizontal: 10,
        maxHeight: 100,
        borderWidth: 1,
        borderColor: colors.border,
    },
    input: {
        fontSize: 15,
        paddingVertical: 10,
        color: colors.text,
    },
    sendBtn: {
        paddingVertical: 5,
        paddingHorizontal: 10,
    },
    sendBtnText: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: 16,
    },
    reactionsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
        position: 'absolute',
        bottom: -10,
        zIndex: 20,
    },
    myReactions: {
        right: 12,
        justifyContent: 'flex-end',
    },
    otherReactions: {
        left: 12,
        justifyContent: 'flex-start',
    },
    reactionBadge: {
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 14,
        borderWidth: 1.5,
        minWidth: 32,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 3,
        elevation: 2,
    },
    reactionEmoji: {
        fontSize: 13,
    },
});

export default function ChatRoomScreen() {
    const { id: roomId, name: passedName, username: passedUsername } = useLocalSearchParams();
    const { user, profile: myProfile, onlineUsers } = useAuth();
    const { colors, isDark } = useTheme();
    const { showToast } = useToast();
    const router = useRouter();
    const [messages, setMessages] = useState<any[]>([]);
    const [otherParticipant, setOtherParticipant] = useState<any>(null);
    const [newMessage, setNewMessage] = useState('');
    const [loading, setLoading] = useState(true);
    const [replyingTo, setReplyingTo] = useState<any | null>(null);
    const [showReactions, setShowReactions] = useState(false);
    const [selectedMessage, setSelectedMessage] = useState<any | null>(null);
    const [blockedByMe, setBlockedByMe] = useState(false);
    const [hasBlockedMe, setHasBlockedMe] = useState(false);
    const flatListRef = useRef<FlatList>(null);

    const scrollToBottom = (animated = true) => {
        setTimeout(() => {
            flatListRef.current?.scrollToEnd({ animated });
        }, 100);
    };

    const isOnline = () => {
        const otherId = otherParticipant?.$id || otherParticipant?.id;
        if (otherId && onlineUsers[otherId] !== undefined) return !!onlineUsers[otherId];
        
        const lastSeen = otherParticipant?.last_seen_at || otherParticipant?.$updatedAt;
        if (!lastSeen) return false;

        try {
            const lastSeenTime = new Date(lastSeen).getTime();
            if (isNaN(lastSeenTime)) return false;

            const diffMs = Date.now() - lastSeenTime;
            // 2 minutes buffer for "Online"
            return diffMs < 2 * 60 * 1000;
        } catch (e) {
            return false;
        }
    };

    const formatLastSeen = () => {
        if (isOnline()) return 'Online';

        const lastSeenStr = otherParticipant?.last_seen_at || otherParticipant?.$updatedAt;
        if (!lastSeenStr) return '';

        try {
            const lastSeenDate = new Date(lastSeenStr);
            if (isNaN(lastSeenDate.getTime())) return 'Offline';

            const now = new Date();
            let diffInSecs = Math.floor((now.getTime() - lastSeenDate.getTime()) / 1000);

            if (diffInSecs < 0) diffInSecs = 0;
            if (diffInSecs < 60) return 'Just now';
            if (diffInSecs < 3600) return `${Math.floor(diffInSecs / 60)}m ago`;
            if (diffInSecs < 86400) return `${Math.floor(diffInSecs / 3600)}h ago`;
            return `${Math.floor(diffInSecs / 86400)}d ago`;
        } catch (e) {
            return 'Offline';
        }
    };

    const checkBlocks = async () => {
        try {
            if (!user?.$id || !otherParticipant?.$id) return;
            
            const [myBlock, theirBlock] = await Promise.all([
                databases.listDocuments(DATABASE_ID, BLOCKS_COLLECTION_ID, [
                    Query.equal('blocker_id', user.$id),
                    Query.equal('blocked_id', otherParticipant.$id)
                ]),
                databases.listDocuments(DATABASE_ID, BLOCKS_COLLECTION_ID, [
                    Query.equal('blocker_id', otherParticipant.$id),
                    Query.equal('blocked_id', user.$id)
                ])
            ]);

            setBlockedByMe(myBlock.documents.length > 0);
            setHasBlockedMe(theirBlock.documents.length > 0);
        } catch (error) {
            console.warn('Error checking blocks in Appwrite:', error);
        }
    };

    const fetchRoomDetails = async () => {
        try {
            if (!roomId) return;
            const room = await databases.getDocument(
                DATABASE_ID,
                ROOMS_COLLECTION_ID,
                roomId as string
            );
            
            const otherId = room.participant_ids.find((id: string) => id !== user?.$id);
            if (otherId) {
                const profile = await databases.getDocument(
                    DATABASE_ID,
                    PROFILES_COLLECTION_ID,
                    otherId
                );
                setOtherParticipant({ ...profile, id: profile.$id });
            }
        } catch (error: any) {
            console.error('Error fetching room details from Appwrite:', error.message);
        }
    };

    const fetchMessages = async (shouldScroll = false) => {
        try {
            if (!roomId) return;

            const response = await databases.listDocuments(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                [
                    Query.equal('room_id', roomId),
                    Query.orderDesc('$createdAt'),
                    Query.limit(100)
                ]
            );

            // Appwrite returns newest first with orderDesc, but we want oldest first for display
            const sortedMessages = response.documents.reverse();

            // --- MESSAGE ENRICHMENT (REPLIES & POSTS) ---
            const msgMap = new Map();
            sortedMessages.forEach(m => msgMap.set(m.$id, m));

            const postIds = [...new Set(sortedMessages.filter(m => m.post_id).map(m => m.post_id))];
            let postMap = new Map();

            if (postIds.length > 0) {
                try {
                    const postDocs = await databases.listDocuments(DATABASE_ID, POSTS_COLLECTION_ID, [
                        Query.equal('$id', postIds)
                    ]);
                    // Also need profile info for post authors? index.tsx already does this for feed.
                    // For now, let's at least link the basic post data
                    postDocs.documents.forEach(p => postMap.set(p.$id, p));
                } catch (e) {
                    console.warn('Error fetching posts for chat:', e);
                }
            }

            const enriched = sortedMessages.map((msg: any) => ({
                ...msg,
                id: msg.$id,
                reactions: [],
                post: msg.post_id ? postMap.get(msg.post_id) : null,
                reply_to: msg.reply_to_id ? msgMap.get(msg.reply_to_id) : null
            }));

            setMessages(enriched);
            if (enriched.length > 0 && shouldScroll) {
                scrollToBottom(false);
            }
        } catch (error: any) {
            console.error('Error fetching messages from Appwrite:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const markMessagesAsRead = async () => {
        if (!user?.$id || !roomId) return;
        try {
            // Find all unread messages in this room that were sent TO me (by the other user)
            const unread = await databases.listDocuments(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                [
                    Query.equal('room_id', roomId as string),
                    Query.equal('receiver_id', user.$id),
                    Query.equal('is_read', false),
                    Query.limit(50)
                ]
            );

            // Update each unread message to is_read = true
            const updates = unread.documents.map((msg: any) =>
                databases.updateDocument(
                    DATABASE_ID,
                    MESSAGES_COLLECTION_ID,
                    msg.$id,
                    { is_read: true }
                )
            );

            if (updates.length > 0) {
                await Promise.all(updates);
                console.log(`[Chat] Marked ${updates.length} messages as read`);
            }
        } catch (err: any) {
            console.warn('[Chat] Could not mark messages as read:', err.message);
        }
    };

    // 1. Initial Data Fetching
    useEffect(() => {
        if (!roomId || !user?.$id) return;

        fetchRoomDetails();
        fetchMessages(true);
        markMessagesAsRead();
    }, [roomId, user?.$id]);

    // 2. Realtime Subscriptions (Appwrite-native)
    useEffect(() => {
        if (!roomId || !user?.$id) return;

        // Message updates
        const unsubscribeMessages = client.subscribe(
            `databases.${DATABASE_ID}.collections.${MESSAGES_COLLECTION_ID}.documents`,
            (response: any) => {
                const payload = response.payload;
                if (payload.room_id !== roomId) return;

                // Handle new messages and status updates
                if (response.events.some((e: string) => e.includes('create'))) {
                    setMessages(current => {
                        if (current.find(m => m.$id === payload.$id || m.id === payload.id)) return current;
                        // ENRICH REALTIME MESSAGE
                        const enrichedPayload = {
                           ...payload,
                           id: payload.$id,
                           reactions: [],
                           post: null,
                           reply_to: payload.reply_to_id ? current.find(m => m.$id === payload.reply_to_id || m.id === payload.reply_to_id) : null
                        };

                        return [...current, enrichedPayload];
                    });
                    scrollToBottom();
                    // If this message was sent TO me, mark it as read immediately
                    if (payload.receiver_id === user?.$id) {
                        markMessagesAsRead();
                    }
                } else if (response.events.some((e: string) => e.includes('update'))) {
                    setMessages(current => current.map(msg => 
                        (msg.$id === payload.$id || msg.id === payload.id) ? { ...msg, ...payload } : msg
                    ));
                }
            }
        );

        // Subscribe to reactions
        const unsubscribeReactions = client.subscribe(
            `databases.${DATABASE_ID}.collections.${MESSAGE_REACTIONS_COLLECTION_ID}.documents`,
            () => fetchMessages(false)
        );

        return () => {
            unsubscribeMessages();
            unsubscribeReactions();
        };
    }, [roomId, user?.$id]);

    // 3. Presence subscription for the other participant
    useEffect(() => {
        const otherId = otherParticipant?.$id || otherParticipant?.id;
        if (!otherId) return;

        const unsubscribe = client.subscribe(
            `databases.${DATABASE_ID}.collections.${PROFILES_COLLECTION_ID}.documents.${otherId}`,
            (response: any) => {
                setOtherParticipant((prev: any) => {
                    if (prev && prev.$id === response.payload.$id) {
                        return { ...prev, ...response.payload };
                    }
                    return prev;
                });
            }
        );

        // Timer to refresh the "X minutes ago" string every minute
        const uiRefreshInterval = setInterval(() => {
            setMessages(prev => [...prev]);
        }, 60000);

        return () => {
            unsubscribe();
            clearInterval(uiRefreshInterval);
        };
    }, [otherParticipant?.$id]);

    const handleSend = async () => {
        if (!newMessage.trim() || !user?.$id || !roomId) return;
        if (blockedByMe || hasBlockedMe) {
            showToast(blockedByMe ? 'You have blocked this user 🚫' : 'This user has blocked you 🔒', 'warning');
            return;
        }

        const messageContent = newMessage.trim();

        setNewMessage('');

        const otherId = otherParticipant?.id || otherParticipant?.$id;
        const now = new Date().toISOString();

        try {
            // 1. Create message in Appwrite
            await databases.createDocument(
                DATABASE_ID,
                MESSAGES_COLLECTION_ID,
                ID.unique(),
                {
                    room_id: roomId as string,
                    sender_id: user.$id,
                    receiver_id: otherId,
                    content: messageContent,
                    reply_to_id: replyingTo?.id || '',
                    type: 'text',
                    is_read: false
                }
            );

            // 2. Update room with last message info
            await databases.updateDocument(
                DATABASE_ID,
                ROOMS_COLLECTION_ID,
                roomId as string,
                {
                    last_message: messageContent,
                    last_message_at: now // Keep if this is a custom attribute in rooms table
                }
            );

            if (replyingTo) setReplyingTo(null);
            scrollToBottom();
        } catch (error: any) {
            console.error('Error sending message in Appwrite:', error.message);
            showToast('Message failed to fly! 🕊️ Check your connection.', 'error');
        }
    };

    const handleReaction = async (emoji: string) => {
        if (!selectedMessage || !user?.$id) return;

        try {
            const existingReaction = selectedMessage.reactions?.find(
                (r: any) => r.user_id === user.$id && r.emoji === emoji
            );

            if (existingReaction) {
                await databases.deleteDocument(
                    DATABASE_ID,
                    MESSAGE_REACTIONS_COLLECTION_ID,
                    existingReaction.id
                );
            } else {
                await databases.createDocument(
                    DATABASE_ID,
                    MESSAGE_REACTIONS_COLLECTION_ID,
                    ID.unique(),
                    {
                        message_id: selectedMessage.id,
                        user_id: user.$id,
                        emoji: emoji
                    }
                );
            }

            fetchMessages(false);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } catch (error: any) {
            console.error('Error reacting to message in Appwrite:', error.message);
        }
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const handleReply = useCallback((msgId: string) => {
        setMessages(current => {
            const msg = current.find(m => m.id === msgId || m.$id === msgId);
            if (msg) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setReplyingTo(msg);
            }
            return current;
        });
    }, []);

    const renderMessage = ({ item, index }: { item: any; index: number }) => (
        <MessageItem
            item={item}
            index={index}
            messages={messages}
            user={user}
            colors={colors}
            isDark={isDark}
            onReply={handleReply}
            onLongPress={(msg: any) => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                setSelectedMessage(msg);
                setShowReactions(true);
            }}
            router={router}
        />
    );

    const renderInput = () => {
        if (blockedByMe || hasBlockedMe) {
            return (
                <View style={[styles.inputArea, { justifyContent: 'center', opacity: 0.7, borderTopWidth: 1, borderTopColor: colors.border }]}>
                    <Ionicons name="ban" size={20} color={colors.textMuted} style={{ marginRight: 8 }} />
                    <Text style={{ color: colors.textMuted, fontWeight: '600' }}>
                        {blockedByMe ? 'You have blocked this user' : 'This user has blocked you'}
                    </Text>
                </View>
            );
        }

        return (
            <View style={[styles.inputArea, replyingTo && { borderTopWidth: 0 }]}>
                <TouchableOpacity style={styles.attachBtn}>
                    <Ionicons name="camera-outline" size={24} color={colors.textMuted} />
                </TouchableOpacity>

                <View style={styles.inputContainer}>
                    <TextInput
                        style={styles.input}
                        placeholder="Message..."
                        placeholderTextColor={colors.textMuted}
                        value={newMessage}
                        onChangeText={setNewMessage}
                        multiline
                    />
                </View>

                {newMessage.trim() ? (
                    <TouchableOpacity style={styles.sendBtn} onPress={handleSend}>
                        <Text style={styles.sendBtnText}>Send</Text>
                    </TouchableOpacity>
                ) : (
                    <TouchableOpacity style={styles.attachBtn}>
                        <Ionicons name="mic-outline" size={24} color={colors.textMuted} />
                    </TouchableOpacity>
                )}
            </View>
        );
    };

    return (
        <SafeAreaView style={styles.container}>
            <Stack.Screen options={{ headerShown: false }} />
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.headerUser}>
                    <Image
                        source={
                            otherParticipant?.avatar_url
                                ? { uri: otherParticipant.avatar_url }
                                : { uri: `https://ui-avatars.com/api/?name=${otherParticipant?.username || 'user'}` }
                        }
                        style={styles.headerAvatar}
                    />
                    <View>
                        <Text style={styles.headerName}>
                            {otherParticipant?.full_name || (passedName as string) || otherParticipant?.username || (passedUsername as string) || '...'}
                        </Text>
                        <Text style={[styles.headerStatus, !isOnline() && { color: colors.textMuted }]}>
                            {formatLastSeen()}
                        </Text>
                    </View>
                </View>
                <TouchableOpacity style={styles.moreBtn}>
                    <Ionicons name="call-outline" size={22} color={colors.text} />
                </TouchableOpacity>
            </View>

            {loading ? (
                <View style={styles.centerContainer}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <KeyboardAvoidingView
                    style={styles.flex1}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    keyboardVerticalOffset={Platform.OS === 'ios' ? 120 : 0}
                >
                    <FlatList
                        ref={flatListRef}
                        data={messages}
                        keyExtractor={item => item.id}
                        renderItem={renderMessage}
                        style={[styles.flex1, { backgroundColor: isDark ? '#0b141a' : '#efeae2' }]}
                        contentContainerStyle={styles.messagesList}
                        ListEmptyComponent={() => (
                            <View style={styles.emptyContainer}>
                                <Text style={styles.emptyText}>No messages yet. Say hello!</Text>
                            </View>
                        )}
                    />

                    {replyingTo && (
                        <View style={styles.replyPreviewContainer}>
                            <View style={styles.replyPreviewContent}>
                                <View style={[styles.replySideBar, { backgroundColor: colors.primary }]} />
                                <View style={styles.replyPreviewTextContainer}>
                                    <Text style={[styles.replyPreviewUser, { color: colors.primary }]}>
                                        Replying to {replyingTo.sender_id === user?.id ? 'yourself' : (replyingTo.profiles?.full_name || replyingTo.profiles?.username)}
                                    </Text>
                                    <Text style={styles.replyPreviewText} numberOfLines={1}>
                                        {replyingTo.content}
                                    </Text>
                                </View>
                                <TouchableOpacity onPress={() => setReplyingTo(null)} style={styles.closeReplyBtn}>
                                    <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                                </TouchableOpacity>
                            </View>
                        </View>
                    )}

                    {renderInput()}
                </KeyboardAvoidingView>
            )}

            <MessageReactionsBottomSheet
                isVisible={showReactions}
                onClose={() => setShowReactions(false)}
                onSelectReaction={handleReaction}
            />
        </SafeAreaView>
    );
}

function MessageItem({ item, index, messages, user, colors, isDark, onReply, onLongPress, router }: any) {
    const isMine = item.sender_id === user?.$id;
    const prevMsg = index > 0 ? messages[index - 1] : null;
    const nextMsg = index < messages.length - 1 ? messages[index + 1] : null;

    const isFirstInGroup = !prevMsg || prevMsg.sender_id !== item.sender_id;
    const isLastInGroup = !nextMsg || nextMsg.sender_id !== item.sender_id;

    // Date grouping logic
    const formatDateHeader = (date: Date) => {
        const today = new Date();
        const yesterday = new Date();
        yesterday.setDate(today.getDate() - 1);

        if (date.toDateString() === today.toDateString()) {
            return 'TODAY';
        } else if (date.toDateString() === yesterday.toDateString()) {
            return 'YESTERDAY';
        } else {
            return date.toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
        }
    };

    const currentMsgDate = new Date(item.$createdAt || item.created_at);
    const prevMsgDate = prevMsg ? new Date(prevMsg.$createdAt || prevMsg.created_at) : null;
    const showDateHeader = !prevMsgDate || currentMsgDate.toDateString() !== prevMsgDate.toDateString();

    const hasPost = !!item.post_id && !!item.post;
    const hasReply = !!item.reply_to_id && !!item.reply_to;
    const translateX = useSharedValue(0);
    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const msgId = item.id || item.$id;

    const gesture = React.useMemo(() => Gesture.Pan()
        .activeOffsetX(10)
        .onUpdate((event) => {
            'worklet';
            if (event.translationX > 0 && event.translationX < 80) {
                translateX.value = event.translationX;
            }
        })
        .onEnd(() => {
            'worklet';
            if (translateX.value > 50) {
                runOnJS(onReply)(msgId);
            }
            translateX.value = withSpring(0);
        }), [msgId, onReply]);

    const animatedBubbleStyle = useAnimatedStyle(() => ({
        transform: [{ translateX: translateX.value }],
    }));

    const animatedIconStyle = useAnimatedStyle(() => ({
        opacity: interpolate(translateX.value, [0, 50], [0, 1]),
        transform: [{ scale: interpolate(translateX.value, [0, 50], [0.5, 1]) }],
    }));

    const bubbleRadiusStyle = {
        borderTopLeftRadius: isMine ? 12 : (isFirstInGroup ? 0 : 12),
        borderTopRightRadius: isMine ? (isFirstInGroup ? 0 : 12) : 12,
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
    };

    return (
        <View style={{ width: '100%' }}>
            {showDateHeader && (
                <View style={styles.dateHeader}>
                    <Text style={styles.dateHeaderText}>{formatDateHeader(currentMsgDate)}</Text>
                </View>
            )}
            <View style={[
                styles.messageRow,
                {
                    marginBottom: isLastInGroup ? 10 : 2,
                    justifyContent: isMine ? 'flex-end' : 'flex-start'
                }
            ]}>
                <Animated.View style={[styles.replyIconContainer, animatedIconStyle]}>
                    <Ionicons name="arrow-undo" size={20} color={colors.primary} />
                </Animated.View>

            <GestureDetector gesture={gesture}>
                <Animated.View style={[
                    styles.messageWrapper,
                    isMine ? styles.myMessageWrapper : styles.otherMessageWrapper,
                    animatedBubbleStyle
                ]}>
                    <TouchableOpacity
                        activeOpacity={0.9}
                        onLongPress={() => onLongPress(item)}
                        delayLongPress={300}
                    >
                        <View
                            style={[
                                styles.messageBubble,
                                isMine ? styles.myBubble : styles.otherBubble,
                                hasPost && styles.postBubble,
                                hasReply && styles.hasReplyBubble,
                                bubbleRadiusStyle,
                                (item.reactions && item.reactions.length > 0) && { paddingBottom: 24 }
                            ]}
                        >
                            {hasReply && (
                                <View style={[styles.bubbleReplyPreview, { backgroundColor: isMine ? 'rgba(0,0,0,0.05)' : colors.input }]}>
                                    <Text style={[styles.replyUserText, { color: isMine ? (isDark ? '#4ade80' : '#075e54') : colors.primary }]} numberOfLines={1}>
                                        {item.reply_to.profiles?.full_name || item.reply_to.profiles?.username}
                                    </Text>
                                    <Text style={[styles.replyContentText, { color: isMine ? (isDark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)') : colors.textMuted }]} numberOfLines={1}>
                                        {item.reply_to.content}
                                    </Text>
                                </View>
                            )}

                            {hasPost && (
                                <TouchableOpacity
                                    style={styles.postCard}
                                    onPress={() => router.push(`/view-post?id=${item.post.id}` as any)}
                                    activeOpacity={0.8}
                                >
                                    {(item.post.image_url || item.post.video_url) && (
                                        <Image
                                            source={{ uri: item.post.image_url || item.post.video_url }}
                                            style={styles.postImage}
                                            resizeMode="cover"
                                        />
                                    )}
                                    <View style={styles.postInfo}>
                                        <View style={styles.postAuthorRow}>
                                            <Image
                                                source={{ uri: item.post.profiles?.avatar_url || `https://ui-avatars.com/api/?name=${item.post.profiles?.username}` }}
                                                style={styles.postAvatar}
                                            />
                                            <Text style={styles.postAuthorName} numberOfLines={1}>
                                                {item.post.profiles?.full_name || item.post.profiles?.username}
                                            </Text>
                                        </View>
                                        {item.post.caption && (
                                            <Text style={styles.postCaption} numberOfLines={2}>
                                                {item.post.caption}
                                            </Text>
                                        )}
                                    </View>
                                </TouchableOpacity>
                            )}

                            <View style={{ flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                                <Text style={[styles.messageText, isMine ? styles.myMessageText : styles.otherMessageText, { flexShrink: 1 }]}>
                                    {item.content}
                                </Text>
                                
                                <View style={styles.messageMetaContainer}>
                                    <Text style={[styles.messageTime, !isMine && styles.otherMessageTime]}>
                                        {new Date(item.$createdAt || item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })}
                                    </Text>
                                    {isMine && (
                                        <Ionicons
                                            name={item.is_read ? "checkmark-done" : "checkmark"}
                                            size={16}
                                            color={item.is_read ? "#34B7F1" : (isDark ? "rgba(255,255,255,0.5)" : "rgba(0,0,0,0.3)")}
                                            style={{ marginLeft: 3 }}
                                        />
                                    )}
                                </View>
                            </View>
                        </View>
                    </TouchableOpacity>

                    {item.reactions && item.reactions.length > 0 && (() => {
                        const groupedReactions = item.reactions.reduce((acc: any, curr: any) => {
                            if (!acc[curr.emoji]) {
                                acc[curr.emoji] = {
                                    count: 0,
                                    isMine: false,
                                    emoji: curr.emoji
                                };
                            }
                            acc[curr.emoji].count += 1;
                            if (curr.user_id === user?.$id) {
                                acc[curr.emoji].isMine = true;
                            }
                            return acc;
                        }, {});

                        return (
                            <View style={[styles.reactionsContainer, isMine ? styles.myReactions : styles.otherReactions]}>
                                {Object.values(groupedReactions).map((group: any) => (
                                    <View
                                        key={group.emoji}
                                        style={[
                                            styles.reactionBadge,
                                            { backgroundColor: colors.surface, borderColor: group.isMine ? colors.primary : colors.border }
                                        ]}
                                    >
                                        <Text style={styles.reactionEmoji}>
                                            {group.emoji} {group.count > 1 ? ` ${group.count}` : ''}
                                        </Text>
                                    </View>
                                ))}
                            </View>
                        );
                    })()}

                    {/* Message metadata moved inside bubble */}
                </Animated.View>
            </GestureDetector>
            </View>
        </View>
    );
}




