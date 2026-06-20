import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    FlatList,
    Keyboard,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import Animated, {
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming
} from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { databases } from '../lib/appwrite';
import { moderateText } from '../lib/moderation';
import CommentItem from './CommentItem';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = SCREEN_HEIGHT * 0.85;

import { APPWRITE_CONFIG } from '../constants/AppwriteConfig';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    COMMENTS: COMMENTS_COLLECTION_ID,
    NOTIFICATIONS: NOTIFICATIONS_COLLECTION_ID,
    PROFILES: PROFILES_COLLECTION_ID,
    POSTS: POSTS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

interface CommentsBottomSheetProps {
    postId: string;
    postOwnerId: string;
    visible: boolean;
    onClose: () => void;
    commentCount: number;
    onCommentAdded?: () => void;
}

export default function CommentsBottomSheet({
    postId,
    postOwnerId,
    visible,
    onClose,
    commentCount,
    onCommentAdded
}: CommentsBottomSheetProps) {
    const { colors, isDark } = useTheme();
    const { user, profile, awardXp, issueWarning } = useAuth();
    const { showToast } = useToast();

    const [comments, setComments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [newComment, setNewComment] = useState('');
    const [isPosting, setIsPosting] = useState(false);
    const [replyingTo, setReplyingTo] = useState<any | null>(null);
    const inputRef = React.useRef<TextInput>(null);

    const translateY = useSharedValue(SHEET_HEIGHT);

    useEffect(() => {
        if (visible) {
            translateY.value = withSpring(0, { damping: 15 });
            fetchComments();
        } else {
            translateY.value = withTiming(SHEET_HEIGHT);
        }
    }, [visible]);

    const fetchComments = async () => {
        setLoading(true);
        try {
            // Fetch all comments for this post and filter in JS for robustness
            const response = await databases.listDocuments(
                DATABASE_ID,
                COMMENTS_COLLECTION_ID,
                [
                    Query.equal('post_id', postId),
                    Query.orderDesc('$createdAt'),
                    Query.limit(100)
                ]
            );

            // Filter for top-level comments (parent_id is null or empty)
            const topLevelComments = response.documents.filter(doc => !doc.parent_id);

            // --- Optimized Profile Fetching (Batch) ---
            const uniqueUserIds = [...new Set(topLevelComments.map(doc => doc.user_id))];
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
                    console.warn('Error batch fetching profiles for comments:', pe);
                }
            }

            const enriched = topLevelComments.map((doc: any) => ({
                ...doc,
                id: doc.$id,
                created_at: doc.$createdAt,
                profiles: profileMap[doc.user_id] || { username: 'user', full_name: 'Member', avatar_url: null }
            }));

            setComments(enriched);
        } catch (error: any) {
            console.error('Error fetching comments in Appwrite:', error.message);
        } finally {
            setLoading(false);
        }
    };

    const handlePostComment = async () => {
        if (!newComment.trim() || !user?.$id || isPosting) return;

        setIsPosting(true);
        try {
            // --- Content Moderation (OllOyHi Guard 🛡️) ---
            const modResult = moderateText(newComment.trim());
            if (!modResult.allowed) {
                try {
                    const warningData = await issueWarning(modResult.reason || 'Content not allowed');
                    if (warningData) {
                        showToast(`OllOyHi Guard 🛡️ ${modResult.reason} (Warning ${warningData.count}/3)${warningData.isNowSuspended ? ' - Suspended!' : ''}`, 'warning');
                    }
                } catch (err) {
                    showToast(`OllOyHi Guard 🛡️ ${modResult.reason || 'Content not allowed.'}`, 'warning');
                }
                setIsPosting(false);
                return;
            }

            const doc = await databases.createDocument(
                DATABASE_ID,
                COMMENTS_COLLECTION_ID,
                ID.unique(),
                {
                    post_id: postId,
                    user_id: user.$id,
                    content: newComment.trim(),
                    parent_id: replyingTo?.$id || null
                }
            );

            // Fetch profile for the new comment to show locally
            const myProfile = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id);
            const enrichedDoc = {
                ...doc,
                id: doc.$id,
                created_at: doc.$createdAt,
                profiles: myProfile
            };

            if (replyingTo) {
                fetchComments();
            } else {
                setComments(prev => [enrichedDoc, ...prev]);
            }

            setNewComment('');
            setReplyingTo(null);
            Keyboard.dismiss();

            // Trigger In-App Notification
            if (replyingTo) {
                // Notifying the person being replied to
                if (user.$id !== replyingTo.user_id) {
                    await databases.createDocument(DATABASE_ID, NOTIFICATIONS_COLLECTION_ID, ID.unique(), {
                        user_id: replyingTo.user_id,
                        actor_id: user.$id,
                        type: 'reply',
                        post_id: postId,
                        comment_id: doc.$id
                    });
                }

                // Notifying the post owner
                if (user.$id !== postOwnerId && postOwnerId !== replyingTo.user_id) {
                    await databases.createDocument(DATABASE_ID, NOTIFICATIONS_COLLECTION_ID, ID.unique(), {
                        user_id: postOwnerId,
                        actor_id: user.$id,
                        type: 'comment',
                        post_id: postId,
                        comment_id: doc.$id
                    });
                }
            } else {
                // Notifying the post owner
                if (user.$id !== postOwnerId) {
                    await databases.createDocument(DATABASE_ID, NOTIFICATIONS_COLLECTION_ID, ID.unique(), {
                        user_id: postOwnerId,
                        actor_id: user.$id,
                        type: 'comment',
                        post_id: postId,
                        comment_id: doc.$id
                    });

                    // Award XP to post owner for receiving a comment
                    try {
                        const targetProfile = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, postOwnerId);
                        await databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, postOwnerId, {
                            xp: (targetProfile.xp || 0) + 4
                        });
                    } catch (e) { }
                }
            }

            // Award XP to the commenter for posting
            awardXp(3, 'comment_posted');

            // --- SYNC COUNTER ON POST DOCUMENT ---
            if (postId) {
                try {
                    // We fetch latest to be safer, though local post might be enough
                    const postDoc = await databases.getDocument(DATABASE_ID, POSTS_COLLECTION_ID, postId);
                    await databases.updateDocument(
                        DATABASE_ID,
                        POSTS_COLLECTION_ID,
                        postId,
                        { comments_count: (postDoc.comments_count || 0) + 1 }
                    );
                } catch (countErr) {
                    console.warn('Failed to sync comments_count:', countErr);
                }
            }

            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            if (onCommentAdded) onCommentAdded();
        } catch (error) {
            console.error('Error posting comment in Appwrite:', error);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } finally {
            setIsPosting(false);
        }
    };

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));

    const handleReply = (comment: any) => {
        setReplyingTo(comment);
        inputRef.current?.focus();
    };

    const styles = getStyles(colors, isDark);

    const renderComment = ({ item }: { item: any }) => (
        <CommentItem
            comment={item}
            onReply={handleReply}
            onRefresh={fetchComments}
        />
    );

    return (
        <Modal
            visible={visible}
            transparent
            animationType="none"
            onRequestClose={onClose}
        >
            <View style={styles.modalContainer}>
                <Pressable style={styles.backdrop} onPress={onClose} />

                <Animated.View style={[styles.sheet, animatedStyle]}>
                    <View style={styles.dragHandleContainer}>
                        <View style={styles.dragHandle} />
                    </View>

                    <View style={styles.header}>
                        <Text style={styles.title}>Comments ({commentCount})</Text>
                        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                            <Ionicons name="close" size={24} color={colors.text} />
                        </TouchableOpacity>
                    </View>

                    {loading ? (
                        <View style={styles.loadingContainer}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : (
                        <FlatList
                            data={comments}
                            renderItem={renderComment}
                            keyExtractor={item => item.id}
                            contentContainerStyle={styles.listContent}
                            ListEmptyComponent={
                                <View style={styles.emptyContainer}>
                                    <Ionicons name="chatbubbles-outline" size={60} color={colors.border} />
                                    <Text style={styles.emptyText}>No comments yet</Text>
                                    <Text style={styles.emptySubtext}>Be the first to share your thoughts!</Text>
                                </View>
                            }
                        />
                    )}

                    <KeyboardAvoidingView
                        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                        keyboardVerticalOffset={Platform.OS === 'ios' ? 10 : 0}
                    >
                        {replyingTo && (
                            <View style={styles.replyBar}>
                                <Text style={styles.replyText}>
                                    Replying to <Text style={styles.replyTarget}>{replyingTo.profiles?.username || 'User'}</Text>
                                </Text>
                                <TouchableOpacity onPress={() => setReplyingTo(null)}>
                                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                                </TouchableOpacity>
                            </View>
                        )}
                        <View style={styles.inputContainer}>
                            <Image
                                source={{ uri: profile?.avatar_url || `https://i.pravatar.cc/150?u=${user?.id}` }}
                                style={styles.inputAvatar}
                            />
                            <View style={styles.textInputWrapper}>
                                <TextInput
                                    ref={inputRef}
                                    style={styles.input}
                                    placeholder={replyingTo ? 'Add a reply...' : 'Add a comment...'}
                                    placeholderTextColor={colors.textMuted}
                                    value={newComment}
                                    onChangeText={setNewComment}
                                    multiline
                                    maxLength={500}
                                />
                                {newComment.trim().length > 0 && (
                                    <TouchableOpacity
                                        style={styles.postBtn}
                                        onPress={handlePostComment}
                                        disabled={isPosting}
                                    >
                                        {isPosting ? (
                                            <ActivityIndicator size="small" color={colors.primary} />
                                        ) : (
                                            <Text style={styles.postBtnText}>Post</Text>
                                        )}
                                    </TouchableOpacity>
                                )}
                            </View>
                        </View>
                    </KeyboardAvoidingView>
                </Animated.View>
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
        backgroundColor: colors.background,
        height: SHEET_HEIGHT,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingBottom: Platform.OS === 'ios' ? 40 : 20,
    },
    dragHandleContainer: {
        alignItems: 'center',
        paddingVertical: 12,
    },
    dragHandle: {
        width: 40,
        height: 5,
        backgroundColor: colors.border,
        borderRadius: 2.5,
    },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingBottom: 15,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    title: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    closeBtn: {
        padding: 5,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    listContent: {
        padding: 20,
        flexGrow: 1,
    },
    commentItem: {
        flexDirection: 'row',
        marginBottom: 20,
    },
    commentAvatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        marginRight: 12,
    },
    commentContent: {
        flex: 1,
    },
    commentHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        marginBottom: 4,
    },
    commentAuthor: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.text,
        marginRight: 8,
    },
    commentTime: {
        fontSize: 12,
        color: colors.textMuted,
    },
    commentText: {
        fontSize: 14,
        color: colors.text,
        lineHeight: 20,
    },
    commentActions: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
        gap: 15,
    },
    actionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    actionText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.textMuted,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingTop: 15,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
    },
    inputAvatar: {
        width: 36,
        height: 36,
        borderRadius: 18,
        marginRight: 12,
    },
    replyBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 8,
        backgroundColor: colors.surface,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    replyText: {
        fontSize: 12,
        color: colors.textMuted,
    },
    replyTarget: {
        fontWeight: '700',
    },
    textInputWrapper: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.input,
        borderRadius: 20,
        paddingHorizontal: 15,
        paddingVertical: 8,
    },
    input: {
        flex: 1,
        fontSize: 14,
        color: colors.text,
        maxHeight: 100,
        paddingTop: 0,
        paddingBottom: 0,
    },
    postBtn: {
        marginLeft: 10,
    },
    postBtnText: {
        color: colors.primary,
        fontWeight: '700',
        fontSize: 14,
    },
    emptyContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingTop: 60,
    },
    emptyText: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        marginTop: 15,
    },
    emptySubtext: {
        fontSize: 14,
        color: colors.textMuted,
        marginTop: 5,
        textAlign: 'center',
    },
});
