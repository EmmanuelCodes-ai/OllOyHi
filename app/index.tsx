import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { Animated, Dimensions, DimensionValue, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

const { width } = Dimensions.get('window');

type FloatingElementProps = {
    emoji: string;
    top?: DimensionValue;
    left?: DimensionValue;
    right?: DimensionValue;
    bottom?: DimensionValue;
    delay?: number;
    size?: number;
};

// A helper for floating icons to drift slightly up and down
const FloatingElement: React.FC<FloatingElementProps & { colors: any, isDark: boolean }> = ({ emoji, top, left, right, bottom, delay = 0, size = 42, colors, isDark }) => {
    const driftAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.loop(
            Animated.sequence([
                Animated.timing(driftAnim, {
                    toValue: -10,
                    duration: 3000 + delay,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
                Animated.timing(driftAnim, {
                    toValue: 0,
                    duration: 3000 + delay,
                    easing: Easing.inOut(Easing.sin),
                    useNativeDriver: true,
                }),
            ])
        ).start();
    }, [delay, driftAnim]);

    return (
        <Animated.View
            style={[
                styles.floatingIconContainer,
                {
                    top, left, right, bottom,
                    transform: [{ translateY: driftAnim }],
                    backgroundColor: colors.surface,
                    borderColor: colors.border,
                    borderWidth: 1,
                },
            ]}
        >
            <Text style={{ fontSize: size }}>{emoji}</Text>
        </Animated.View>
    );
};

export default function WelcomeScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();

    const handleGetStarted = () => {
        router.push('/signup');
    };

    const handleLogin = () => {
        router.push('/signin');
    };

    const gradientColors: [string, string, ...string[]] = isDark
        ? ['#0f172a', '#1e293b', '#0f172a']
        : ['#e0f2fe', '#fce7f3', '#fff7ed', '#ffffff'];

    return (
        <LinearGradient
            colors={gradientColors}
            locations={isDark ? [0, 0.5, 1] : [0, 0.4, 0.7, 1]}
            style={[styles.container, { backgroundColor: colors.background }]}
        >
            <SafeAreaView style={styles.safeArea}>

                {/* Top Floating Orbit Graphic Area */}
                <View style={styles.graphicContainer}>

                    {/* Centered Sparkle/Star Icon */}
                    <View style={styles.centerSparkle}>
                        <Ionicons name="sparkles" size={54} color="#fcd34d" />
                    </View>

                    {/* Thin Concentric Orbit Rings */}
                    <View style={[styles.orbit, styles.orbitInner, { borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.7)' }]} />
                    <View style={[styles.orbit, styles.orbitMiddle, { borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.7)' }]} />
                    <View style={[styles.orbit, styles.orbitOuter, { borderColor: isDark ? 'rgba(255, 255, 255, 0.1)' : 'rgba(255, 255, 255, 0.7)' }]} />

                    {/* Floating Avatar & Icon Elements */}
                    <FloatingElement emoji="📍" top="5%" right="25%" delay={500} size={36} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="👩🏻‍🦰" top="20%" right="5%" delay={100} size={50} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="🎉" top="45%" right="10%" delay={800} size={42} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="👩🏾‍🦱" bottom="15%" right="25%" delay={300} size={48} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="🌍" bottom="10%" left="30%" delay={700} size={44} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="👦🏻" top="42%" left="15%" delay={200} size={46} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="👧🏼" top="10%" left="20%" delay={600} size={40} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="📅" top="28%" left="35%" delay={400} size={36} colors={colors} isDark={isDark} />
                    <FloatingElement emoji="👴🏽" top="30%" right="35%" delay={900} size={40} colors={colors} isDark={isDark} />

                </View>

                {/* Bottom Call to Action Text Area */}
                <View style={styles.contentContainer}>

                    <Text style={[styles.logoLabel, { color: colors.textMuted }]}>
                        OllOyHi <Ionicons name="sparkles" size={14} color={colors.textMuted} />
                    </Text>

                    <Text style={[styles.titleText, { color: colors.text, marginBottom: 40 }]}>
                        Start friendship with <Text style={{ color: '#3b82f6' }}>Hi</Text>
                    </Text>

                    {/* Setup Action */}
                    <TouchableOpacity
                        style={[styles.button, { backgroundColor: colors.text }]}
                        onPress={handleGetStarted}
                        activeOpacity={0.8}
                    >
                        <Text style={[styles.buttonText, { color: colors.background }]}>Get Started</Text>
                    </TouchableOpacity>

                    {/* Quick Login Link per request */}
                    <View style={styles.loginRow}>
                        <Text style={[styles.loginText, { color: colors.textMuted }]}>You already have an account? </Text>
                        <TouchableOpacity onPress={handleLogin} activeOpacity={0.6}>
                            <Text style={[styles.loginActionText, { color: colors.text }]}>Login</Text>
                        </TouchableOpacity>
                    </View>

                </View>

            </SafeAreaView>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
    },
    safeArea: {
        flex: 1,
    },
    graphicContainer: {
        flex: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        marginTop: 20,
    },
    centerSparkle: {
        position: 'absolute',
        zIndex: 10,
        shadowColor: '#fcd34d',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.8,
        shadowRadius: 20,
        elevation: 10,
    },
    orbit: {
        position: 'absolute',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.7)',
        borderRadius: 999,
    },
    orbitInner: {
        width: width * 0.45,
        height: width * 0.45,
    },
    orbitMiddle: {
        width: width * 0.75,
        height: width * 0.75,
    },
    orbitOuter: {
        width: width * 1.05,
        height: width * 1.05,
    },
    floatingIconContainer: {
        position: 'absolute',
        backgroundColor: '#ffffff',
        borderRadius: 50,
        padding: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 5,
        alignItems: 'center',
        justifyContent: 'center',
    },
    contentContainer: {
        flex: 1,
        paddingHorizontal: 30,
        backgroundColor: 'transparent',
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingBottom: 40,
    },
    logoLabel: {
        fontSize: 22,
        fontWeight: '700',
        color: '#6b7280', // cool gray
        marginBottom: 8,
        letterSpacing: -0.5,
    },
    titleText: {
        fontSize: 40,
        fontWeight: '800',
        color: '#111827',
        textAlign: 'center',
        letterSpacing: -1,
    },


    button: {
        backgroundColor: '#111827', // Pitch black pill shape
        width: '100%',
        paddingVertical: 18,
        borderRadius: 99,
        alignItems: 'center',
        marginBottom: 24,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 8,
    },
    buttonText: {
        color: '#ffffff',
        fontSize: 18,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    loginRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    loginText: {
        color: '#4b5563',
        fontSize: 15,
        fontWeight: '500',
    },
    loginActionText: {
        color: '#111827',
        fontSize: 15,
        fontWeight: '700',
    },
});
