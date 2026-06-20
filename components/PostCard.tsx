import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import React, { useState, memo } from 'react';
import {
    Alert,
    Dimensions,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
    NativeSyntheticEvent,
    NativeScrollEvent
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming
} from 'react-native-reanimated';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { databases } from '../lib/appwrite';
import CommentsBottomSheet from './CommentsBottomSheet';
import PostLightbox from './PostLightbox';
import PostMedia from './PostMedia';
import PostOptionsBottomSheet from './PostOptionsBottomSheet';
import ShareBottomSheet from './ShareBottomSheet';

import { APPWRITE_CONFIG } from '../constants/AppwriteConfig';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    REACTIONS: REACTION_COLLECTION_ID,
    COMMENTS: COMMENTS_COLLECTION_ID,
    POSTS: POSTS_COLLECTION_ID,
    NOTIFICATIONS: NOTIFICATIONS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

const { width } = Dimensions.get('window');

const REACTIONS = [
    { type: 'like', emoji: '❤️', label: 'Like' },
    { type: 'love', emoji: '😍', label: 'Love' },
    { type: 'haha', emoji: '😂', label: 'Haha' },
    { type: 'wow', emoji: '😯', label: 'Wow' },
    { type: 'sad', emoji: '😢', label: 'Sad' },
    { type: 'angry', emoji: '😡', label: 'Angry' },
];

interface PostCardProps {
    post: any;
    isActive: boolean;
    onRefresh?: () => void;
}

