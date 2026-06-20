import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState, useMemo } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ViewToken
} from 'react-native';
import { ID, Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import PostCard from '../../components/PostCard';
import StoryViewer from '../../components/StoryViewer';
import RankBadge from '../../components/RankBadge';
import { APPWRITE_CONFIG } from '../../constants/AppwriteConfig';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { client, databases } from '../../lib/appwrite';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
  POSTS: POSTS_COLLECTION_ID,
  PROFILES: PROFILES_COLLECTION_ID,
  FRIENDSHIPS: FRIENDSHIPS_COLLECTION_ID,
  ROOMS: ROOMS_COLLECTION_ID,
  MESSAGES: MESSAGES_COLLECTION_ID,
  STORIES: STORIES_COLLECTION_ID,
  NOTIFICATIONS: NOTIFICATIONS_COLLECTION_ID,
  BLOCKS: BLOCKS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

const { width } = Dimensions.get('window');



export default function HomeScreen() {
  const router = useRouter();
  const { profile, user, rank, refreshProfile } = useAuth();
  const { colors, isDark } = useTheme();
  const [posts, setPosts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [friendIds, setFriendIds] = useState<string[]>([]);
  const [blockedIds, setBlockedIds] = useState<string[]>([]);
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [uploadingStory, setUploadingStory] = useState(false);
  const [stories, setStories] = useState<any[]>([]);
  const [groupedStories, setGroupedStories] = useState<any>({});
  const [viewerVisible, setViewerVisible] = useState(false);
  const [viewerUser, setViewerUser] = useState<any>(null);
  const [viewerStories, setViewerStories] = useState<any[]>([]);
  const PAGE_SIZE = 10;


  const fetchFriendIds = async () => {
    if (!user?.$id) return;
    try {
      const response = await databases.listDocuments(
        DATABASE_ID,
        FRIENDSHIPS_COLLECTION_ID,
        [
          Query.equal('status', 'accepted'),
          Query.or([
            Query.equal('user_id', user.$id),
            Query.equal('friend_id', user.$id)
          ])
        ]
      );

      const ids = response.documents.map((f: any) =>
        f.user_id === user.$id ? f.friend_id : f.user_id
      );
      setFriendIds(ids);

      // Also fetch block list
      try {
        const blocksRes = await databases.listDocuments(
          DATABASE_ID,
          BLOCKS_COLLECTION_ID,
          [Query.equal('blocker_id', user.$id), Query.limit(100)]
        );
        const bIds = blocksRes.documents.map((b: any) => b.blocked_id);
        setBlockedIds(bIds);
        return { ids, bIds };
      } catch {
        return { ids, bIds: [] as string[] };
      }
    } catch (e) {
      console.error('Error fetching Appwrite friends:', e);
    }
    return { ids: [] as string[], bIds: [] as string[] };
  };

  const fetchPosts = async (currentFriendIds?: string[], isAppend = false) => {
    const friendList = currentFriendIds ?? friendIds;
    const currentPage = isAppend ? page + 1 : 0;

    if (isAppend) setLoadingMore(true);
    else setLoading(true);

    try {
      let finalPosts: any[] = [];
      let hasMorePosts = true;

      if (!isAppend) {
        // --- NEW ALGORITHM: PAGE 0 ---
        // Fetch a pool of recent posts (Mix of mine and others)
        const response = await databases.listDocuments(
          DATABASE_ID,
          POSTS_COLLECTION_ID,
          [
            Query.orderDesc('$createdAt'),
            Query.limit(50)
          ]
        );

        const allDocs = response.documents;
        const now = new Date();
        const freshnessWindow = 5 * 60 * 1000; // 5 minutes

        // 1. Identify "Super Fresh" My Posts (Priority)
        const superFreshMyPosts = allDocs.filter(p => {
          const isMine = p.user_id === user?.$id;
          const createdAt = new Date(p.$createdAt);
          return isMine && (now.getTime() - createdAt.getTime() < freshnessWindow);
        });

        // 2. The rest of the posts (To be shuffled)
        const restOfPosts = allDocs.filter(p => !superFreshMyPosts.some(sf => sf.$id === p.$id));

        // 3. Shuffle the rest (Discovery Pool)
        const shuffledRest = [...restOfPosts].sort(() => Math.random() - 0.5);

        // 4. Combine (Super Fresh First + Randomized discovery)
        finalPosts = [...superFreshMyPosts, ...shuffledRest];
        hasMorePosts = allDocs.length >= 50;
      } else {
        // --- PAGINATION: PAGE > 0 (Chronological for stability) ---
        const queries = [
          Query.orderDesc('$createdAt'),
          Query.limit(PAGE_SIZE),
          Query.offset(currentPage * PAGE_SIZE)
        ];

        const response = await databases.listDocuments(
          DATABASE_ID,
          POSTS_COLLECTION_ID,
          queries
        );
        finalPosts = response.documents;
        hasMorePosts = finalPosts.length >= PAGE_SIZE;
      }

      if (!hasMorePosts) {
        setHasMore(false);
      } else {
        setHasMore(true);
      }

      // In Appwrite, we need to fetch profiles for these posts
      const uniqueUserIds = [...new Set(finalPosts.map((p: any) => p.user_id))];

      let profileMap: any = {};
      if (uniqueUserIds.length > 0) {
        const profilesResponse = await databases.listDocuments(
          DATABASE_ID,
          PROFILES_COLLECTION_ID,
          [Query.equal('$id', uniqueUserIds)]
        );

        profileMap = profilesResponse.documents.reduce((acc: any, p: any) => {
          acc[p.$id] = p;
          return acc;
        }, {});
      }

      const normalized = finalPosts.map((post: any) => ({
        ...post,
        id: post.$id,
        created_at: post.created_at || post.$createdAt,
        profiles: profileMap[post.user_id] || { username: null, full_name: null, avatar_url: null }
      }));

      // Filter by visibility AND blocked users
      const visible = normalized.filter((post: any) => {
        const vis = post.visibility || 'everyone';
        const isOwn = post.user_id === user?.$id;
        if (isOwn) return true;
        if (blockedIds.includes(post.user_id)) return false;
        if (vis === 'everyone') return true;
        if (vis === 'only_me') return false;
        return friendList.includes(post.user_id);
      });

      // Remove potential duplicates if it's a mix
      if (isAppend) {
        setPosts(prev => {
          const existingIds = new Set(prev.map(p => p.id));
          const newPosts = visible.filter(p => !existingIds.has(p.id));
          return [...prev, ...newPosts];
        });
        setPage(currentPage);
      } else {
        setPosts(visible);
        setPage(0);
      }
    } catch (error: any) {
      console.error('Error fetching Appwrite posts:', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
      setLoadingMore(false);
    }
  };


  const fetchStories = async (currentFriendIds?: string[]) => {
    const friendList = currentFriendIds ?? friendIds;
    try {
      // Fetch stories from the last 24 hours
      const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const response = await databases.listDocuments(
        DATABASE_ID,
        STORIES_COLLECTION_ID,
        [
          Query.greaterThan('created_at', twentyFourHoursAgo),
          Query.orderDesc('created_at'),
          Query.limit(100)
        ]
      );

      const docs = response.documents;

      // Filter stories for self or friends, exclude blocked
      const visibleStories = docs.filter((s: any) =>
        s.user_id === user?.$id ||
        (friendList.includes(s.user_id) && !blockedIds.includes(s.user_id))
      );

      // Fetch profiles for story owners
      const storyUserIds = [...new Set(visibleStories.map((s: any) => s.user_id))];
      let storyProfiles: any = {};
      
      if (storyUserIds.length > 0) {
        const profileRes = await databases.listDocuments(
          DATABASE_ID,
          PROFILES_COLLECTION_ID,
          [Query.equal('$id', storyUserIds)]
        );
        storyProfiles = profileRes.documents.reduce((acc: any, p: any) => {
          acc[p.$id] = p;
          return acc;
        }, {});
      }

      // Group stories by user
      const grouped = visibleStories.reduce((acc: any, story: any) => {
        const uId = story.user_id;
        if (!acc[uId]) {
          acc[uId] = {
            user: storyProfiles[uId] || { username: 'Unknown' },
            items: []
          };
        }
        acc[uId].items.push(story);
        return acc;
      }, {});

      setStories(visibleStories);
      setGroupedStories(grouped);
    } catch (error: any) {
      if (error?.code === 404 || error?.message?.includes('not be found')) {
        console.warn('Stories collection not found. Please create it in Appwrite console.');
        setStories([]);
        setGroupedStories({});
      } else {
        console.error('Error fetching stories:', error);
      }
    }
  };

  const fetchUnreadCount = async () => {
    if (!user?.$id) return;
    try {
      // Count unread messages sent TO this user specifically
      const messagesResponse = await databases.listDocuments(
        DATABASE_ID,
        MESSAGES_COLLECTION_ID,
        [
          Query.equal('receiver_id', user.$id),
          Query.equal('is_read', false),
        ]
      );
      setUnreadCount(messagesResponse.total || 0);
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
          Query.equal('status', 'pending'),
          Query.limit(1)
        ]
      );
      setPendingRequestCount(response.total || 0);
    } catch (err) {
      console.error('Error fetching Appwrite pending requests:', err);
    }
  };

  const pickStory = async () => {
    if (uploadingStory) return;

    try {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        alert('Permission Denied: We need camera roll access to post stories.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: true,
        quality: 0.8,
        videoMaxDuration: 60,
      });

      if (!result.canceled) {
        const asset = result.assets[0];
        await uploadStory(asset.uri, asset.type === 'video' ? 'video' : 'image');
      }
    } catch (error) {
      console.error('Error picking story:', error);
    }
  };

  const uploadStory = async (uri: string, type: 'image' | 'video') => {
    if (!user?.$id) return;
    setUploadingStory(true);

    try {
      const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
      const uploadPreset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

      if (!cloudName || !uploadPreset) {
        throw new Error('Cloudinary config missing (cloudName or preset)');
      }

      const formData = new FormData();
      formData.append('file', {
        uri,
        type: type === 'video' ? 'video/mp4' : 'image/jpeg',
        name: type === 'video' ? 'story.mp4' : 'story.jpg',
      } as any);
      formData.append('upload_preset', uploadPreset);

      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${cloudName}/${type}/upload`,
        { method: 'POST', body: formData }
      );

      const data = await response.json();
      if (data.error) throw new Error(`Cloudinary: ${data.error.message}`);

      await databases.createDocument(
        DATABASE_ID,
        STORIES_COLLECTION_ID,
        ID.unique(),
        {
          user_id: user.$id,
          media_url: data.secure_url,
          type: type,
          created_at: new Date().toISOString(),
        }
      );

      alert('Story posted! 🚀');
      fetchStories(); // Refetch
    } catch (error: any) {
      console.error('Error uploading story:', error);
      alert(`Failed to post story: ${error.message || 'Unknown error'}`);
    } finally {
      setUploadingStory(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      if (user) {
        fetchFriendIds().then(result => {
          const ids = result?.ids ?? [];
          const bIds = result?.bIds ?? [];
          fetchPosts(ids);
          fetchStories(ids);
          fetchPendingRequestCount();
        });
        fetchUnreadCount();
      }
    }, [user?.$id])
  );

  // --- Realtime Sync for Likes/Comments 🔄 ---
  useEffect(() => {
    if (!user?.$id) return;

    const unsubscribe = client.subscribe(
      [`databases.${DATABASE_ID}.collections.${POSTS_COLLECTION_ID}.documents`],
      (response: any) => {
        if (response.events.includes(`databases.*.collections.${POSTS_COLLECTION_ID}.documents.*.update`)) {
          const updatedPost = response.payload as any;
          setPosts((prev) => 
            prev.map((p) => {
              if (p.id === updatedPost.$id) {
                // Precise check to avoid unnecessary re-renders
                if (p.$updatedAt === updatedPost.$updatedAt) return p;
                return { ...p, ...updatedPost };
              }
              return p;
            })
          );
        }
      }
    );

    return () => unsubscribe();
  }, [user?.$id]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    setHasMore(true);
    fetchFriendIds().then(result => fetchPosts(result?.ids ?? [], false));
  }, [user]);

  const handleLoadMore = () => {
    if (loadingMore || !hasMore) return;
    fetchPosts(friendIds, true);
  };


  const viewabilityConfig = React.useRef({
    itemVisiblePercentThreshold: 50
  }).current;

  const onViewableItemsChanged = React.useRef(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    if (viewableItems.length > 0) {
      setActivePostId(viewableItems[0].item.id);
    }
  }).current;

  const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);


  const openStories = (uid: string) => {
    const group = groupedStories[uid];
    if (group && group.items.length > 0) {
      setViewerUser(group.user);
      setViewerStories(group.items);
      setViewerVisible(true);
    }
  };

  const handleYourStoryPress = () => {
    // If has stories, view them. If not, pick media.
    if (groupedStories[user?.$id!]?.items?.length > 0) {
      openStories(user?.$id!);
    } else {
      pickStory();
    }
  };

  const renderHeader = useMemo(() => (
    <>
      <View style={styles.quickPostContainer}>
        <TouchableOpacity
          style={styles.quickPostBox}
          activeOpacity={0.7}
          onPress={() => router.push('/create' as any)}
        >
          <Image
            source={{ uri: profile?.avatar_url || `https://ui-avatars.com/api/?name=${user?.$id}` }}
            style={styles.quickPostAvatar}
          />
          <View style={styles.quickPostInputStub}>
            <Text style={styles.quickPostPlaceholder}>What's on your mind, {profile?.full_name?.split(' ')[0] || 'there'}?</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.quickPostActions}>
          <TouchableOpacity
            style={styles.quickPostActionBtn}
            onPress={() => router.push('/create' as any)}
          >
            <Ionicons name="image" size={18} color="#16a34a" />
            <Text style={styles.quickPostActionText}>Photo</Text>
          </TouchableOpacity>
          <View style={styles.actionSeparator} />
          <TouchableOpacity
            style={styles.quickPostActionBtn}
            onPress={() => router.push('/create' as any)}
          >
            <Ionicons name="videocam" size={18} color="#d97706" />
            <Text style={styles.quickPostActionText}>Video</Text>
          </TouchableOpacity>
          <View style={styles.actionSeparator} />
          <TouchableOpacity
            style={styles.quickPostActionBtn}
            onPress={() => router.push('/create' as any)}
          >
            <Ionicons name="location" size={18} color="#7c3aed" />
            <Text style={styles.quickPostActionText}>Location</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={[styles.divider, { height: StyleSheet.hairlineWidth }]} />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.storiesContainer}
      >
        {/* Your Story */}
        <TouchableOpacity 
          style={styles.storyWrapper} 
          activeOpacity={0.9}
          onPress={handleYourStoryPress}
          onLongPress={pickStory}
          disabled={uploadingStory}
        >
          <Image
            source={{ 
              uri: groupedStories[user?.$id!]?.items?.[0]?.media_url || 
                   profile?.avatar_url || 
                   `https://ui-avatars.com/api/?name=${user?.$id}` 
            }}
            style={styles.storyImage}
            contentFit="cover"
          />
          <View style={styles.storyOverlay}>
            <TouchableOpacity 
              style={styles.addStoryBtnBox}
              onPress={pickStory}
              disabled={uploadingStory}
            >
              {uploadingStory ? (
                <ActivityIndicator size="small" color="#000" />
              ) : (
                <Ionicons name="add" size={16} color="#000" />
              )}
            </TouchableOpacity>
            <Text style={styles.storyNameBox} numberOfLines={2}>Your story</Text>
          </View>
        </TouchableOpacity>

        {/* Find Friends Card (Show if no friends) */}
        {friendIds.length === 0 && (
          <TouchableOpacity 
            style={[styles.storyWrapper, styles.findFriendsWrapper]} 
            activeOpacity={0.8}
            onPress={() => router.push('/friend-requests' as any)}
          >
            <View style={styles.findFriendsContent}>
              <View style={styles.findFriendsIconBox}>
                <Ionicons name="people-outline" size={24} color={colors.primary} />
              </View>
              <Text style={styles.findFriendsText}>Find Friends</Text>
            </View>
            <View style={styles.findFriendsBadge}>
              <Ionicons name="search" size={12} color="#000" />
            </View>
          </TouchableOpacity>
        )}

        {/* Other Stories Map */}
        {Object.keys(groupedStories).filter(uid => uid !== user?.$id).map((uid) => {
          const group = groupedStories[uid];
          const latestItem = group.items[0];
          return (
            <TouchableOpacity 
              key={uid} 
              style={styles.storyWrapper} 
              activeOpacity={0.9}
              onPress={() => openStories(uid)}
            >
              <Image
                source={{ uri: latestItem.media_url }}
                style={styles.storyImage}
                contentFit="cover"
              />
              <View style={styles.storyOverlay}>
                <View style={styles.storyProfilePicWrapper}>
                  <Image
                    source={{ uri: group.user.avatar_url || `https://ui-avatars.com/api/?name=${group.user.username}` }}
                    style={styles.storyProfilePic}
                  />
                </View>
                <Text style={styles.storyNameBox} numberOfLines={2}>{group.user.username}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.divider} />
    </>
  ), [profile, user, friendIds, groupedStories, uploadingStory, styles]);

  const renderItem = useCallback(({ item: post }: { item: any }) => (
    <PostCard
      post={post}
      isActive={post.id === activePostId}
      onRefresh={onRefresh}
    />
  ), [activePostId, onRefresh]);

  const renderEmpty = () => (
    loading && !refreshing ? (
      <View style={styles.centerContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    ) : (
      <View style={styles.emptyContainer}>
        <Ionicons name="images-outline" size={64} color="#f3f4f6" />
        <Text style={styles.emptyText}>No posts yet. Be the first to share!</Text>
        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => router.push('/create' as any)}
        >
          <Text style={styles.createBtnText}>Start Climbing</Text>
        </TouchableOpacity>
      </View>
    )
  );

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} backgroundColor={colors.background} />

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
            onPress={() => router.push('/search' as any)}
          >
            <Ionicons name="search-outline" size={26} color={colors.text} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.menuBar}>
        <TouchableOpacity
          style={styles.iconButton}
          onPress={() => { }}
        >
          <Ionicons name="home" size={26} color={colors.primary} />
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

      <FlatList
        data={posts}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} colors={[colors.primary]} />
        }
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        ListHeaderComponent={renderHeader}
        renderItem={renderItem}
        ListEmptyComponent={renderEmpty}
        ListFooterComponent={() => (
          <View style={{ paddingVertical: 20, paddingBottom: 100, alignItems: 'center' }}>
            {loadingMore ? (
              <ActivityIndicator color={colors.primary} />
            ) : hasMore && posts.length > 0 ? (
              <TouchableOpacity
                onPress={handleLoadMore}
                style={[styles.loadMoreBtn, { backgroundColor: isDark ? '#1e293b' : '#f3f4f6' }]}
              >
                <Text style={styles.loadMoreText}>Load more posts</Text>
              </TouchableOpacity>
            ) : posts.length > 0 ? (
              <Text style={{ color: colors.textMuted, fontSize: 13, fontWeight: '600' }}>
                You've reached the end! 🎉
              </Text>
            ) : null}
          </View>
        )}
        // Optimization props
        initialNumToRender={5}
        maxToRenderPerBatch={5}
        windowSize={10}
        removeClippedSubviews={Platform.OS === 'android'}
        updateCellsBatchingPeriod={50}
      />

      <StoryViewer 
        visible={viewerVisible}
        onClose={() => setViewerVisible(false)}
        onRefresh={() => fetchStories()}
        stories={viewerStories}
        user={viewerUser || { username: 'Loading...', avatar_url: '' }}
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
    paddingBottom: 10,
    backgroundColor: colors.background,
  },
  menuBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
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
    letterSpacing: -1.0,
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
  iconButton: {
    position: 'relative',
    padding: 4,
  },
  unreadBadge: {
    position: 'absolute',
    top: -2,
    right: -4,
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
  storiesContainer: {
    paddingLeft: 20,
    paddingVertical: 15,
  },
  storyWrapper: {
    marginRight: 10,
    width: 100,
    height: 160,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  storyImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
  },
  storyOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.25)',
    padding: 10,
    justifyContent: 'space-between',
  },
  storyProfilePicWrapper: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 2,
    borderColor: colors.primary,
    padding: 2,
    backgroundColor: colors.background,
  },
  storyProfilePic: {
    width: '100%',
    height: '100%',
    borderRadius: 15,
  },
  addStoryBtnBox: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fff',
  },
  storyNameBox: {
    fontSize: 11,
    color: '#ffffff',
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  liveBorderBox: {
    borderColor: colors.error,
  },
  liveIndicator: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.error,
    borderWidth: 2,
    borderColor: '#fff',
  },
  findFriendsWrapper: {
    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  findFriendsContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 10,
  },
  findFriendsIconBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  findFriendsText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.text,
    textAlign: 'center',
  },
  findFriendsBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: colors.background,
  },
  divider: {
    height: 8,
    backgroundColor: isDark ? '#1e293b' : '#f1f5f9',
    width: '100%',
  },
  quickPostContainer: {
    paddingHorizontal: 20,
    paddingVertical: 15,
    backgroundColor: colors.background,
  },
  quickPostBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 15,
  },
  quickPostAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.input,
  },
  quickPostInputStub: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    backgroundColor: isDark ? '#1e293b' : '#f8fafc',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickPostPlaceholder: {
    color: colors.textMuted,
    fontSize: 14,
    fontWeight: '500',
  },
  quickPostActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  quickPostActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    justifyContent: 'center',
    paddingVertical: 4,
  },
  quickPostActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
  },
  actionSeparator: {
    width: StyleSheet.hairlineWidth,
    height: 14,
    backgroundColor: colors.border,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 100,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 100,
    paddingHorizontal: 40,
  },
  emptyText: {
    fontSize: 17,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: 20,
    fontWeight: '500',
    lineHeight: 24,
  },
  createBtn: {
    marginTop: 24,
    backgroundColor: colors.primary,
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 30,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  createBtnText: {
    fontWeight: '800',
    color: '#000',
    fontSize: 16,
  },
  loadMoreBtn: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
  },
  loadMoreText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
});

