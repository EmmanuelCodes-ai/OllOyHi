import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { Animated, StyleSheet, Text, View, Dimensions, Platform, TouchableWithoutFeedback } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from './ThemeContext';

type ToastType = 'success' | 'error' | 'info' | 'warning';

interface Toast {
    id: string;
    message: string;
    type: ToastType;
    icon?: string;
}

interface ToastContextType {
    showToast: (message: string, type?: ToastType, icon?: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const [toast, setToast] = useState<Toast | null>(null);
    const { colors, isDark } = useTheme();
    const slideAnim = useRef(new Animated.Value(-100)).current;
    const opacityAnim = useRef(new Animated.Value(0)).current;
    const timeoutRef = useRef<NodeJS.Timeout | null>(null);

    const hideToast = useCallback(() => {
        Animated.parallel([
            Animated.timing(slideAnim, {
                toValue: -100,
                duration: 400,
                useNativeDriver: true,
            }),
            Animated.timing(opacityAnim, {
                toValue: 0,
                duration: 300,
                useNativeDriver: true,
            }),
        ]).start(() => {
            setToast(null);
        });
    }, [slideAnim, opacityAnim]);

    const showToast = useCallback((message: string, type: ToastType = 'success', icon?: string) => {
        // Clear any existing timeout
        if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
        }

        const id = Math.random().toString(36).substring(7);
        setToast({ id, message, type, icon });

        // Reset animations
        slideAnim.setValue(-100);
        opacityAnim.setValue(0);

        // Slide in
        Animated.parallel([
            Animated.spring(slideAnim, {
                toValue: 20, // Distance from top
                tension: 40,
                friction: 7,
                useNativeDriver: true,
            }),
            Animated.timing(opacityAnim, {
                toValue: 1,
                duration: 300,
                useNativeDriver: true,
            }),
        ]).start();

        // Auto hide after 4 seconds
        timeoutRef.current = setTimeout(() => {
            hideToast();
        }, 4000) as any;
    }, [hideToast, slideAnim, opacityAnim]);

    const getIconName = (type: ToastType, customIcon?: string): any => {
        if (customIcon) return customIcon;
        switch (type) {
            case 'success': return 'checkmark-circle';
            case 'error': return 'alert-circle';
            case 'warning': return 'warning';
            case 'info': return 'information-circle';
            default: return 'notifications';
        }
    };

    const getIconColor = (type: ToastType) => {
        switch (type) {
            case 'success': return '#10b981';
            case 'error': return '#ef4444';
            case 'warning': return '#f59e0b';
            case 'info': return '#3b82f6';
            default: return colors.primary;
        }
    };

    return (
        <ToastContext.Provider value={{ showToast }}>
            {children}
            {toast && (
                <View style={[styles.container, { top: Platform.OS === 'ios' ? 60 : 40 }]}>
                    <TouchableWithoutFeedback onPress={hideToast}>
                        <Animated.View
                            style={[
                                styles.toast,
                                {
                                    backgroundColor: isDark ? 'rgba(30, 41, 59, 0.95)' : 'rgba(255, 255, 255, 0.95)',
                                    borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(0, 0, 0, 0.05)',
                                    transform: [{ translateY: slideAnim }],
                                    opacity: opacityAnim,
                                }
                            ]}
                        >
                            <View style={styles.content}>
                                <View style={[styles.iconBox, { backgroundColor: getIconColor(toast.type) + '15' }]}>
                                    <Ionicons name={getIconName(toast.type, toast.icon)} size={22} color={getIconColor(toast.type)} />
                                </View>
                                <View style={styles.textBox}>
                                    <Text style={[styles.message, { color: colors.text }]}>{toast.message}</Text>
                                </View>
                            </View>
                            <View style={[styles.progressIndicator, { backgroundColor: getIconColor(toast.type) }]} />
                        </Animated.View>
                    </TouchableWithoutFeedback>
                </View>
            )}
        </ToastContext.Provider>
    );
};

export const useToast = () => {
    const context = useContext(ToastContext);
    if (!context) throw new Error('useToast must be used within a ToastProvider');
    return context;
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        left: 0,
        right: 0,
        zIndex: 9999,
        alignItems: 'center',
        pointerEvents: 'box-none',
    },
    toast: {
        width: SCREEN_WIDTH - 40,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderRadius: 20,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.15,
        shadowRadius: 15,
        elevation: 10,
        overflow: 'hidden',
    },
    content: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    iconBox: {
        width: 36,
        height: 36,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
    },
    textBox: {
        flex: 1,
    },
    message: {
        fontSize: 15,
        fontWeight: '600',
        lineHeight: 20,
    },
    progressIndicator: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        height: 3,
        width: '100%',
        opacity: 0.8,
    }
});