function PostCardComponent({ post, isActive, onRefresh }: PostCardProps) {
    const { colors, isDark } = useTheme();
    const { showToast } = useToast();
    const { user, awardXp, refreshProfile } = useAuth();
    const router = useRouter();

    const [currentReaction, setCurrentReaction] = useState<string | null>(post.user_reaction?.type || null);
    const [isLiked, setIsLiked] = useState(!!post.user_reaction);
    const [showReactions, setShowReactions] = useState(false);
    const [showComments, setShowComments] = useState(false);
    const [showShareSheet, setShowShareSheet] = useState(false);
    const [showOptions, setShowOptions] = useState(false);
    const [likesCount, setLikesCount] = useState(post.reaction_count || 0);
    const [commentCount, setCommentCount] = useState(post.comment_count || 0);
    const [postProfile, setPostProfile] = useState<any>(post.profiles || null);
    const [isExpanded, setIsExpanded] = useState(false);
    const [activeSlide, setActiveSlide] = useState(0);
    const [lightboxOpen, setLightboxOpen] = useState(false);
    const [lightboxIndex, setLightboxIndex] = useState(0);

    const mediaItems = React.useMemo(() => {
        if (post.media) {
            try {
                return JSON.parse(post.media);
            } catch (e) {
                console.warn('Failed to parse post media JSON:', e);
            }
        }
        // Fallback for legacy posts
        if (post.image_url || post.video_url) {
            return [{
                url: post.image_url || post.video_url,
                type: post.image_url ? 'image' : 'video'
            }];
        }
        return [];
    }, [post.media, post.image_url, post.video_url]);

    const postHeight = React.useMemo(() => {
        if (mediaItems.length > 0 && mediaItems[0].width && mediaItems[0].height) {
            const ratio = mediaItems[0].width / mediaItems[0].height;
            // Social media standard: don't go taller than 4:5 or wider than 1.91:1
            const clampedRatio = Math.max(0.8, Math.min(ratio, 1.91));
            return width / clampedRatio;
        }
        return width; // Default to square
    }, [mediaItems, width]);

    // Animation values
    const scale = useSharedValue(1);
    const pickerScale = useSharedValue(0);
    const bigHeartScale = useSharedValue(0);
    const bigHeartOpacity = useSharedValue(0);

    const animatedHeartStyle = useAnimatedStyle(() => ({
        transform: [{ scale: scale.value }],
    }));

    const animatedBigHeartStyle = useAnimatedStyle(() => ({
        transform: [{ scale: bigHeartScale.value }],
        opacity: bigHeartOpacity.value,
    }));

    const animatedPickerStyle = useAnimatedStyle(() => ({
        transform: [{ scale: pickerScale.value }],
        opacity: pickerScale.value,
    }));

    // Self-heal: if the parent didn't provide a named profile, fetch it now
    React.useEffect(() => {
        if (!postProfile?.full_name && !postProfile?.username && post.user_id) {
            const PROFILES_COLLECTION_ID = APPWRITE_CONFIG.COLLECTIONS.PROFILES;
            databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, post.user_id)
                .then(p => setPostProfile(p))
                .catch(() => { }); // Silently ignore if not found
        }
    }, [post.user_id]);

    // Check if user has liked/reacted already
    React.useEffect(() => {
        fetchInitialData();
    }, [post.id, user?.$id]);

    const fetchInitialData = async () => {
        // If we already have the initial reaction and counts from the parent, skip the extra fetch
        if (post.user_reaction !== undefined) return;

        try {
            // 1. Get total count of reactions (Always fetch this)
            const reactionsResponse = await databases.listDocuments(
                DATABASE_ID,
                REACTION_COLLECTION_ID,
                [Query.equal('post_id', post.id)]
            );
            setLikesCount(reactionsResponse.total);

            // 2. Check my reaction (Only if user is logged in)
            if (user?.$id) {
                const myReactionResponse = await databases.listDocuments(
                    DATABASE_ID,
                    REACTION_COLLECTION_ID,
                    [
                        Query.equal('post_id', post.id),
                        Query.equal('user_id', user.$id),
                        Query.limit(1)
                    ]
                );

                if (myReactionResponse.documents.length > 0) {
                    setIsLiked(true);
                    setCurrentReaction(myReactionResponse.documents[0].type);
                }
            }

            // 3. Get comments count (Always fetch this)
            const commentsResponse = await databases.listDocuments(
                DATABASE_ID,
                COMMENTS_COLLECTION_ID,
                [Query.equal('post_id', post.id), Query.limit(1)]
            );
            setCommentCount(commentsResponse.total);
        } catch (e: any) {
            if (e.code === 404) return;
            console.error('Error fetching Appwrite reactions:', e);
        }
    };

    const fetchReactionStatus = fetchInitialData;

    const likePost = async (type: string = 'like') => {
        if (!user?.$id) return;

        if (isLiked && currentReaction === type) return;

        const wasLiked = isLiked;
        setIsLiked(true);
        if (!wasLiked) setLikesCount((prev: number) => prev + 1);
        setCurrentReaction(type);

        scale.value = withSequence(withSpring(1.4), withSpring(1));
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

        try {
            // Appwrite doesn't have a native "upsert", so we check if it exists or use a unique key
            // For simplicity, we find and update or create
            const existing = await databases.listDocuments(
                DATABASE_ID,
                REACTION_COLLECTION_ID,
                [Query.equal('post_id', post.id), Query.equal('user_id', user.$id)]
            );

            if (existing.documents.length > 0) {
                await databases.updateDocument(
                    DATABASE_ID,
                    REACTION_COLLECTION_ID,
                    existing.documents[0].$id,
                    { type: type }
                );
            } else {
                await databases.createDocument(
                    DATABASE_ID,
                    REACTION_COLLECTION_ID,
                    ID.unique(),
                    {
                        post_id: post.id,
                        user_id: user.$id,
                        type: type
                    }
                );
            }

            /* --- SYNC COUNTER ON POST DOCUMENT (DISABLED IF SCHEMA IS GONE) ---
            if (post.id) {
                await databases.updateDocument(
                    DATABASE_ID,
                    POSTS_COLLECTION_ID,
                    post.id,
                    { reaction_count: (post.reaction_count || 0) + (wasLiked ? 0 : 1) }
                );
            }
            */

            if (!wasLiked && user.$id !== post.user_id) {
                // Award XP to post owner
                awardXp(2, 'like_received'); // In-app XP call (local update handled by AuthContext)

                // Track in notifications collection
                await databases.createDocument(
                    DATABASE_ID,
                    NOTIFICATIONS_COLLECTION_ID,
                    ID.unique(),
                    {
                        user_id: post.user_id,
                        actor_id: user.$id,
                        type: 'like',
                        post_id: post.id
                    }
                );
            }

            if (!wasLiked && user.$id !== post.user_id) {
                awardXp(1, 'post_liked');
            }
        } catch (e) {
            fetchReactionStatus();
            console.error('Error liking post in Appwrite:', e);
        }
    };

    const toggleLike = async () => {
        if (!user?.$id) return;

        if (isLiked) {
            setIsLiked(false);
            setLikesCount((prev: number) => prev - 1);
            setCurrentReaction(null);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

            try {
                const existing = await databases.listDocuments(
                    DATABASE_ID,
                    REACTION_COLLECTION_ID,
                    [Query.equal('post_id', post.id), Query.equal('user_id', user.$id)]
                );

                if (existing.documents.length > 0) {
                    await databases.deleteDocument(
                        DATABASE_ID,
                        REACTION_COLLECTION_ID,
                        existing.documents[0].$id
                    );

                    /* --- SYNC COUNTER ON POST DOCUMENT (DISABLED IF SCHEMA IS GONE) ---
                    if (post.id) {
                        await databases.updateDocument(
                            DATABASE_ID,
                            POSTS_COLLECTION_ID,
                            post.id,
                            { reaction_count: Math.max(0, (post.reaction_count || 1) - 1) }
                        );
                    }
                    */
                }

                if (user.$id !== post.user_id) {
                    awardXp(-2, 'like_removed');
                    await awardXp(-1, 'unlike');
                }
            } catch (e) {
                fetchReactionStatus();
                console.error('Error unliking post in Appwrite:', e);
            }
        } else {
            likePost('like');
        }
    };

    const handleDoubleTap = () => {
        if (!user) return;

        // Trigger Big Heart Animation
        bigHeartScale.value = 0;
        bigHeartOpacity.value = 1;
        bigHeartScale.value = withSequence(
            withSpring(1.5),
            withSpring(1, {}, () => {
                bigHeartOpacity.value = withTiming(0, { duration: 500 });
            })
        );

        likePost('like');
    };

    const doubleTapGesture = Gesture.Tap()
        .numberOfTaps(2)
        .onStart(() => {
            runOnJS(handleDoubleTap)();
        });

    const handleQuickLike = toggleLike;

    const handleReactionSelect = async (type: string) => {
        if (!user?.$id) return;
        setShowReactions(false);
        pickerScale.value = withTiming(0);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        likePost(type);
    };

    const onLongPressLike = () => {
        setShowReactions(true);
        pickerScale.value = withSpring(1);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    };

    const formatTime = (dateString: string) => {
        if (!dateString) return 'Just now';
        const now = new Date();
        const postDate = new Date(dateString);
        
        if (isNaN(postDate.getTime())) return 'Just now';
        
        const diffInSecs = Math.floor((now.getTime() - postDate.getTime()) / 1000);

        if (diffInSecs < 0) return 'Just now';
        if (diffInSecs < 60) return `${diffInSecs}s`;
        if (diffInSecs < 3600) return `${Math.floor(diffInSecs / 60)}m`;
        if (diffInSecs < 86400) return `${Math.floor(diffInSecs / 3600)}h`;
        if (diffInSecs < 604800) return `${Math.floor(diffInSecs / 86400)}d`;
        return postDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    };

    const formatFullDate = (dateString: string) => {
        if (!dateString) return '';
        const d = new Date(dateString);
        if (isNaN(d.getTime())) return '';
        
        return d.toLocaleDateString(undefined, { 
            month: 'short', 
            day: 'numeric',
            year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined 
        });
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

    const handleDeletePost = async () => {
        Alert.alert(
            'Delete Post? 🗑️',
            'Are you sure you want to delete this memory? This action cannot be undone. 💨',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await databases.deleteDocument(
                                DATABASE_ID,
                                POSTS_COLLECTION_ID,
                                post.id
                            );

                            // Decrement post_count on profile
                            try {
                                const PROFILES_COLLECTION_ID = APPWRITE_CONFIG.COLLECTIONS.PROFILES;
                                const currentProfile = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, post.user_id);
                                const newCount = Math.max(0, (currentProfile.post_count || 1) - 1);
                                await databases.updateDocument(DATABASE_ID, PROFILES_COLLECTION_ID, post.user_id, { post_count: newCount });
                            } catch (e) {
                                console.warn('Could not decrement post_count:', e);
                            }

                            await awardXp(-10, 'post_deleted');
                            await refreshProfile();
                            if (onRefresh) onRefresh();
                            showToast('Post deleted! 💨', 'success');
                        } catch (error: any) {
                            showToast(error.message || 'Could not delete post', 'error');
                        }
                    }
                }
            ]
        );
    };

    const handleMoreOptions = () => {
        setShowOptions(true);
    };

    const activeReaction = REACTIONS.find(r => r.type === currentReaction);
    const styles = getStyles(colors, isDark);

    const renderCaption = (caption: string, isTextOnly: boolean = false) => {
        if (!caption) return null;

        const EXPEND_THRESHOLD = 120;
        const shouldTruncate = caption.length > EXPEND_THRESHOLD && !isExpanded;
        const displayText = shouldTruncate ? caption.substring(0, EXPEND_THRESHOLD) + '...' : caption;

        return (
            <View>
                <Text style={isTextOnly ? styles.textOnlyCaption : styles.captionText}>
                    {!isTextOnly && (
                        <Text style={styles.captionUser}>
                            {(post.profiles?.full_name || post.profiles?.username || 'user')}{' '}
                        </Text>
                    )}
                    {displayText}
                </Text>
                {caption.length > EXPEND_THRESHOLD && (
                    <TouchableOpacity onPress={() => setIsExpanded(!isExpanded)} style={{ marginTop: 4 }}>
                        <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 13 }}>
                            {isExpanded ? 'Show Less' : 'Read More'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>
        );
    };

    const hasMedia = mediaItems.length > 0;

    const renderMediaItem = React.useCallback(({ item, index }: { item: any; index: number }) => (
        <TouchableOpacity
            activeOpacity={0.95}
            onPress={() => { setLightboxIndex(index); setLightboxOpen(true); }}
            style={{ width: width, height: postHeight }}
        >
            <PostMedia
                imageUrl={item.type === 'image' ? item.url : null}
                videoUrl={item.type === 'video' ? item.url : null}
                height={postHeight}
                shouldPlay={isActive && activeSlide === index}
            />
        </TouchableOpacity>
    ), [width, postHeight, isActive, activeSlide]);

    const mediaKeyExtractor = React.useCallback((item: any, index: number) => 
        `media-${post.id}-${index}-${item.url}`, [post.id]);

    return (
        <View style={styles.postCard}>
            {/* Header */}
            <View style={styles.postHeader}>
                <TouchableOpacity
                    style={styles.headerLeft}
                    onPress={() => router.push(`/user/${post.user_id}` as any)}
                >
                    <Image
                        source={{
                            uri: postProfile?.avatar_url ||
                                `https://ui-avatars.com/api/?name=${encodeURIComponent(postProfile?.full_name || postProfile?.username || 'C')}&background=46A0E1&color=000&size=150`
                        }}
                        style={styles.userAvatar}
                    />
                    <View>
                        <Text style={styles.userName}>
                            {postProfile?.full_name || postProfile?.username || 'Climber'}
                        </Text>
                        <View style={styles.locationRow}>
                            <Text style={styles.locationText}>{post.location || 'Somewhere'}</Text>
                            <Text style={styles.dotSeparator}> • </Text>
                            <Text style={styles.timeText}>
                                {formatTime(post.created_at || post.$createdAt)}
                                {post.created_at && (
                                    <Text style={{ color: colors.textMuted, fontSize: 11, fontWeight: '400' }}>
                                        {` (${formatFullDate(post.created_at)})`}
                                    </Text>
                                )}
                            </Text>
                        </View>
                    </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleMoreOptions}>
                    <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
                </TouchableOpacity>
            </View>

            {/* Caption for text-only posts */}
            {!hasMedia && post.caption ? (
                <View style={styles.textOnlyContainer}>
                    {renderCaption(post.caption, true)}
                </View>
            ) : null}

            {/* Media — only render when the post has an image or video */}
            {hasMedia && (
                <GestureDetector gesture={doubleTapGesture}>
                    <View style={styles.mediaContainer}>
                        <FlatList
                            data={mediaItems}
                            horizontal
                            pagingEnabled
                            showsHorizontalScrollIndicator={false}
                            keyExtractor={mediaKeyExtractor}
                            onMomentumScrollEnd={(e: NativeSyntheticEvent<NativeScrollEvent>) => {
                                const offset = e.nativeEvent.contentOffset.x;
                                const index = Math.round(offset / width);
                                setActiveSlide(index);
                            }}
                            renderItem={renderMediaItem}
                        />

                        {/* Pagination Indicator */}
                        {mediaItems.length > 1 && (
                            <View style={styles.paginationBadge}>
                                <Text style={styles.paginationText}>
                                    {activeSlide + 1}/{mediaItems.length}
                                </Text>
                            </View>
                        )}

                        {/* Big Heart Overlay */}
                        <Animated.View style={[styles.bigHeartOverlay, animatedBigHeartStyle]}>
                            <Ionicons name="heart" size={120} color="rgba(255,255,255,0.9)" />
                        </Animated.View>
                    </View>
                </GestureDetector>
            )}

            {/* Interactions */}
            <View style={styles.postFooter}>
                <View style={styles.interactionRow}>
                    <View style={styles.leftInteractions}>
                        <View style={styles.likeContainer}>
                            {showReactions && (
                                <>
                                    {/* Transparent Backdrop to catch outside taps */}
                                    <View
                                        style={styles.backdrop}
                                        onTouchStart={() => {
                                            setShowReactions(false);
                                            pickerScale.value = withTiming(0);
                                        }}
                                    />
                                    <Animated.View
                                        style={[styles.reactionPicker, animatedPickerStyle]}
                                        pointerEvents="auto"
                                    >
                                        {REACTIONS.map((reac) => (
                                            <TouchableOpacity
                                                key={reac.type}
                                                onPress={() => handleReactionSelect(reac.type)}
                                                style={styles.reactionItem}
                                                activeOpacity={0.6}
                                            >
                                                <Text style={styles.reactionEmoji}>{reac.emoji}</Text>
                                            </TouchableOpacity>
                                        ))}
                                    </Animated.View>
                                </>
                            )}

                            <TouchableOpacity
                                style={styles.interactionBtn}
                                onPress={handleQuickLike}
                                onLongPress={onLongPressLike}
                                delayLongPress={300}
                                activeOpacity={0.7}
                            >
                                <Animated.View style={animatedHeartStyle}>
                                    <View>
                                        {isLiked ? (
                                            activeReaction?.type === 'like' ? (
                                                <Ionicons name="heart" size={26} color="#ff3b30" />
                                            ) : (
                                                <Text style={{ fontSize: 22 }}>{activeReaction?.emoji}</Text>
                                            )
                                        ) : (
                                            <Ionicons name="heart-outline" size={26} color={colors.text} />
                                        )}
                                    </View>
                                </Animated.View>
                                <Text style={[styles.interactionText, isLiked && activeReaction?.type === 'like' && { color: '#ff3b30' }]}>
                                    {formatCount(likesCount)}
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            style={styles.interactionBtn}
                            onPress={() => setShowComments(true)}
                        >
                            <Ionicons name="chatbubble-outline" size={24} color={colors.text} />
                            <Text style={styles.interactionText}>{formatCount(commentCount)}</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.rightInteractions}>
                        <TouchableOpacity
                            style={styles.interactionBtn}
                            onPress={() => setShowShareSheet(true)}
                        >
                            <Ionicons name="share-social-outline" size={24} color={colors.text} />
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.interactionBtn}>
                            <Ionicons name="bookmark-outline" size={24} color={colors.text} />
                        </TouchableOpacity>
                    </View>
                </View>

                {/* Caption for media posts */}
                {hasMedia && post.caption ? (
                    <View style={styles.captionContainer}>
                        {renderCaption(post.caption)}
                    </View>
                ) : null}
            </View>

            <PostLightbox
                visible={lightboxOpen}
                items={mediaItems}
                initialIndex={lightboxIndex}
                onClose={() => setLightboxOpen(false)}
            />

            <CommentsBottomSheet
                postId={post.id}
                postOwnerId={post.user_id}
                visible={showComments}
                onClose={() => setShowComments(false)}
                commentCount={commentCount}
                onCommentAdded={() => setCommentCount((prev: number) => prev + 1)}
            />

            <ShareBottomSheet
                isVisible={showShareSheet}
                onClose={() => setShowShareSheet(false)}
                post={post}
            />

            <PostOptionsBottomSheet
                isVisible={showOptions}
                onClose={() => setShowOptions(false)}
                onDelete={handleDeletePost}
                isAuthor={user?.$id === post.user_id}
            />
        </View>
    );
}

