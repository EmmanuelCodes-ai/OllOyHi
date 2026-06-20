import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

export default function AboutScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>About OllOyHi</Text>
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.logoInfo}>
                    <View style={styles.logoContainer}>
                        <Text style={styles.logoText}>O</Text>
                    </View>
                    <Text style={styles.appName}>OllOyHi</Text>
                    <Text style={styles.appVersion}>Version 1.0.0</Text>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Our Mission</Text>
                    <Text style={styles.paragraph}>
                        OllOyHi is more than just a social media app. It's a platform designed for the adventurous, the creative, and the ambitious. We believe in connecting people through shared experiences, whether you're climbing a mountain, coding a project, or sharing a moment.
                    </Text>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>The "OllOyHi" Name</Text>
                    <Text style={styles.paragraph}>
                        The name represents a friendly greeting that echoes through the community. It's about being seen, being heard, and being part of something bigger.
                    </Text>
                </View>

                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Built for You</Text>
                    <Text style={styles.paragraph}>
                        Every feature, from the XP rank system to the real-time leaderboard, is built to motivate you and celebrate your progress. We are constantly evolving based on your feedback.
                    </Text>
                </View>

                <View style={styles.linksSection}>
                    <TouchableOpacity style={styles.linkRow}>
                        <Text style={styles.linkText}>Terms of Service</Text>
                        <Ionicons name="open-outline" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.linkRow} onPress={() => router.push('/privacy')}>
                        <Text style={styles.linkText}>Privacy Policy</Text>
                        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.linkRow}>
                        <Text style={styles.linkText}>Open Source Licenses</Text>
                        <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                    </TouchableOpacity>
                </View>

                <Text style={styles.copyright}>© 2026 OllOyHi Inc. All rights reserved.</Text>
            </ScrollView>
        </SafeAreaView>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 20,
        paddingVertical: 15,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 15,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: colors.text,
    },
    content: {
        padding: 24,
        alignItems: 'center',
    },
    logoInfo: {
        alignItems: 'center',
        marginBottom: 40,
        marginTop: 20,
    },
    logoContainer: {
        width: 80,
        height: 80,
        borderRadius: 20,
        backgroundColor: colors.primary,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.3,
        shadowRadius: 15,
        elevation: 10,
    },
    logoText: {
        fontSize: 48,
        fontWeight: '900',
        color: '#000',
    },
    appName: {
        fontSize: 28,
        fontWeight: '900',
        color: colors.text,
        letterSpacing: -1,
    },
    appVersion: {
        fontSize: 14,
        color: colors.textMuted,
        marginTop: 4,
    },
    section: {
        width: '100%',
        marginBottom: 32,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 10,
    },
    paragraph: {
        fontSize: 15,
        lineHeight: 24,
        color: colors.text,
        opacity: 0.8,
    },
    linksSection: {
        width: '100%',
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: 16,
    },
    linkRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border + '40',
    },
    linkText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
    copyright: {
        marginTop: 40,
        fontSize: 12,
        color: colors.textMuted,
        marginBottom: 20,
    }
});
