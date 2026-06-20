import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { OAuthProvider, Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APPWRITE_CONFIG } from '../constants/AppwriteConfig';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { databases } from '../lib/appwrite';

export default function SignInScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const [identifier, setIdentifier] = useState(''); // Can be email or username
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const { signIn, signInWithOAuth } = useAuth();
    const { showToast } = useToast();
    const [socialLoading, setSocialLoading] = useState(false);

    const handleSocialLogin = async (provider: OAuthProvider) => {
        try {
            setSocialLoading(true);
            await signInWithOAuth(provider);
            showToast('Welcome back! 🚀', 'success');
        } catch (error: any) {
            showToast(error.message || 'Login failed', 'error');
        } finally {
            setSocialLoading(false);
        }
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const handleSignIn = async () => {
        if (!identifier || !password) {
            showToast('Enter your details to climb! 🧗', 'info');
            return;
        }

        setLoading(true);
        try {
            let loginEmail = identifier.trim();
            const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
            const PROFILES_COLLECTION_ID = APPWRITE_CONFIG.COLLECTIONS.PROFILES;

            // If the identifier is not an email, we resolve it via the Appwrite profiles collection
            if (!loginEmail.includes('@')) {
                try {
                    const profileRes = await databases.listDocuments(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        [Query.equal('username', loginEmail), Query.limit(1)]
                    );
                    if (profileRes.documents.length > 0) {
                        loginEmail = profileRes.documents[0].email;
                    } else {
                        showToast(`Username "${loginEmail}" not found 🔍`, 'error');
                        setLoading(false);
                        return;
                    }
                } catch (err: any) {
                    console.warn('[Resolve] Error searching username:', err.message);
                    showToast('Could not find that user. Try your email? 📧', 'warning');
                    setLoading(false);
                    return;
                }
            }

            await signIn(loginEmail, password);
            showToast('Logged in! Let\'s go! 🎉', 'success');
            router.replace('/(tabs)');
        } catch (error: any) {
            // Check for Appwrite specific error for "password"
            const msg = error.message || 'An unknown error occurred';
            showToast(msg, 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView 
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
            >
                <ScrollView 
                    style={{ flex: 1 }}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    <View style={styles.content}>
                        {/* Header */}
                        <View style={styles.header}>
                            <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.backButton}>
                                <Ionicons name="arrow-back" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        {/* Title Section */}
                        <View style={styles.textSection}>
                            <Text style={styles.title}>Welcome Back</Text>
                            <Text style={styles.subtitle}>Log in to OllOyHi and stay connected.</Text>
                        </View>

                        {/* Form */}
                        <View style={styles.formContainer}>
                            <View style={styles.inputGroup}>
                                <Text style={styles.inputLabel}>Username or Email</Text>
                                <View style={styles.inputWrapper}>
                                    <Ionicons name="person-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                                    <TextInput
                                        style={styles.input}
                                        placeholder="Enter username or email"
                                        placeholderTextColor="#9ca3af"
                                        autoCapitalize="none"
                                        value={identifier}
                                        onChangeText={setIdentifier}
                                        editable={!loading}
                                    />
                                </View>
                            </View>

                            <View style={styles.inputGroup}>
                                <View style={styles.labelRow}>
                                    <Text style={styles.inputLabel}>Password</Text>
                                    <TouchableOpacity onPress={() => router.push('/forgot-password')}>
                                        <Text style={styles.forgotText}>Forgot?</Text>
                                    </TouchableOpacity>
                                </View>
                                <View style={styles.inputWrapper}>
                                    <Ionicons name="lock-closed-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                                    <TextInput
                                        style={styles.input}
                                        placeholder="••••••••"
                                        placeholderTextColor="#9ca3af"
                                        secureTextEntry={!showPassword}
                                        value={password}
                                        onChangeText={setPassword}
                                        editable={!loading}
                                    />
                                    <TouchableOpacity onPress={() => setShowPassword(p => !p)} activeOpacity={0.6}>
                                        <Ionicons
                                            name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                                            size={20}
                                            color="#9ca3af"
                                        />
                                    </TouchableOpacity>
                                </View>
                            </View>

                            {/* Sign In Button */}
                            <TouchableOpacity
                                style={[styles.button, loading && styles.buttonDisabled]}
                                onPress={handleSignIn}
                                activeOpacity={0.8}
                                disabled={loading}
                            >
                                {loading ? (
                                    <ActivityIndicator color={isDark ? colors.background : colors.surface} />
                                ) : (
                                    <Text style={styles.buttonText}>Sign In</Text>
                                )}
                            </TouchableOpacity>

                            {/* Divider */}
                            <View style={styles.dividerContainer}>
                                <View style={styles.dividerLine} />
                                <Text style={styles.dividerText}>OR</Text>
                                <View style={styles.dividerLine} />
                            </View>

                            {/* Social Buttons */}
                            <TouchableOpacity
                                style={[styles.socialButton, socialLoading && styles.buttonDisabled]}
                                activeOpacity={0.7}
                                onPress={() => handleSocialLogin(OAuthProvider.Google)}
                                disabled={socialLoading}
                            >
                                {socialLoading ? (
                                    <ActivityIndicator color={colors.text} size="small" />
                                ) : (
                                    <Ionicons name="logo-google" size={22} color="#EA4335" />
                                )}
                                <Text style={styles.socialButtonText}>Continue with Google</Text>
                            </TouchableOpacity>
                        </View>

                        {/* Footer */}
                        <View style={styles.footer}>
                            <View style={styles.signupRow}>
                                <Text style={styles.signupText}>New to OllOyHi? </Text>
                                <TouchableOpacity onPress={() => router.push('/signup')} activeOpacity={0.6}>
                                    <Text style={styles.signupActionText}>Create Account</Text>
                                </TouchableOpacity>
                            </View>

                            <TouchableOpacity 
                                onPress={() => router.push('/privacy')} 
                                activeOpacity={0.6}
                            >
                                <Text style={styles.privacyText}>
                                    Review our <Text style={{ fontWeight: '700', textDecorationLine: 'underline' }}>Privacy Policy</Text>
                                </Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: { flexGrow: 1, paddingBottom: 40 },
    content: { flex: 1, paddingHorizontal: 30 },
    header: { paddingVertical: 20 },
    backButton: {
        width: 40, height: 40, borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center', justifyContent: 'center',
        borderWidth: 1, borderColor: colors.border,
    },
    textSection: { marginBottom: 30 },
    title: {
        fontSize: 34, fontWeight: '800', color: colors.text,
        letterSpacing: -1, marginBottom: 8,
    },
    subtitle: { fontSize: 16, color: colors.textMuted, lineHeight: 24 },
    formContainer: { flex: 1 },
    inputGroup: { marginBottom: 20 },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    inputLabel: {
        fontSize: 14, fontWeight: '600', color: colors.text,
        marginLeft: 4,
    },
    inputWrapper: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1, borderColor: colors.border,
        borderRadius: 16, paddingHorizontal: 16, height: 56,
    },
    inputIcon: { marginRight: 12 },
    input: { flex: 1, fontSize: 16, color: colors.text },
    forgotText: {
        color: colors.text,
        fontSize: 14,
        fontWeight: '600',
    },
    button: {
        backgroundColor: colors.text, width: '100%',
        paddingVertical: 18, borderRadius: 99,
        alignItems: 'center', marginTop: 10,
        shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.3 : 0.2, shadowRadius: 10, elevation: 8,
    },
    buttonDisabled: { backgroundColor: colors.textMuted },
    buttonText: {
        color: colors.background, fontSize: 18,
        fontWeight: '700', letterSpacing: 0.5,
    },
    dividerContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 24,
    },
    dividerLine: {
        flex: 1,
        height: 1,
        backgroundColor: colors.border,
    },
    dividerText: {
        marginHorizontal: 16,
        color: colors.textMuted,
        fontSize: 12,
        fontWeight: '600',
    },
    socialButton: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 16,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 99,
        backgroundColor: colors.surface,
    },
    socialButtonText: {
        marginLeft: 12,
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
    footer: {
        marginTop: 40,
        alignItems: 'center',
    },
    signupRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 16,
    },
    signupText: {
        color: colors.textMuted,
        fontSize: 15,
        fontWeight: '500',
    },
    signupActionText: {
        color: colors.text,
        fontSize: 15,
        fontWeight: '700',
    },
    privacyText: {
        color: colors.textMuted,
        fontSize: 13,
        fontWeight: '500',
    },
});
