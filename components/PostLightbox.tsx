import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useCallback, useState } from 'react';
import {
    Dimensions,
    Modal,
    Platform,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
    StyleSheet,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

type MediaItem = {
    url: string;
    type: 'image' | 'video';
};

type Props = {
    visible: boolean;
    items: MediaItem[];
    initialIndex: number;
    onClose: () => void;
};

// ── Single zoomable image ───────────────────────────────────────────────────
function ZoomableImage({ uri }: { uri: string }) {
    const scale = useSharedValue(1);
    const savedScale = useSharedValue(1);
    const translateX = useSharedValue(0);
    const translateY = useSharedValue(0);
    const savedX = useSharedValue(0);
    const savedY = useSharedValue(0);

    const pinch = Gesture.Pinch()
        .onUpdate((e) => {
            scale.value = Math.max(1, Math.min(savedScale.value * e.scale, 5));
        })
        .onEnd(() => {
            if (scale.value < 1.05) {
                scale.value = withSpring(1);
                translateX.value = withSpring(0);
                translateY.value = withSpring(0);
                savedScale.value = 1;
                savedX.value = 0;
                savedY.value = 0;
            } else {
                savedScale.value = scale.value;
            }
        });

    const pan = Gesture.Pan()
        .averageTouches(true)
        .onUpdate((e) => {
            translateX.value = savedX.value + e.translationX;
            translateY.value = savedY.value + e.translationY;
        })
        .onEnd(() => {
            savedX.value = translateX.value;
            savedY.value = translateY.value;
        });

    const doubleTap = Gesture.Tap()
        .numberOfTaps(2)
        .onEnd(() => {
            if (scale.value > 1.5) {
                scale.value = withSpring(1);
                translateX.value = withSpring(0);
                translateY.value = withSpring(0);
                savedScale.value = 1;
                savedX.value = 0;
                savedY.value = 0;
            } else {
                scale.value = withSpring(2.5);
                savedScale.value = 2.5;
            }
        });

    const composed = Gesture.Simultaneous(pinch, pan, doubleTap);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [
            { translateX: translateX.value },
            { translateY: translateY.value },
            { scale: scale.value },
        ],
    }));

    return (
        <GestureDetector gesture={composed}>
            <Animated.View style={[styles.mediaPage, animatedStyle]}>
                <Image
                    source={{ uri }}
                    style={styles.fullImage}
                    contentFit="contain"
                    transition={200}
                />
            </Animated.View>
        </GestureDetector>
    );
}

// ── Single full-screen video ────────────────────────────────────────────────
function FullVideo({ uri }: { uri: string }) {
    const [muted, setMuted] = useState(false);
    const player = useVideoPlayer(uri, (p) => {
        p.loop = true;
        p.muted = false;
        p.play();
    });

    return (
        <View style={styles.mediaPage}>
            <VideoView
                player={player}
                style={styles.fullImage}
                contentFit="contain"
                nativeControls={false}
            />
            <TouchableOpacity
                style={styles.muteBtn}
                onPress={() => {
                    player.muted = !muted;
                    setMuted(!muted);
                }}
            >
                <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={20} color="#fff" />
            </TouchableOpacity>
        </View>
    );
}

