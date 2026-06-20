import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming
} from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { databases } from '../lib/appwrite';

import { APPWRITE_CONFIG } from '../constants/AppwriteConfig';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    COMMENT_REACTIONS: COMMENT_REACTIONS_COLLECTION_ID,
    COMMENTS: COMMENTS_COLLECTION_ID,
    NOTIFICATIONS: NOTIFICATIONS_COLLECTION_ID,
    PROFILES: PROFILES_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

const REACTIONS = [
    { type: 'like', emoji: '❤️' },
    { type: 'love', emoji: '😍' },
    { type: 'haha', emoji: '😂' },
    { type: 'wow', emoji: '😯' },
    { type: 'sad', emoji: '😢' },
    { type: 'angry', emoji: '😡' },
];

interface CommentItemProps {
    comment: any;
    onReply: (comment: any) => void;
    isReply?: boolean;
    onRefresh?: () => void;
}

export default function CommentItem({ comment, onReply, isReply = false, onRefresh }: CommentItemProps) {
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [isLiked, setIsLiked] = useState(false);
    const [reactionsCount, setReactionsCount] = useState(0);
    const [currentReaction, setCurrentReaction] = useState<string | null>(null);
    const [showReactions, setShowReactions] = useState(false);
    const [replies, setReplies] = useState<any[]>([]);
    const [showReplies, setShowReplies] = useState(false);
    const [reactionDocId, setReactionDocId] = useState<string | null>(null);

    const scale = useSharedValue(1);
    const pickerScale = useSharedValue(0);

    useEffect(() => {
        if (comment.$id) {
            fetchReactionStatus();
            if (!isReply) fetchReplies();
        }
    }, [comment.$id, user?.$id]);

    const fetchReactionStatus = async () => {
        try {
            // 1. Get total count of reactions (Always fetch this)
            const response = await databases.listDocuments(
                DATABASE_ID,
                COMMENT_REACTIONS_COLLECTION_ID,
                [Query.equal('comment_id', comment.$id)]
            );
            setReactionsCount(response.total || 0);

            // 2. Check my reaction (Only if user is logged in)
            if (user?.$id) {
                const myReaction = await databases.listDocuments(
                    DATABASE_ID,
                    COMMENT_REACTIONS_COLLECTION_ID,
                    [
                        Query.equal('comment_id', comment.$id),
                        Query.equal('user_id', user.$id)
                    ]
                );

                if (myReaction.total > 0) {
                    const data = myReaction.documents[0];
                    setIsLiked(true);
                    setCurrentReaction(data.type);
                    setReactionDocId(data.$id);
                } else {
                    setIsLiked(false);
                    setCurrentReaction(null);
                    setReactionDocId(null);
                }
            }
        } catch (e: any) {
            if (e.code === 404) {
                // Silently fail if collection doesn't exist yet
                return;
            }
            console.error('Error fetching comment reactions in Appwrite:', e);
        }
    };

    const fetchReplies = async () => {
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                COMMENTS_COLLECTION_ID,
                [
                    Query.equal('parent_id', comment.$id),
                    Query.orderAsc('$createdAt')
                ]
            );

            // --- Optimized Profile Fetching (Batch) ---
            const uniqueUserIds = [...new Set(response.documents.map(reply => reply.user_id))];
            let profileMap: Record<string, any> = {};

            if (uniqueUserIds.length > 0) {
                try {
                    const profilesResponse = await databases.listDocuments(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        [Query.equal('$id', uniqueUserIds)]
                    );
                    profilesResponse.documents.forEach(p => {
                        profileMap[p.$id] = p;
                    });
                } catch (pe) {
                    console.warn('Error batch fetching profiles for replies:', pe);
                }
            }

            const enriched = response.documents.map((reply: any) => ({
                ...reply,
                id: reply.$id,
                created_at: reply.$createdAt,
                profiles: profileMap[reply.user_id] || { username: 'user', full_name: 'Member', avatar_url: null }
            }));

            setReplies(enriched);
        } catch (error) {
            console.error('Error fetching replies in Appwrite:', error);
        }
    };

    const handleQuickLike = async () => {
        if (!user?.$id) return;

        const newIsLiked = !isLiked;
        setIsLiked(newIsLiked);
        setReactionsCount(prev => newIsLiked ? prev + 1 : prev - 1);
        setCurrentReaction(newIsLiked ? 'like' : null);

        scale.value = withSequence(withSpring(1.4), withSpring(1));
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        try {
            if (newIsLiked) {
                const data = await databases.createDocument(
                    DATABASE_ID,
                    COMMENT_REACTIONS_COLLECTION_ID,
                    ID.unique(),
                    {
                        comment_id: comment.$id,
                        user_id: user.$id,
                        type: 'like'
                    }
                );
                setReactionDocId(data.$id);

                // Notify comment owner
                if (user.$id !== comment.user_id) {
                    await databases.createDocument(
                        DATABASE_ID,
                        NOTIFICATIONS_COLLECTION_ID,
                        ID.unique(),
                        {
                            user_id: comment.user_id,
                            actor_id: user.$id,
                            type: 'like_comment',
                            comment_id: comment.$id,
                            post_id: comment.post_id
                        }
                    );

                    // Award XP: In Appwrite, we update the profile directly
                    try {
                        const targetProfile = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, comment.user_id);
                        await databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, comment.user_id, {
                            xp: (targetProfile.xp || 0) + 1
                        });
                    } catch (xpErr) {
                        console.warn('Failed to award XP in Appwrite:', xpErr);
                    }
                }
            } else if (reactionDocId) {
                await databases.deleteDocument(
                    DATABASE_ID,
                    COMMENT_REACTIONS_COLLECTION_ID,
                    reactionDocId
                );
                setReactionDocId(null);
            }
        } catch (e: any) {
            if (e.code === 404) {
                // Return to previous state if collection missing
                setIsLiked(!isLiked);
                setReactionsCount(prev => isLiked ? prev + 1 : prev - 1);
                return;
            }
            fetchReactionStatus();
        }
    };

    const handleReactionSelect = async (type: string) => {
        if (!user?.$id) return;
        setShowReactions(false);
        pickerScale.value = withTiming(0);

        if (!isLiked) setReactionsCount(prev => prev + 1);
        setIsLiked(true);
        setCurrentReaction(type);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

        try {
            if (reactionDocId) {
                await databases.updateDocument(DATABASE_ID, COMMENT_REACTIONS_COLLECTION_ID, reactionDocId, { type });
            } else {
                const data = await databases.createDocument(
                    DATABASE_ID,
                    COMMENT_REACTIONS_COLLECTION_ID,
                    ID.unique(),
                    {
                        comment_id: comment.$id,
                        user_id: user.$id,
                        type: type
                    }
                );
                setReactionDocId(data.$id);
            }

            // Notify comment owner
            if (user.$id !== comment.user_id) {
                await databases.createDocument(
                    DATABASE_ID,
                    NOTIFICATIONS_COLLECTION_ID,
                    ID.unique(),
                    {
                        user_id: comment.user_id,
                        actor_id: user.$id,
                        type: 'like_comment',
                        comment_id: comment.$id,
                        post_id: comment.post_id
                    }
                );
            }
        } catch (e: any) {
            if (e.code === 404) {
                // Silently return or reset UI state if collection missing
                return;
            }
            fetchReactionStatus();
        }
    };

    const formatTime = (dateString: string) => {
        const now = new Date();
        const postDate = new Date(dateString);
        const diffInSecs = Math.floor((now.getTime() - postDate.getTime()) / 1000);
        if (diffInSecs < 60) return `${diffInSecs}s`;
        if (diffInSecs < 3600) return `${Math.floor(diffInSecs / 60)}m`;
        if (diffInSecs < 86400) return `${Math.floor(diffInSecs / 3600)}h`;
        return `${Math.floor(diffInSecs / 86400)}d`;
    };

    const formatCount = (count: number) => {
        if (count >= 1000000) {
            return (count / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
        }
        if (count >= 1000) {
            return (count / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
        }
        return count.toString();
    };

    const animatedHeartStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const animatedPickerStyle = useAnimatedStyle(() => ({
        transform: [{ scale: pickerScale.value }],
        opacity: pickerScale.value,
    }));

    const styles = getStyles(colors, isDark, isReply);
    const activeReaction = REACTIONS.find(r => r.type === currentReaction);

    return (
        <View style={styles.container}>
            <View style={styles.commentRow}>
                <Image
                    source={{ uri: comment.profiles?.avatar_url || `https://i.pravatar.cc/150?u=${comment.user_id}` }}
                    style={styles.avatar}
                />
                <View style={styles.content}>
                    <View style={styles.header}>
                        <Text style={styles.author}>
                            {comment.profiles?.full_name || comment.profiles?.username || 'User'}
                        </Text>
                        <Text style={styles.time}>{formatTime(comment.created_at)}</Text>
                    </View>
                    <Text style={styles.text}>{comment.content}</Text>

                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.footerAction} onPress={() => onReply(comment)}>
                            <Text style={styles.actionText}>Reply</Text>
                        </TouchableOpacity>

                        <View style={styles.likeContainer}>
                            {showReactions && (
                                <>
                                    <View
                                        style={styles.reactionBackdrop}
                                        onTouchStart={() => {
                                            setShowReactions(false);
                                            pickerScale.value = withTiming(0);
                                        }}
                                    />
                                    <Animated.View style={[styles.reactionPicker, animatedPickerStyle]}>
                                        {REACTIONS.map((reac) => (
                                            <TouchableOpacity
                                                key={reac.type}
                                                onPress={() => handleReactionSelect(reac.type)}
                                                style={styles.reactionItem}
                                            >
                                                <Text style={styles.reactionEmoji}>{reac.emoji}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </Animated.View>
                                </>
                            )}
                            <TouchableOpacity
                                style={styles.footerAction}
                                onPress={handleQuickLike}
                                onLongPress={() => {
                                    setShowReactions(true);
                                    pickerScale.value = withSpring(1);
                                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                                }}
                                delayLongPress={300}
                            >
                                <Animated.View style={animatedHeartStyle}>
                                    {isLiked ? (
                                        <Text style={{ fontSize: 12 }}>{activeReaction?.emoji || '❤️'}</Text>
                                    ) : (
                                        <Ionicons name="heart-outline" size={14} color={colors.textMuted} />
                                    )}
                                </Animated.View>
                                {reactionsCount > 0 && (
                                    <Text style={[styles.actionText, isLiked && { color: colors.primary }]}>
                                        {formatCount(reactionsCount)}
                                    </Text>
                                )}
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </View>

            {replies.length > 0 && !isReply && (
                <View style={styles.repliesSection}>
                    {!showReplies ? (
                        <TouchableOpacity
                            style={styles.viewRepliesBtn}
                            onPress={() => setShowReplies(true)}
                        >
                            <View style={styles.replyLine} />
                            <Text style={styles.viewRepliesText}>
                                View {replies.length} {replies.length === 1 ? 'reply' : 'replies'}
                            </Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.repliesList}>
                            {replies.map(reply => (
                                <CommentItem
                                    key={reply.id}
                                    comment={reply}
                                    onReply={onReply}
                                    isReply={true}
                                />
                            ))}
                            <TouchableOpacity
                                style={styles.hideRepliesBtn}
                                onPress={() => setShowReplies(false)}
                            >
                                <Text style={styles.hideRepliesText}>Hide replies</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            )}
        </View>
    );
}

const getStyles = (colors: any, isDark: boolean, isReply: boolean) => StyleSheet.create({
    container: {
        marginBottom: isReply ? 12 : 20,
    },
    commentRow: {
        flexDirection: 'row',
    },
    avatar: {
        width: isReply ? 24 : 36,
        height: isReply ? 24 : 36,
        borderRadius: isReply ? 12 : 18,
        marginRight: 12,
    },
    content: {
        flex: 1,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 2,
    },
    author: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.text,
        marginRight: 8,
    },
    time: {
        fontSize: 11,
        color: colors.textMuted,
    },
    text: {
        fontSize: 14,
        color: colors.text,
        lineHeight: 18,
    },
    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 6,
        gap: 20,
    },
    footerAction: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    actionText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
    },
    likeContainer: {
        position: 'relative',
    },
    reactionPicker: {
        position: 'absolute',
        top: -45,
        left: -10,
        backgroundColor: colors.surface,
        flexDirection: 'row',
        padding: 6,
        borderRadius: 20,
        gap: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
        elevation: 5,
        borderWidth: 1,
        borderColor: colors.border,
        zIndex: 100,
    },
    reactionBackdrop: {
        position: 'absolute',
        top: -500,
        left: -500,
        bottom: -500,
        right: -500,
        zIndex: 90,
    },
    reactionItem: {
        padding: 2,
    },
    reactionEmoji: {
        fontSize: 16,
    },
    repliesSection: {
        marginLeft: 48,
        marginTop: 8,
    },
    viewRepliesBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    replyLine: {
        width: 30,
        height: 1,
        backgroundColor: colors.border,
    },
    viewRepliesText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
    },
    repliesList: {
        marginTop: 8,
    },
    hideRepliesBtn: {
        marginTop: 4,
    },
    hideRepliesText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
    },
});
