import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import React from 'react';
import { Dimensions, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const { width } = Dimensions.get('window');

type PostMediaProps = {
    imageUrl?: string | null;
    videoUrl?: string | null;
    size?: number;
    height?: number;
    shouldPlay?: boolean;
};

/**
 * Renders a post's media — either a Video (if video_url exists) or an Image.
 * Optimized for data usage: lazy video initialization and expo-image caching.
 */
export default function PostMedia({ imageUrl, videoUrl, size = width, height = width, shouldPlay = false }: PostMediaProps) {
    const [isMuted, setIsMuted] = React.useState(true);


    // Helper to inject Cloudinary optimization tags
    const getOptimizedMediaUrl = (url: string | null | undefined, type: 'video' | 'image' = 'image') => {
        if (!url || !url.includes('cloudinary.com')) return url || '';

        // Base optimization: auto format and aggressive quality (eco)
        let transformation = 'f_auto,q_auto:eco';

        // Add size limits to prevent downloading massive 4K/Original files
        if (type === 'video') {
            // Drop to 480p for extreme data saving (standard for mobile feeds)
            transformation += ',w_480,c_limit';
        } else {
            transformation += ',w_1080,c_limit'; // Images stay clear but efficient
        }

        if (url.includes('/upload/') && !url.includes(transformation)) {
            // Remove existing optimization tags if any, then add new ones
            const cleanUrl = url.replace(/\/f_auto,q_auto:[^/]+\//, '/upload/').replace(/\/f_auto,q_auto\//, '/upload/');
            return cleanUrl.replace('/upload/', `/upload/${transformation}/`);
        }
        return url;
    };

    const optimizedVideoUrl = React.useMemo(() => getOptimizedMediaUrl(videoUrl, 'video'), [videoUrl]);
    const optimizedImageUrl = React.useMemo(() => getOptimizedMediaUrl(imageUrl, 'image'), [imageUrl]);

    // EXTREME DATA SAVING: Only pass the source if SHOULD PLAY.
    // This stops the video player from buffering in the background once you scroll away.
    const source = shouldPlay ? optimizedVideoUrl : '';

    const player = useVideoPlayer(source, (player) => {
        player.loop = true;
        player.muted = isMuted;
    });

    // Handle playback lifecycle and property sync
    React.useEffect(() => {
        if (shouldPlay) {
            // Re-sync properties on activation
            player.loop = true;
            player.muted = isMuted;
            player.play();
        } else {
            player.pause();
        }
    }, [shouldPlay, player, isMuted]);


    if (videoUrl) {
        return (
            <View style={[styles.mediaContainer, { width: size, height: height }]}>
                {/* 
                  Show the image (thumbnail) as a placeholder while video is not active or loading.
                  Using expo-image for high-performance caching.
                */}
                {/* 
                  Show the image (thumbnail) as a placeholder while video is not active.
                */}
                {!shouldPlay && optimizedImageUrl && (
                    <Image
                        source={{ uri: optimizedImageUrl }}
                        style={[styles.media, StyleSheet.absoluteFill, { width: size, height: height }]}
                        contentFit="contain"
                        transition={200}
                    />
                )}

                {shouldPlay && (
                    <VideoView
                        player={player}
                        style={[styles.media, { width: size, height: height }]}
                        contentFit="contain"
                        nativeControls={false}
                    />
                )}

                {/* Mute toggle shown when playing */}
                {shouldPlay && (

                    <TouchableOpacity
                        style={styles.muteButton}
                        onPress={() => setIsMuted(!isMuted)}
                        activeOpacity={0.7}
                    >
                        <Ionicons
                            name={isMuted ? "volume-mute" : "volume-high"}
                            size={18}
                            color="#fff"
                        />
                    </TouchableOpacity>
                )}
                <View style={styles.videoBadge}>
                    <Text style={styles.videoBadgeText}>🎬</Text>
                </View>
            </View>
        );
    }

    if (imageUrl) {
        return (
            <Image
                source={{ uri: optimizedImageUrl }}
                style={[styles.media, { width: size, height: height }]}
                contentFit="contain"
                transition={200}
            />
        );
    }

    // No media — render nothing (text-only post)
    return null;
}

const styles = StyleSheet.create({
    mediaContainer: {
        position: 'relative',
    },
    media: {
        backgroundColor: '#0f172a',
    },
    placeholder: {
        backgroundColor: '#e5e7eb',
    },
    videoBadge: {
        position: 'absolute',
        top: 10,
        right: 10,
        backgroundColor: 'rgba(0,0,0,0.55)',
        borderRadius: 8,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    videoBadgeText: {
        fontSize: 14,
    },
    muteButton: {
        position: 'absolute',
        bottom: 12,
        right: 12,
        backgroundColor: 'rgba(0,0,0,0.6)',
        width: 34,
        height: 34,
        borderRadius: 17,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.2)',
    },
});
