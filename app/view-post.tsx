import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import PostCard from '../components/PostCard';
import { useTheme } from '../context/ThemeContext';
import { databases } from '../lib/appwrite';

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const POSTS_COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_POSTS_COLLECTION_ID || 'posts';
const PROFILES_COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles';

export default function ViewPostScreen() {
    const { id } = useLocalSearchParams();
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const [post, setPost] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (id) {
            fetchPost();
        }
    }, [id]);

    const fetchPost = async () => {
        setLoading(true);
        try {
            const data = await databases.getDocument(
                DATABASE_ID,
                POSTS_COLLECTION_ID,
                id as string
            );

            if (!data) throw new Error('Post not found');

            // Fetch profile for this post
            const profile = await databases.getDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                data.user_id
            );

            setPost({
                ...data,
                id: data.$id,
                created_at: data.$createdAt,
                profiles: profile
            });
        } catch (err: any) {
            console.error('Error fetching post in Appwrite:', err.message);
            setError(err.message || 'Could not find this post');
        } finally {
            setLoading(false);
        }
    };

    const styles = getStyles(colors, isDark);

    if (loading) {
        return (
            <View style={styles.center}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    if (error || !post) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                        <Ionicons name="arrow-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Post</Text>
                    <View style={{ width: 40 }} />
                </View>
                <View style={styles.center}>
                    <Ionicons name="alert-circle-outline" size={60} color={colors.textMuted} />
                    <Text style={styles.errorText}>{error || 'Post not found'}</Text>
                    <TouchableOpacity
                        style={styles.retryButton}
                        onPress={() => router.replace('/(tabs)' as any)}
                    >
                        <Text style={styles.retryText}>Go to Feed</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Post</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scrollContent}>
                <PostCard post={post} isActive={true} />
                <View style={styles.footerPadding} />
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
        justifyContent: 'space-between',
        paddingHorizontal: 15,
        height: 60,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    backButton: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    scrollContent: {
        flexGrow: 1,
    },
    errorText: {
        fontSize: 16,
        color: colors.textMuted,
        textAlign: 'center',
        marginTop: 10,
        marginBottom: 20,
    },
    retryButton: {
        backgroundColor: colors.primary,
        paddingHorizontal: 20,
        paddingVertical: 10,
        borderRadius: 20,
    },
    retryText: {
        color: '#000',
        fontWeight: '700',
    },
    footerPadding: {
        height: 40,
    },
});
