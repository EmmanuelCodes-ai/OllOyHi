import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  StyleSheet,
  View,
  Dimensions,
  TouchableOpacity,
  Text,
  ActivityIndicator,
  StatusBar,
  Alert,
} from 'react-native';
import { Image } from 'expo-image';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { databases } from '../lib/appwrite';
import { ID, Query } from 'react-native-appwrite';
import { APPWRITE_CONFIG } from '../constants/AppwriteConfig';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const { width, height } = Dimensions.get('window');

interface StoryItem {
  $id: string;
  media_url: string;
  type: 'image' | 'video';
  created_at: string;
  user_id: string;
  view_user_ids?: string[];
}

interface StoryViewerProps {
  visible: boolean;
  onClose: () => void;
  onRefresh?: () => void;
  stories: StoryItem[];
  user: {
    $id?: string;
    username: string;
    avatar_url: string;
  };
}

export default function StoryViewer({ visible, onClose, onRefresh, stories, user }: StoryViewerProps) {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [currentIndex, setCurrentIndex] = useState(0);
  const [progress, setProgress] = useState(0);
  const currentStory = stories[currentIndex];
  
  const [likesMap, setLikesMap] = useState<Record<string, number>>({});
  const [isLikedMap, setIsLikedMap] = useState<Record<string, boolean>>({});
  const [userLikeDocMap, setUserLikeDocMap] = useState<Record<string, string>>({}); // storyId -> reactionDocId
  
  const timer = useRef<any>(null);
  const startTime = useRef<number>(0);
  const viewedStories = useRef<Set<string>>(new Set());
  
  const STORY_DURATION = 5000; // 5 seconds for images

  const videoPlayer = useVideoPlayer(currentStory?.type === 'video' ? currentStory.media_url : null, (player) => {
    player.play();
  });

  useEffect(() => {
    const subscription = videoPlayer.addListener('playToEnd', () => {
      if (currentStory?.type === 'video') {
        nextStory();
      }
    });

    return () => {
      subscription.remove();
    };
  }, [videoPlayer, currentStory]);

  useEffect(() => {
    let videoProgressInterval: any;

    if (currentStory?.type === 'video') {
      videoProgressInterval = setInterval(() => {
        if (videoPlayer.duration > 0) {
          const newProgress = videoPlayer.currentTime / videoPlayer.duration;
          setProgress(Math.min(newProgress, 1));
        }
      }, 50);
    }

    return () => {
      if (videoProgressInterval) clearInterval(videoProgressInterval);
    };
  }, [videoPlayer, currentStory]);

  useEffect(() => {
    if (visible && stories.length > 0) {
      fetchStoryLikes();
    }
  }, [visible, stories]);

  const fetchStoryLikes = async () => {
    if (!stories.length) return;
    try {
      const storyIds = stories.map(s => s.$id);
      const response = await databases.listDocuments(
        APPWRITE_CONFIG.DATABASE_ID,
        APPWRITE_CONFIG.COLLECTIONS.REACTIONS,
        [
          Query.equal('post_id', storyIds),
          Query.limit(100)
        ]
      );

      const lMap: Record<string, number> = {};
      const ilMap: Record<string, boolean> = {};
      const uldMap: Record<string, string> = {};

      // Initialize maps
      storyIds.forEach(id => {
        lMap[id] = 0;
        ilMap[id] = false;
      });

      response.documents.forEach((doc: any) => {
        const sid = doc.post_id;
        lMap[sid] = (lMap[sid] || 0) + 1;
        if (doc.user_id === currentUser?.$id) {
          ilMap[sid] = true;
          uldMap[sid] = doc.$id;
        }
      });

      setLikesMap(lMap);
      setIsLikedMap(ilMap);
      setUserLikeDocMap(uldMap);
    } catch (error) {
      console.error('Error fetching story likes:', error);
    }
  };

  useEffect(() => {
    if (visible && currentStory) {
      startStory();
      markStoryAsViewed();
    } else {
      stopStory();
    }
    return () => stopStory();
  }, [visible, currentIndex, currentStory?.media_url]);

  const markStoryAsViewed = async () => {
    if (!currentUser?.$id || !currentStory || currentStory.user_id === currentUser.$id) return;
    if (viewedStories.current.has(currentStory.$id)) return;

    try {
      const currentViews = currentStory.view_user_ids || [];
      if (!currentViews.includes(currentUser.$id)) {
        await databases.updateDocument(
          APPWRITE_CONFIG.DATABASE_ID,
          APPWRITE_CONFIG.COLLECTIONS.STORIES,
          currentStory.$id,
          {
            view_user_ids: [...currentViews, currentUser.$id]
          }
        );
        viewedStories.current.add(currentStory.$id);
      }
    } catch (error) {
      console.error('Error marking story as viewed:', error);
    }
  };

  const handleLikeStory = async () => {
    if (!currentUser?.$id || !currentStory) return;

    const storyId = currentStory.$id;
    const isLiked = isLikedMap[storyId];
    const reactionDocId = userLikeDocMap[storyId];

    try {
      if (isLiked && reactionDocId) {
        // Unlike
        await databases.deleteDocument(
          APPWRITE_CONFIG.DATABASE_ID,
          APPWRITE_CONFIG.COLLECTIONS.REACTIONS,
          reactionDocId
        );
        
        setIsLikedMap(prev => ({ ...prev, [storyId]: false }));
        setLikesMap(prev => ({ ...prev, [storyId]: Math.max(0, (prev[storyId] || 0) - 1) }));
        setUserLikeDocMap(prev => {
          const next = { ...prev };
          delete next[storyId];
          return next;
        });
      } else {
        // Like
        const newDoc = await databases.createDocument(
          APPWRITE_CONFIG.DATABASE_ID,
          APPWRITE_CONFIG.COLLECTIONS.REACTIONS,
          ID.unique(),
          {
            post_id: storyId,
            user_id: currentUser.$id,
            type: 'like'
          }
        );

        setIsLikedMap(prev => ({ ...prev, [storyId]: true }));
        setLikesMap(prev => ({ ...prev, [storyId]: (prev[storyId] || 0) + 1 }));
        setUserLikeDocMap(prev => ({ ...prev, [storyId]: newDoc.$id }));

        // Notify owner
        if (currentStory.user_id !== currentUser.$id) {
          try {
            await databases.createDocument(
              APPWRITE_CONFIG.DATABASE_ID,
              APPWRITE_CONFIG.COLLECTIONS.NOTIFICATIONS,
              ID.unique(),
              {
                user_id: currentStory.user_id,
                actor_id: currentUser.$id,
                type: 'like_story'
              }
            );
          } catch (ne) {
            console.warn('Failed to send story like notification:', ne);
          }
        }
      }
    } catch (error) {
      console.error('Error liking story:', error);
      showToast('Action failed ❤️', 'error');
    }
  };

  const handleDeleteStory = async () => {
    if (!currentStory || !currentUser) return;
    
    Alert.alert(
      'Delete Story? 📸',
      'Are you sure you want to remove this moment? 💨',
      [
        { text: 'Cancel', style: 'cancel' },
        { 
          text: 'Delete', 
          style: 'destructive',
          onPress: async () => {
            try {
              await databases.deleteDocument(
                APPWRITE_CONFIG.DATABASE_ID,
                APPWRITE_CONFIG.COLLECTIONS.STORIES,
                currentStory.$id
              );
              
              if (onRefresh) onRefresh();
              showToast('Story deleted! 💨', 'success');
              
              if (stories.length === 1) {
                onClose();
              } else {
                nextStory();
              }
            } catch (error) {
              console.error('Error deleting story:', error);
              showToast('Failed to delete story 🔧', 'error');
            }
          }
        }
      ]
    );
  };

  const startStory = () => {
    setProgress(0);
    startTime.current = Date.now();
    
    if (currentStory?.type === 'image') {
      timer.current = setInterval(() => {
        const elapsed = Date.now() - startTime.current;
        const newProgress = elapsed / STORY_DURATION;
        
        if (newProgress >= 1) {
          setProgress(1);
          stopStory();
          nextStory();
        } else {
          setProgress(newProgress);
        }
      }, 30);
    }
  };

  const stopStory = () => {
    if (timer.current) {
      clearInterval(timer.current);
      timer.current = null;
    }
  };

  const nextStory = () => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      onClose();
    }
  };

  const prevStory = () => {
    if (currentIndex > 0) {
      setCurrentIndex(currentIndex - 1);
    } else {
      // Stay on first or close? Usually stay.
      setCurrentIndex(0);
    }
  };

  if (!visible || !currentStory) return null;

  return (
    <Modal visible={visible} animationType="fade" transparent statusBarTranslucent>
      <View style={styles.container}>
        <StatusBar hidden />
        
        {/* Media Background */}
        <View style={styles.mediaContainer}>
          {currentStory.type === 'video' ? (
            <VideoView
              player={videoPlayer}
              style={styles.media}
              contentFit="contain"
              nativeControls={false}
            />
          ) : (
            <Image
              source={{ uri: currentStory.media_url }}
              style={styles.media}
              contentFit="contain"
            />
          )}
        </View>

        {/* Top UI */}
        <SafeAreaView style={styles.topOverlay}>
          {/* Progress Bars */}
          <View style={styles.progressRow}>
            {stories.map((_, index) => (
              <View key={index} style={styles.progressBarContainer}>
                <View 
                  style={[
                    styles.progressBar, 
                    { 
                      width: index < currentIndex ? '100%' : index === currentIndex ? `${progress * 100}%` : '0%' 
                    }
                  ]} 
                />
              </View>
            ))}
          </View>

          {/* User Info */}
          <View style={styles.header}>
            <View style={styles.userInfo}>
              <Image 
                source={{ uri: user.avatar_url || `https://ui-avatars.com/api/?name=${user.username}` }} 
                style={styles.avatar} 
              />
              <View>
                <Text style={styles.username}>{user.username}</Text>
                <Text style={styles.timeAgo}>{new Date(currentStory.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
              </View>
            </View>
            <View style={styles.headerRight}>
              {currentUser?.$id === currentStory.user_id && (
                <TouchableOpacity onPress={handleDeleteStory} style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={24} color="#fff" />
                </TouchableOpacity>
              )}
              <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>

        {/* Navigation Areas */}
        <View style={styles.navContainer}>
          <TouchableOpacity style={styles.navLeft} onPress={prevStory} activeOpacity={1} />
          <TouchableOpacity style={styles.navRight} onPress={nextStory} activeOpacity={1} />
        </View>

        {/* Footer info: views & likes */}
        <SafeAreaView style={styles.bottomOverlay}>
          <View style={styles.interactionRow}>
            {currentUser?.$id === currentStory.user_id && (
              <View style={styles.viewCountContainer}>
                <Ionicons name="eye-outline" size={20} color="#fff" />
                <Text style={styles.viewCountText}>
                  {(currentStory.view_user_ids?.length || 0) + (viewedStories.current.has(currentStory.$id) ? 1 : 0)} views
                </Text>
              </View>
            )}
            
            <TouchableOpacity 
              style={styles.likeCountContainer} 
              onPress={handleLikeStory}
              activeOpacity={0.7}
            >
              <Ionicons 
                name={isLikedMap[currentStory.$id] ? "heart" : "heart-outline"} 
                size={22} 
                color={isLikedMap[currentStory.$id] ? "#ff4b4b" : "#fff"} 
              />
              <Text style={styles.viewCountText}>
                {likesMap[currentStory.$id] || 0}
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  mediaContainer: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  media: {
    width: width,
    height: height,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 10,
    paddingTop: 10,
    zIndex: 10,
  },
  progressRow: {
    flexDirection: 'row',
    height: 2,
    gap: 4,
    marginBottom: 10,
  },
  progressBarContainer: {
    flex: 1,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.3)',
    borderRadius: 1,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#fff',
  },
  username: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '700',
  },
  closeBtn: {
    padding: 5,
  },
  navContainer: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
  },
  navLeft: {
    flex: 1,
  },
  navRight: {
    flex: 2,
  },
  timeAgo: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    fontWeight: '500',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  deleteBtn: {
    padding: 5,
  },
  bottomOverlay: {
    position: 'absolute',
    bottom: 20,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  interactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  viewCountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  likeCountContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
  },
  viewCountText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
});