export default memo(PostCardComponent, (prevProps, nextProps) => {
    return (
        prevProps.isActive === nextProps.isActive &&
        prevProps.post.$id === nextProps.post.$id &&
        prevProps.post.reaction_count === nextProps.post.reaction_count &&
        prevProps.post.comment_count === nextProps.post.comment_count &&
        prevProps.post.user_reaction === nextProps.post.user_reaction &&
        prevProps.post.$updatedAt === nextProps.post.$updatedAt
    );
});

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    postCard: {
        backgroundColor: colors.background,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
        paddingBottom: 12,
        marginBottom: 8,
    },
    postHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 14,
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    userAvatar: {
        width: 42,
        height: 42,
        borderRadius: 21,
        marginRight: 12,
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
    },
    userName: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
        letterSpacing: -0.3,
    },
    locationRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 2,
    },
    locationText: {
        fontSize: 13,
        color: colors.textMuted,
        fontWeight: '500',
    },
    dotSeparator: {
        fontSize: 13,
        color: colors.textMuted,
        marginHorizontal: 4,
    },
    timeText: {
        fontSize: 13,
        color: colors.textMuted,
        fontWeight: '500',
    },
    textOnlyContainer: {
        paddingHorizontal: 16,
        paddingBottom: 4,
        paddingTop: 4,
    },
    textOnlyCaption: {
        fontSize: 18,
        color: colors.text,
        lineHeight: 26,
        letterSpacing: -0.3,
        fontWeight: '400',
    },
    mediaContainer: {
        position: 'relative',
        justifyContent: 'center',
        alignItems: 'center',
        width: '100%',
    },
    bigHeartOverlay: {
        position: 'absolute',
        zIndex: 10,
        pointerEvents: 'none',
    },
    postFooter: {
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 4,
    },
    interactionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    leftInteractions: {
        flexDirection: 'row',
        gap: 12,
    },
    rightInteractions: {
        flexDirection: 'row',
        gap: 12,
    },
    likeContainer: {
        position: 'relative',
        zIndex: 100,
    },
    interactionBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.04)',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 20,
    },
    interactionText: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.text,
    },
    backdrop: {
        position: 'absolute',
        top: -1000,
        bottom: -1000,
        left: -1000,
        right: -1000,
        backgroundColor: 'transparent',
        zIndex: 50,
    },
    reactionPicker: {
        position: 'absolute',
        top: -75,
        left: -10,
        backgroundColor: isDark ? '#1F2937' : '#FFFFFF',
        flexDirection: 'row',
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderRadius: 40,
        gap: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: isDark ? 0.5 : 0.15,
        shadowRadius: 25,
        elevation: 20,
        borderWidth: 1,
        borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.05)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        minWidth: 280,
    },
    reactionItem: {
        padding: 4,
        transform: [{ scale: 1.1 }],
    },
    reactionEmoji: {
        fontSize: 28,
    },
    captionContainer: {
        marginTop: 4,
    },
    captionText: {
        fontSize: 15,
        color: colors.text,
        lineHeight: 22,
        letterSpacing: -0.2,
    },
    captionUser: {
        fontWeight: '800',
        color: colors.text,
    },
    paginationBadge: {
        position: 'absolute',
        top: 12,
        right: 12,
        backgroundColor: 'rgba(0,0,0,0.6)',
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 15,
    },
    paginationText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },
});
