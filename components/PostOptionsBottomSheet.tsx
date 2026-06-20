import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
    Dimensions,
    Modal,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
    runOnJS,
    useAnimatedStyle,
    useSharedValue,
    withSpring,
    withTiming,
} from 'react-native-reanimated';
import { useTheme } from '../context/ThemeContext';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');
const SHEET_HEIGHT = 220; // Smaller height for options

interface PostOptionsBottomSheetProps {
    isVisible: boolean;
    onClose: () => void;
    onDelete: () => void;
    isAuthor: boolean;
}

export default function PostOptionsBottomSheet({ isVisible, onClose, onDelete, isAuthor }: PostOptionsBottomSheetProps) {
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

    const gesture = Gesture.Pan()
        .onUpdate((event) => {
            if (event.translationY > 0) {
                translateY.value = event.translationY;
            }
        })
        .onEnd((event) => {
            if (event.translationY > 50 || event.velocityY > 500) {
                translateY.value = withTiming(SHEET_HEIGHT, {}, () => {
                    runOnJS(onClose)();
                });
            } else {
                translateY.value = withSpring(0);
            }
        });

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));

    const styles = getStyles(colors, isDark);

    const options = [
        ...(isAuthor ? [{
            id: 'delete',
            label: 'Delete Post',
            icon: 'trash-outline',
            color: '#FF3B30',
            bgColor: 'rgba(255, 59, 48, 0.1)',
            onPress: () => {
                onClose();
                onDelete();
            }
        }] : []),
        {
            id: 'report',
            label: 'Report Post',
            icon: 'flag-outline',
            color: colors.text,
            bgColor: colors.surface,
            onPress: () => {
                // Future implementation
                onClose();
            }
        },
        {
            id: 'cancel',
            label: 'Cancel',
            icon: 'close-outline',
            color: colors.text,
            bgColor: colors.surface,
            onPress: onClose
        }
    ];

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
                <GestureDetector gesture={gesture}>
                    <Animated.View style={[styles.sheet, animatedStyle]}>
                        <View style={styles.handle} />

                        <View style={styles.content}>
                            {options.map((option) => (
                                <TouchableOpacity
                                    key={option.id}
                                    style={styles.optionItem}
                                    onPress={option.onPress}
                                >
                                    <View style={[styles.iconContainer, { backgroundColor: option.bgColor }]}>
                                        <Ionicons name={option.icon as any} size={22} color={option.color} />
                                    </View>
                                    <Text style={[styles.optionText, { color: option.color }]}>{option.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </Animated.View>
                </GestureDetector>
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
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: SHEET_HEIGHT,
        backgroundColor: colors.background,
        borderTopLeftRadius: 32,
        borderTopRightRadius: 32,
        paddingTop: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -10 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 20,
    },
    handle: {
        width: 36,
        height: 4,
        backgroundColor: colors.border,
        borderRadius: 2,
        alignSelf: 'center',
        marginBottom: 20,
    },
    content: {
        paddingHorizontal: 20,
    },
    optionItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        marginBottom: 8,
    },
    iconContainer: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 16,
    },
    optionText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
});
