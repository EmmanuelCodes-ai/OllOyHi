import React, { useEffect, useState } from 'react';
import {
    Dimensions,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming
} from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = 220;

const EMOJIS = ['❤️', '😂', '😮', '😢', '🙏', '🔥', '👍', '💯'];

interface MessageReactionsBottomSheetProps {
    isVisible: boolean;
    onClose: () => void;
    onSelectReaction: (emoji: string) => void;
}

export default function MessageReactionsBottomSheet({ isVisible, onClose, onSelectReaction }: MessageReactionsBottomSheetProps) {
    const { colors, isDark } = useTheme();
    const translateY = useSharedValue(SHEET_HEIGHT);
    const [mounted, setMounted] = useState(isVisible);

    useEffect(() => {
        if (isVisible) {
            setMounted(true);
            translateY.value = withSpring(0, {
                damping: 20,
                stiffness: 90,
            });
        } else {
            translateY.value = withTiming(SHEET_HEIGHT, {}, (finished) => {
                if (finished) {
                    runOnJS(setMounted)(false);
                }
            });
        }
    }, [isVisible]);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));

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
                <Animated.View style={[styles.sheet, { backgroundColor: colors.background }, animatedStyle]}>
                    <View style={[styles.handle, { backgroundColor: colors.border }]} />

                    <Text style={[styles.title, { color: colors.text }]}>React to Message</Text>

                    <View style={styles.emojiGrid}>
                        {EMOJIS.map((emoji) => (
                            <TouchableOpacity
                                key={emoji}
                                style={[styles.emojiBtn, { backgroundColor: colors.surface }]}
                                onPress={() => {
                                    onSelectReaction(emoji);
                                    onClose();
                                }}
                            >
                                <Text style={styles.emojiText}>{emoji}</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    modalContainer: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0,0,0,0.4)',
    },
    sheet: {
        height: SHEET_HEIGHT,
        borderTopLeftRadius: 30,
        borderTopRightRadius: 30,
        paddingTop: 12,
        paddingHorizontal: 20,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 20,
    },
    handle: {
        width: 40,
        height: 5,
        borderRadius: 3,
        alignSelf: 'center',
        marginBottom: 20,
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
        textAlign: 'center',
        marginBottom: 20,
    },
    emojiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'center',
        gap: 12,
    },
    emojiBtn: {
        width: 60,
        height: 60,
        borderRadius: 30,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.05)',
    },
    emojiText: {
        fontSize: 28,
    },
});