// ── Main Lightbox ───────────────────────────────────────────────────────────
export default function PostLightbox({ visible, items, initialIndex, onClose }: Props) {
    const [current, setCurrent] = useState(initialIndex);

    // Reset to initial slide every time the modal opens
    React.useEffect(() => {
        if (visible) setCurrent(initialIndex);
    }, [visible, initialIndex]);

    const goNext = useCallback(() => {
        if (current < items.length - 1) setCurrent((c) => c + 1);
    }, [current, items.length]);

    const goPrev = useCallback(() => {
        if (current > 0) setCurrent((c) => c - 1);
    }, [current]);

    // Swipe-to-dismiss (vertical drag)
    const translateY = useSharedValue(0);
    const opacity = useSharedValue(1);
    const dismiss = useCallback(() => { onClose(); }, [onClose]);

    const swipe = Gesture.Pan()
        .activeOffsetY([-20, 20])
        .onUpdate((e) => {
            translateY.value = e.translationY;
            opacity.value = Math.max(0.3, 1 - Math.abs(e.translationY) / 300);
        })
        .onEnd((e) => {
            if (Math.abs(e.translationY) > 120) {
                translateY.value = withTiming(e.translationY > 0 ? SCREEN_H : -SCREEN_H, { duration: 200 });
                opacity.value = withTiming(0, { duration: 200 }, () => {
                    runOnJS(dismiss)();
                    translateY.value = 0;
                    opacity.value = 1;
                });
            } else {
                translateY.value = withSpring(0);
                opacity.value = withSpring(1);
            }
        });

    const bgStyle = useAnimatedStyle(() => ({
        opacity: opacity.value,
    }));
    const contentStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));

    if (!visible || items.length === 0) return null;

    const item = items[current];

    return (
        <Modal
            visible={visible}
            transparent
            statusBarTranslucent
            animationType="fade"
            onRequestClose={onClose}
        >
            <StatusBar hidden />
            <GestureHandlerRootView style={{ flex: 1 }}>
                <Animated.View style={[styles.backdrop, bgStyle]} />

                <GestureDetector gesture={swipe}>
                    <Animated.View style={[styles.container, contentStyle]}>

                        {/* Close button */}
                        <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
                            <Ionicons name="close" size={28} color="#fff" />
                        </TouchableOpacity>

                        {/* Counter */}
                        {items.length > 1 && (
                            <View style={styles.counter}>
                                <Text style={styles.counterText}>{current + 1} / {items.length}</Text>
                            </View>
                        )}

                        {/* Media */}
                        <View style={styles.mediaWrapper}>
                            {item.type === 'video'
                                ? <FullVideo uri={item.url} />
                                : <ZoomableImage uri={item.url} />
                            }
                        </View>

                        {/* Prev / Next arrows */}
                        {current > 0 && (
                            <TouchableOpacity style={[styles.arrow, styles.arrowLeft]} onPress={goPrev}>
                                <Ionicons name="chevron-back" size={28} color="#fff" />
                            </TouchableOpacity>
                        )}
                        {current < items.length - 1 && (
                            <TouchableOpacity style={[styles.arrow, styles.arrowRight]} onPress={goNext}>
                                <Ionicons name="chevron-forward" size={28} color="#fff" />
                            </TouchableOpacity>
                        )}

                    </Animated.View>
                </GestureDetector>
            </GestureHandlerRootView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: '#000',
    },
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    closeBtn: {
        position: 'absolute',
        top: Platform.OS === 'ios' ? 52 : 16,
        right: 16,
        zIndex: 20,
        backgroundColor: 'rgba(0,0,0,0.5)',
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    counter: {
        position: 'absolute',
        top: Platform.OS === 'ios' ? 56 : 20,
        alignSelf: 'center',
        zIndex: 20,
        backgroundColor: 'rgba(0,0,0,0.5)',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 20,
    },
    counterText: {
        color: '#fff',
        fontWeight: '700',
        fontSize: 14,
    },
    mediaWrapper: {
        width: SCREEN_W,
        height: SCREEN_H,
        justifyContent: 'center',
        alignItems: 'center',
    },
    mediaPage: {
        width: SCREEN_W,
        height: SCREEN_H,
        justifyContent: 'center',
        alignItems: 'center',
    },
    fullImage: {
        width: SCREEN_W,
        height: SCREEN_H,
    },
    muteBtn: {
        position: 'absolute',
        bottom: 40,
        right: 20,
        backgroundColor: 'rgba(0,0,0,0.6)',
        width: 40,
        height: 40,
        borderRadius: 20,
        alignItems: 'center',
        justifyContent: 'center',
    },
    arrow: {
        position: 'absolute',
        top: '50%',
        zIndex: 10,
        backgroundColor: 'rgba(0,0,0,0.45)',
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: -22,
    },
    arrowLeft: { left: 12 },
    arrowRight: { right: 12 },
});
