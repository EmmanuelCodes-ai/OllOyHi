import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../context/ThemeContext';

export default function HelpScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const helpItems = [
        { icon: 'book-outline', title: 'Getting Started', description: 'Learn how to post, climb, and level up.' },
        { icon: 'shield-checkmark-outline', title: 'Account Security', description: 'Managing passwords and account protection.' },
        { icon: 'people-outline', title: 'Community Guidelines', description: 'Help us keep OllOyHi a positive space.' },
        { icon: 'bug-outline', title: 'Report a Bug', description: 'Found an issue? Let our team know.' },
        { icon: 'mail-outline', title: 'Contact Support', description: 'Reach out to us directly for help.' },
    ];

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Help & Support</Text>
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.searchBar}>
                    <Ionicons name="search" size={20} color={colors.textMuted} />
                    <Text style={styles.searchPlaceholder}>How can we help you?</Text>
                </View>

                <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>

                {helpItems.map((item, index) => (
                    <TouchableOpacity key={index} style={styles.helpCard}>
                        <View style={styles.iconContainer}>
                            <Ionicons name={item.icon as any} size={22} color={colors.primary} />
                        </View>
                        <View style={styles.textContainer}>
                            <Text style={styles.itemTitle}>{item.title}</Text>
                            <Text style={styles.itemDescription}>{item.description}</Text>
                        </View>
                        <Ionicons name="chevron-forward" size={18} color={colors.border} />
                    </TouchableOpacity>
                ))}

                <View style={styles.footer}>
                    <Text style={styles.footerText}>Version 1.0.0 (Building 42)</Text>
                    <Text style={styles.footerLove}>Made with Love by OllOyHi Team</Text>
                </View>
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
    },
    searchBar: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: colors.border,
        marginBottom: 32,
    },
    searchPlaceholder: {
        marginLeft: 12,
        color: colors.textMuted,
        fontSize: 15,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 16,
        marginLeft: 4,
    },
    helpCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        padding: 20,
        borderRadius: 20,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: colors.border,
    },
    iconContainer: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: colors.background,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 16,
    },
    textContainer: {
        flex: 1,
    },
    itemTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 2,
    },
    itemDescription: {
        fontSize: 13,
        color: colors.textMuted,
    },
    footer: {
        marginTop: 40,
        alignItems: 'center',
        marginBottom: 20,
    },
    footerText: {
        fontSize: 12,
        color: colors.textMuted,
    },
    footerLove: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 4,
        fontStyle: 'italic',
    }
});
