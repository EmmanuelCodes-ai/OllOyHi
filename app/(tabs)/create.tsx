import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ExpoLocation from 'expo-location';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Dimensions,
    FlatList,
    Image,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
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
import { databases } from '../../lib/appwrite';
import { moderateText } from '../../lib/moderation';

import { APPWRITE_CONFIG } from '../../constants/AppwriteConfig';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    PROFILES: PROFILES_COLLECTION_ID,
    POSTS: POSTS_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

const { width } = Dimensions.get('window');

function VideoPreview({ uri }: { uri: string }) {
    const player = useVideoPlayer(uri, (player) => {
        player.loop = true;
        player.muted = true;
        player.play();
    });

    return (
        <VideoView
            player={player}
            style={{ width: '100%', height: '100%' }}
            contentFit="cover"
            nativeControls={false}
        />
    );
}

export default function CreatePostScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const { user, profile, rank, refreshProfile, awardXp, issueWarning, isSuspended } = useAuth();
    const { showToast } = useToast();


    const [caption, setCaption] = useState('');
    const [mediaItems, setMediaItems] = useState<{ uri: string; type: 'image' | 'video', width?: number, height?: number }[]>([]);
    const [location, setLocation] = useState('');
    const [taggedUsers, setTaggedUsers] = useState<any[]>([]);
    const [uploading, setUploading] = useState(false);

    const [locationModalVisible, setLocationModalVisible] = useState(false);
    const [tagModalVisible, setTagModalVisible] = useState(false);
    const [audienceModalVisible, setAudienceModalVisible] = useState(false);
    const [audience, setAudience] = useState<'everyone' | 'friends' | 'friends_except' | 'specific' | 'only_me'>('everyone');
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<any[]>([]);
    const [searching, setSearching] = useState(false);

    const AUDIENCE_OPTIONS = [
        { key: 'everyone', label: 'Everyone', sub: 'Anyone on OllOyHi', icon: 'globe-outline', color: '#2563eb' },
        { key: 'friends', label: 'Friends', sub: 'Your friends only', icon: 'people-outline', color: '#16a34a' },
        { key: 'friends_except', label: 'Friends except…', sub: 'Hide from specific friends', icon: 'person-remove-outline', color: '#d97706' },
        { key: 'specific', label: 'Specific friends', sub: 'Only chosen friends see this', icon: 'person-add-outline', color: '#7c3aed' },
        { key: 'only_me', label: 'Only me', sub: 'Completely private', icon: 'lock-closed-outline', color: '#dc2626' },
    ] as const;

    const currentAudience = AUDIENCE_OPTIONS.find(o => o.key === audience)!;

    const displayName = profile?.full_name || profile?.username || 'You';
    const avatarUrl = profile?.avatar_url
        || `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=D4FF31&color=000&size=150`;


    const pickMedia = async () => {
        if (mediaItems.length >= 5) {
            showToast('Limit Reached! 🚫 You can only add up to 5 items.', 'warning');
            return;
        }

        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
            showToast('Permission Denied! 📸 We need access to your photos.', 'warning');
            return;
        }
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images', 'videos'],
            allowsMultipleSelection: true,
            selectionLimit: 5 - mediaItems.length,
            quality: 0.85,
            videoMaxDuration: 90,
        });

        if (!result.canceled && result.assets) {
            const newItems = result.assets.map(asset => ({
                uri: asset.uri,
                type: asset.type === 'video' ? 'video' : 'image' as any,
                width: asset.width,
                height: asset.height
            }));
            setMediaItems([...mediaItems, ...newItems].slice(0, 5));
        }
    };

    const handleGetLocation = async () => {
        try {
            const { status } = await ExpoLocation.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                showToast('Permission Denied! 📍 Allow location access to auto-detect city.', 'warning');
                return;
            }
            const pos = await ExpoLocation.getCurrentPositionAsync({});
            const reverse = await ExpoLocation.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
            if (reverse.length > 0) {
                const item = reverse[0];
                const city = item.city || item.district || item.subregion;
                const country = item.country;
                if (city && country) setLocation(`${city}, ${country}`);
                else if (country) setLocation(country);
            }
        } catch {
            showToast('Oops! 📍 Could not fetch your location.', 'error');
        }
    };

    const searchUsers = async (query: string) => {
        if (!query) { setSearchResults([]); return; }
        setSearching(true);
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                [
                    Query.or([
                        Query.contains('username', query),
                        Query.contains('full_name', query)
                    ]),
                    Query.notEqual('$id', user?.$id || ''),
                    Query.limit(10)
                ]
            );

            setSearchResults(response.documents || []);
        } catch (e: any) {
            console.error('Error searching users in Appwrite:', e.message);
        } finally {
            setSearching(false);
        }
    };

    const toggleTagUser = (u: any) => {
        if (taggedUsers.find(tu => tu.id === u.id)) setTaggedUsers(taggedUsers.filter(tu => tu.id !== u.id));
        else setTaggedUsers([...taggedUsers, u]);
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const resetForm = () => {
        setCaption('');
        setMediaItems([]);
        setLocation('');
        setTaggedUsers([]);
        setSearchQuery('');
        setSearchResults([]);
        setAudience('everyone');
    };

    const handlePost = async () => {
        if (isSuspended) {
            showToast('Account Suspended! 🚫 Contact support for info.', 'error');
            return;
        }

        if (!caption.trim() && mediaItems.length === 0) {
            showToast('Nothing to post! ✍️ Write something or add media.', 'info');
            return;
        }
        if (!user) return;
        try {
            setUploading(true);
            const uploadedMedia: { url: string; type: 'image' | 'video' }[] = [];

            if (mediaItems.length > 0) {
                const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
                const uploadPreset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

                if (!cloudName || !uploadPreset) {
                    throw new Error('Cloudinary configuration missing in .env');
                }

                // Upload all media items in parallel
                const uploadPromises = mediaItems.map(async (item) => {
                    const isVideo = item.type === 'video';
                    const formData = new FormData();
                    formData.append('file', {
                        uri: item.uri,
                        type: isVideo ? 'video/mp4' : 'image/jpeg',
                        name: isVideo ? 'upload.mp4' : 'upload.jpg',
                    } as any);
                    formData.append('upload_preset', uploadPreset);

                    const resourceType = isVideo ? 'video' : 'image';
                    const response = await fetch(
                        `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
                        {
                            method: 'POST',
                            body: formData,
                        }
                    );

                    const data = await response.json();
                    if (data.error) throw new Error(data.error.message);
                    
                    return {
                        url: data.secure_url,
                        type: item.type,
                        width: item.width,
                        height: item.height
                    };
                });

                const results = await Promise.all(uploadPromises);
                uploadedMedia.push(...results);
            }

            // --- Content Moderation (OllOyHi Guard 🛡️) ---
            const moderatonResult = moderateText(caption);
            if (!moderatonResult.allowed) {
                try {
                    const warningData = await issueWarning(moderatonResult.reason || 'Blocked content');
                    if (warningData) {
                        showToast(`OllOyHi Guard 🛡️ ${moderatonResult.reason} (Warning ${warningData.count}/3)${warningData.isNowSuspended ? ' - Suspended!' : ''}`, 'warning');
                    }
                } catch (err) {
                    showToast(`OllOyHi Guard 🛡️ ${moderatonResult.reason || 'Content not allowed.'}`, 'warning');
                }
                setUploading(false);
                return;
            }

            // Content moderation can be moved to Appwrite Functions if needed in the future.
            // For now, we allow the post directly to ensure the app works without the custom backend.

            await databases.createDocument(
                DATABASE_ID,
                POSTS_COLLECTION_ID,
                ID.unique(),
                {
                    user_id: user.$id,
                    caption: caption.trim(),
                    image_url: uploadedMedia.length > 0 && uploadedMedia[0].type === 'image' ? uploadedMedia[0].url : null,
                    video_url: uploadedMedia.length > 0 && uploadedMedia[0].type === 'video' ? uploadedMedia[0].url : null,
                    media: uploadedMedia.length > 0 ? JSON.stringify(uploadedMedia) : null,
                    location: location || null,
                    tagged_user_ids: taggedUsers.map(u => u.id),
                    visibility: audience,
                }
            );

            // Increment post_count on profile document
            try {
                const currentProfile = await databases.getDocument(DATABASE_ID, PROFILES_COLLECTION_ID, user.$id);
                await databases.updateDocument(
                    DATABASE_ID,
                    PROFILES_COLLECTION_ID,
                    user.$id,
                    { post_count: (currentProfile.post_count || 0) + 1 }
                );
            } catch (e) {
                console.warn('Could not update post_count on profile:', e);
            }

            // Award XP for creating a post
            awardXp(10, 'post_created');

            await refreshProfile();
            resetForm(); // Clear the screen after successful post
            showToast('Post is live! 🎉', 'success');
            router.replace('/(tabs)');
        } catch (error: any) {
            showToast(error.message || 'Something went wrong 🔧', 'error');
        } finally {
            setUploading(false);
        }
    };

    const canPost = (caption.trim().length > 0 || mediaItems.length > 0) && !uploading;

    return (
        <SafeAreaView style={styles.container}>
            {/* ─── Header ─── */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Ionicons name="close" size={26} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Create post</Text>
                <TouchableOpacity
                    onPress={handlePost}
                    style={[styles.postBtn, !canPost && styles.postBtnDisabled]}
                    disabled={!canPost}
                >
                    {uploading
                        ? <ActivityIndicator size="small" color={colors.background} />
                        : <Text style={styles.postBtnText}>Post</Text>}
                </TouchableOpacity>
            </View>

            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

                    {/* ─── User Row ─── */}
                    <View style={styles.userRow}>
                        <Image source={{ uri: avatarUrl }} style={styles.avatar} />
                        <View style={{ flex: 1 }}>
                            <Text style={styles.userName}>{displayName}</Text>
                            {/* Audience pill */}
                            <TouchableOpacity style={styles.audiencePill} onPress={() => setAudienceModalVisible(true)}>
                                <Ionicons name={currentAudience.icon as any} size={12} color={currentAudience.color} />
                                <Text style={[styles.audiencePillText, { color: currentAudience.color }]}>{currentAudience.label}</Text>
                                <Ionicons name="chevron-down" size={12} color={currentAudience.color} />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* ─── Text Input ─── */}
                    <TextInput
                        style={styles.captionInput}
                        placeholder={`What's on your mind, ${profile?.full_name?.split(' ')[0] || 'there'}?`}
                        placeholderTextColor={colors.textMuted}
                        multiline
                        value={caption}
                        onChangeText={setCaption}
                        autoFocus
                        textAlignVertical="top"
                    />

                    {/* ─── Tagged / Location chips ─── */}
                    {(location || taggedUsers.length > 0) && (
                        <View style={styles.chips}>
                            {location ? (
                                <TouchableOpacity style={styles.chip} onPress={() => setLocationModalVisible(true)}>
                                    <Ionicons name="location-sharp" size={13} color={colors.primary} />
                                    <Text style={styles.chipText}>{location}</Text>
                                    <TouchableOpacity onPress={() => setLocation('')} hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                                        <Ionicons name="close-circle" size={14} color={colors.textMuted} />
                                    </TouchableOpacity>
                                </TouchableOpacity>
                            ) : null}
                            {taggedUsers.map(u => (
                                <TouchableOpacity key={u.id} style={styles.chip} onPress={() => toggleTagUser(u)}>
                                    <Ionicons name="person" size={13} color={colors.primary} />
                                    <Text style={styles.chipText}>{u.username}</Text>
                                    <Ionicons name="close-circle" size={14} color={colors.textMuted} />
                                </TouchableOpacity>
                            ))}
                        </View>
                    )}

                    {/* ─── Media Preview ─── */}
                    {mediaItems.length > 0 && (
                        <View style={styles.mediaScrollViewWrapper}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.mediaScrollView}>
                                {mediaItems.map((item, index) => (
                                    <View key={index} style={styles.mediaPreviewWrapper}>
                                        {item.type === 'video' ? (
                                            <View style={styles.mediaPreview}>
                                                <VideoPreview uri={item.uri} />
                                            </View>
                                        ) : (
                                            <Image source={{ uri: item.uri }} style={styles.mediaPreview} resizeMode="cover" />
                                        )}
                                        <TouchableOpacity 
                                            style={styles.removeMediaBtn} 
                                            onPress={() => setMediaItems(mediaItems.filter((_, i) => i !== index))}
                                        >
                                            <Ionicons name="close-circle" size={24} color="#fff" />
                                        </TouchableOpacity>
                                        {item.type === 'video' && (
                                            <View style={styles.videoBadge}>
                                                <Text style={styles.videoBadgeText}>🎬 Video</Text>
                                            </View>
                                        )}
                                    </View>
                                ))}
                                {mediaItems.length < 5 && (
                                    <TouchableOpacity style={styles.addMoreBtn} onPress={pickMedia}>
                                        <Ionicons name="add" size={32} color={colors.textMuted} />
                                        <Text style={styles.addMoreText}>Add more</Text>
                                    </TouchableOpacity>
                                )}
                            </ScrollView>
                        </View>
                    )}

                    <View style={{ flex: 1, minHeight: 40 }} />
                </ScrollView>

                {/* ─── Bottom Action Bar ─── */}
                <View style={styles.actionBar}>
                    <Text style={styles.actionBarLabel}>Add to your post</Text>
                    <View style={styles.actionButtons}>
                        <TouchableOpacity style={[styles.actionBtn, { flex: 1.5 }]} onPress={pickMedia}>
                            <View style={[styles.actionBtnIcon, { backgroundColor: '#e0f2fe' }]}>
                                <Ionicons name="images" size={20} color="#0284c7" />
                            </View>
                            <Text style={styles.actionBtnLabel}>Photos/Videos</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.actionBtn} onPress={() => setTagModalVisible(true)}>
                            <View style={[styles.actionBtnIcon, { backgroundColor: '#fce7f3' }]}>
                                <Ionicons name="people" size={20} color="#db2777" />
                            </View>
                            <Text style={styles.actionBtnLabel}>Tag</Text>
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.actionBtn} onPress={() => setLocationModalVisible(true)}>
                            <View style={[styles.actionBtnIcon, { backgroundColor: '#ede9fe' }]}>
                                <Ionicons name="location-sharp" size={20} color="#7c3aed" />
                            </View>
                            <Text style={styles.actionBtnLabel}>Location</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </KeyboardAvoidingView>

            {/* ─── Location Modal ─── */}
            <Modal visible={locationModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalSheet}>
                        <View style={styles.modalHandle} />
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Add Location</Text>
                            <TouchableOpacity onPress={() => setLocationModalVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.searchBar}>
                            <Ionicons name="location" size={18} color={colors.textMuted} />
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Enter a city or place..."
                                placeholderTextColor={colors.textMuted}
                                value={location}
                                onChangeText={setLocation}
                                autoFocus
                            />
                            {location ? <TouchableOpacity onPress={() => setLocation('')}><Ionicons name="close-circle" size={18} color={colors.textMuted} /></TouchableOpacity> : null}
                        </View>
                        <TouchableOpacity style={styles.autoDetectRow} onPress={handleGetLocation}>
                            <View style={[styles.actionBtnIcon, { backgroundColor: '#d1fae5' }]}>
                                <Ionicons name="navigate" size={18} color="#059669" />
                            </View>
                            <Text style={styles.autoDetectText}>Use Current Location</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.modalDoneBtn} onPress={() => setLocationModalVisible(false)}>
                            <Text style={styles.modalDoneBtnText}>Done</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* ─── Tag Modal ─── */}
            <Modal visible={tagModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalSheet}>
                        <View style={styles.modalHandle} />
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Tag People</Text>
                            <TouchableOpacity onPress={() => setTagModalVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        <View style={styles.searchBar}>
                            <Ionicons name="search" size={18} color={colors.textMuted} />
                            <TextInput
                                style={styles.searchInput}
                                placeholder="Search friends..."
                                placeholderTextColor={colors.textMuted}
                                value={searchQuery}
                                onChangeText={text => { setSearchQuery(text); searchUsers(text); }}
                            />
                        </View>
                        {searching
                            ? <ActivityIndicator style={{ marginTop: 24 }} color={colors.primary} />
                            : (
                                <FlatList
                                    data={searchResults}
                                    keyExtractor={item => item.id}
                                    style={{ marginTop: 8 }}
                                    renderItem={({ item }) => (
                                        <TouchableOpacity style={styles.userRow2} onPress={() => toggleTagUser(item)}>
                                            <Image
                                                source={{ uri: item.avatar_url || `https://ui-avatars.com/api/?name=${item.username}` }}
                                                style={styles.userAvatar}
                                            />
                                            <View style={{ flex: 1 }}>
                                                <Text style={styles.userUsername}>{item.full_name || item.username}</Text>
                                                <Text style={styles.userHandle}>@{item.username}</Text>
                                            </View>
                                            {taggedUsers.find(tu => tu.id === item.id) && (
                                                <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
                                            )}
                                        </TouchableOpacity>
                                    )}
                                    ListEmptyComponent={() => (
                                        <Text style={styles.emptyText}>{searchQuery ? 'No users found' : 'Search to tag friends'}</Text>
                                    )}
                                />
                            )}
                        <TouchableOpacity style={styles.modalDoneBtn} onPress={() => setTagModalVisible(false)}>
                            <Text style={styles.modalDoneBtnText}>Done {taggedUsers.length > 0 ? `(${taggedUsers.length} tagged)` : ''}</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* ─── Audience Modal ─── */}
            <Modal visible={audienceModalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalSheet}>
                        <View style={styles.modalHandle} />
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Who can see your post?</Text>
                            <TouchableOpacity onPress={() => setAudienceModalVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>
                        {AUDIENCE_OPTIONS.map((opt, idx) => {
                            const isSelected = audience === opt.key;
                            return (
                                <TouchableOpacity
                                    key={opt.key}
                                    style={[styles.audienceRow, idx < AUDIENCE_OPTIONS.length - 1 && styles.audienceRowBorder]}
                                    onPress={() => { setAudience(opt.key); setAudienceModalVisible(false); }}
                                    activeOpacity={0.7}
                                >
                                    <View style={[styles.audienceIcon, { backgroundColor: opt.color + '20' }]}>
                                        <Ionicons name={opt.icon as any} size={22} color={opt.color} />
                                    </View>
                                    <View style={{ flex: 1 }}>
                                        <Text style={[styles.audienceLabel, isSelected && { color: opt.color }]}>{opt.label}</Text>
                                        <Text style={styles.audienceSub}>{opt.sub}</Text>
                                    </View>
                                    {isSelected
                                        ? <Ionicons name="checkmark-circle" size={24} color={opt.color} />
                                        : <View style={styles.audienceUnchecked} />}
                                </TouchableOpacity>
                            );
                        })}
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
    // Header
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: colors.text,
    },
    postBtn: {
        backgroundColor: colors.primary,
        paddingHorizontal: 20,
        paddingVertical: 8,
        borderRadius: 20,
        minWidth: 70,
        alignItems: 'center',
    },
    postBtnDisabled: {
        opacity: 0.45,
    },
    postBtnText: {
        color: colors.background,
        fontWeight: '800',
        fontSize: 15,
    },
    // User row
    userRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 16,
        paddingBottom: 8,
        gap: 12,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: colors.input,
    },
    userName: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 4,
    },
    audiencePill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: colors.surface,
        borderRadius: 6,
        paddingHorizontal: 8,
        paddingVertical: 3,
        alignSelf: 'flex-start',
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    audiencePillText: {
        fontSize: 12,
        fontWeight: '600',
        color: colors.text,
    },
    // Caption
    captionInput: {
        fontSize: 18,
        color: colors.text,
        paddingHorizontal: 16,
        paddingBottom: 16,
        minHeight: 120,
        lineHeight: 26,
    },
    // Chips (location / tags)
    chips: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        paddingHorizontal: 16,
        gap: 8,
        marginBottom: 12,
    },
    chip: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: isDark ? '#1e293b' : '#f0f9ff',
        borderRadius: 20,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
    },
    chipText: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.text,
    },
    videoBadgeText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },
    // Multi-media ScrollView
    mediaScrollViewWrapper: {
        marginTop: 8,
        marginBottom: 16,
    },
    mediaScrollView: {
        paddingHorizontal: 16,
        gap: 12,
    },
    addMoreBtn: {
        width: width * 0.7,
        height: width * 0.75,
        borderRadius: 16,
        backgroundColor: colors.surface,
        borderWidth: 2,
        borderStyle: 'dashed',
        borderColor: colors.border,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    addMoreText: {
        color: colors.textMuted,
        fontWeight: '700',
        fontSize: 16,
    },
    mediaPreviewWrapper: {
        position: 'relative',
        width: width * 0.8,
        height: width * 0.75,
        borderRadius: 16,
        overflow: 'hidden',
        backgroundColor: colors.input,
    },
    mediaPreview: {
        width: '100%',
        height: '100%',
    },
    removeMediaBtn: {
        position: 'absolute',
        top: 10,
        right: 10,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.4,
        shadowRadius: 4,
        elevation: 4,
    },
    videoBadge: {
        position: 'absolute',
        bottom: 10,
        left: 10,
        backgroundColor: 'rgba(0,0,0,0.6)',
        borderRadius: 8,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    // Bottom action bar
    actionBar: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: colors.border,
        backgroundColor: colors.background,
        paddingHorizontal: 16,
        paddingTop: 12,
        paddingBottom: Platform.OS === 'ios' ? 24 : 16,
    },
    actionBarLabel: {
        fontSize: 13,
        fontWeight: '600',
        color: colors.textMuted,
        marginBottom: 12,
    },
    actionButtons: {
        flexDirection: 'row',
        justifyContent: 'space-around',
    },
    actionBtn: {
        alignItems: 'center',
        gap: 6,
        flex: 1,
    },
    actionBtnIcon: {
        width: 46,
        height: 46,
        borderRadius: 23,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnLabel: {
        fontSize: 11,
        fontWeight: '600',
        color: colors.textMuted,
    },
    // Modals
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.45)',
        justifyContent: 'flex-end',
    },
    modalSheet: {
        backgroundColor: colors.background,
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        paddingHorizontal: 20,
        paddingBottom: Platform.OS === 'ios' ? 40 : 24,
        maxHeight: '80%',
    },
    modalHandle: {
        width: 40,
        height: 4,
        borderRadius: 2,
        backgroundColor: colors.border,
        alignSelf: 'center',
        marginTop: 10,
        marginBottom: 4,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
        marginBottom: 14,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '700',
        color: colors.text,
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 46,
        gap: 10,
        marginBottom: 12,
    },
    searchInput: {
        flex: 1,
        fontSize: 15,
        color: colors.text,
    },
    autoDetectRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 10,
        marginBottom: 12,
    },
    autoDetectText: {
        fontSize: 15,
        fontWeight: '600',
        color: colors.text,
    },
    modalDoneBtn: {
        backgroundColor: colors.primary,
        height: 52,
        borderRadius: 26,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
    },
    modalDoneBtnText: {
        color: colors.background,
        fontSize: 16,
        fontWeight: '800',
    },
    // Tag modal items
    userRow2: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        gap: 12,
    },
    userAvatar: {
        width: 42,
        height: 42,
        borderRadius: 21,
        backgroundColor: colors.input,
    },
    userUsername: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
    },
    userHandle: {
        fontSize: 13,
        color: colors.textMuted,
        marginTop: 1,
    },
    emptyText: {
        textAlign: 'center',
        color: colors.textMuted,
        marginTop: 32,
        fontSize: 14,
    },
    // Audience modal
    audienceRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        gap: 14,
    },
    audienceRowBorder: {
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    audienceIcon: {
        width: 48,
        height: 48,
        borderRadius: 24,
        alignItems: 'center',
        justifyContent: 'center',
    },
    audienceLabel: {
        fontSize: 15,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 2,
    },
    audienceSub: {
        fontSize: 12,
        color: colors.textMuted,
        fontWeight: '400',
    },
    audienceUnchecked: {
        width: 24,
        height: 24,
        borderRadius: 12,
        borderWidth: 2,
        borderColor: colors.border,
    },
});
