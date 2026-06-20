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
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { databases } from '../lib/appwrite';

export default function SignUpScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [fullName, setFullName] = useState('');
    const [username, setUsername] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [referralCode, setReferralCode] = useState('');

    const [otpSent, setOtpSent] = useState(false);
    const [otpCode, setOtpCode] = useState('');
    const [userId, setUserId] = useState('');
    const [resending, setResending] = useState(false);

    const { signUp, verifySignUpOtp, signInWithOAuth, resendSignUpOtp } = useAuth();
    const { showToast } = useToast();
    const [socialLoading, setSocialLoading] = useState(false);

    const handleSocialLogin = async (provider: OAuthProvider) => {
        try {
            setSocialLoading(true);
            await signInWithOAuth(provider);
            showToast('Welcome to the climb! 🧗', 'success');
        } catch (error: any) {
            showToast(error.message || 'Login failed', 'error');
        } finally {
            setSocialLoading(false);
        }
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const handleSignUp = async () => {
        if (!email || !password || !fullName || !username) {
            showToast('Wait! We need all your info first ✍️', 'info');
            return;
        }

        setLoading(true);

        try {
            const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
            const COLLECTION_ID = process.env.EXPO_PUBLIC_APPWRITE_PROFILES_COLLECTION_ID || 'profiles';

            // Check if username is already taken in Appwrite
            const userResponse = await databases.listDocuments(
                DATABASE_ID,
                COLLECTION_ID,
                [Query.equal('username', username.toLowerCase())]
            );

            if (userResponse.documents.length > 0) {
                showToast('That username is already taken! 👤', 'warning');
                setLoading(false);
                return;
            }

            // Appwrite doesn't allow querying by email across accounts easily without service key,
            // but our signUp will fail if email is taken.

            const id = await signUp(email.toLowerCase(), password, username.toLowerCase(), fullName);
            setUserId(id);
            setOtpSent(true);
            showToast('Success! Check your email for the code 📧', 'success');
        } catch (error: any) {
            showToast(error.message || 'Sign up failed', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = async () => {
        const trimmedOtp = otpCode.trim();
        if (!trimmedOtp || trimmedOtp.length < 6) {
            showToast('Enter the full 6-digit code! 🔢', 'warning');
            return;
        }
        setLoading(true);
        try {
            await verifySignUpOtp(userId, trimmedOtp, username.toLowerCase(), fullName, email.toLowerCase(), referralCode.trim() || undefined);
            showToast('Account verified! Let\'s go! 🎉', 'success');
            router.push('/(tabs)');
        } catch (error: any) {
            const msg = error?.message || 'Invalid or expired OTP code.';
            showToast(msg, 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        setResending(true);
        try {
            await resendSignUpOtp(userId, email.toLowerCase());
            setOtpCode('');
            showToast('New code sent! Check your inbox 📥', 'info');
        } catch (error: any) {
            showToast(error?.message || 'Could not resend code', 'error');
        } finally {
            setResending(false);
        }
    };

    const navigateBack = () => {
        if (router.canGoBack()) {
            router.back();
        } else {
            router.replace('/');
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView 
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={{ flex: 1 }}
            >
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.content}>
                        {/* Header */}
                        <View style={styles.header}>
                            <TouchableOpacity onPress={navigateBack} style={styles.backButton}>
                                <Ionicons name="arrow-back" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        {/* Typography */}
                        <View style={styles.textSection}>
                            <Text style={styles.title}>{otpSent ? 'Verify Email' : 'Join OllOyHi'}</Text>
                            <Text style={styles.subtitle}>
                                {otpSent 
                                    ? `We've sent a 6-digit verification code to ${email}.` 
                                    : 'Create an account to start your journey and connect with others.'}
                            </Text>
                        </View>

                    {/* Form */}
                    <View style={styles.formContainer}>
                        {otpSent ? (
                            <>
                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Verification Code</Text>
                                    <View style={styles.inputWrapper}>
                                        <Ionicons name="keypad-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="123456"
                                            placeholderTextColor="#9ca3af"
                                            keyboardType="number-pad"
                                            maxLength={6}
                                            value={otpCode}
                                            onChangeText={setOtpCode}
                                            editable={!loading}
                                            autoFocus
                                        />
                                    </View>
                                </View>

                                <TouchableOpacity
                                    style={[styles.button, loading && styles.buttonDisabled]}
                                    onPress={handleVerifyOtp}
                                    activeOpacity={0.8}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color={isDark ? colors.background : colors.surface} />
                                    ) : (
                                        <Text style={styles.buttonText}>Verify & Continue</Text>
                                    )}
                                </TouchableOpacity>

                                <TouchableOpacity 
                                    style={[styles.resendButton, resending && { opacity: 0.5 }]}
                                    onPress={handleResendOtp}
                                    disabled={resending || loading}
                                >
                                    {resending ? (
                                        <ActivityIndicator color={colors.text} size="small" />
                                    ) : (
                                        <Text style={styles.resendText}>Didn't get a code? <Text style={{ fontWeight: '700', color: colors.text }}>Resend Code</Text></Text>
                                    )}
                                </TouchableOpacity>

                                <TouchableOpacity 
                                    style={{ marginTop: 12, alignItems: 'center' }}
                                    onPress={() => setOtpSent(false)}
                                >
                                    <Text style={styles.resendText}>Entered wrong email? <Text style={{ fontWeight: '700', color: colors.text }}>Go Back</Text></Text>
                                </TouchableOpacity>
                            </>
                        ) : (
                            <>
                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Full Name</Text>
                                    <View style={styles.inputWrapper}>
                                        <Ionicons name="person-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Enter your full name"
                                            placeholderTextColor="#9ca3af"
                                            value={fullName}
                                            onChangeText={setFullName}
                                            editable={!loading}
                                        />
                                    </View>
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Username</Text>
                                    <View style={styles.inputWrapper}>
                                        <Ionicons name="at-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="Select a username"
                                            placeholderTextColor="#9ca3af"
                                            autoCapitalize="none"
                                            value={username}
                                            onChangeText={setUsername}
                                            editable={!loading}
                                        />
                                    </View>
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Email Address</Text>
                                    <View style={styles.inputWrapper}>
                                        <Ionicons name="mail-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="you@example.com"
                                            placeholderTextColor="#9ca3af"
                                            keyboardType="email-address"
                                            autoCapitalize="none"
                                            value={email}
                                            onChangeText={setEmail}
                                            editable={!loading}
                                        />
                                    </View>
                                </View>

                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>Secure Password</Text>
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

                                {/* Referral Code (optional) */}
                                <View style={styles.inputGroup}>
                                    <Text style={styles.inputLabel}>
                                        Referral Code{' '}
                                        <Text style={{ color: '#9ca3af', fontWeight: '400' }}>(optional)</Text>
                                    </Text>
                                    <View style={styles.inputWrapper}>
                                        <Ionicons name="gift-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                                        <TextInput
                                            style={styles.input}
                                            placeholder="e.g. ASKS11"
                                            placeholderTextColor="#9ca3af"
                                            autoCapitalize="characters"
                                            maxLength={8}
                                            value={referralCode}
                                            onChangeText={t => setReferralCode(t.toUpperCase())}
                                            editable={!loading}
                                        />
                                    </View>
                                </View>

                                {/* Primary Action Button */}
                                <TouchableOpacity
                                    style={[styles.button, loading && styles.buttonDisabled]}
                                    onPress={handleSignUp}
                                    activeOpacity={0.8}
                                    disabled={loading}
                                >
                                    {loading ? (
                                        <ActivityIndicator color={isDark ? colors.background : colors.surface} />
                                    ) : (
                                        <Text style={styles.buttonText}>Create Account</Text>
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
                                    <Text style={styles.socialButtonText}>Sign up with Google</Text>
                                </TouchableOpacity>

                                {/* Footer Links */}
                                <View style={styles.loginRow}>
                                    <Text style={styles.loginText}>Already a member? </Text>
                                    <TouchableOpacity onPress={() => router.replace('/signin')} activeOpacity={0.6}>
                                        <Text style={styles.loginActionText}>Log In</Text>
                                    </TouchableOpacity>
                                </View>

                                <View style={styles.privacyContainer}>
                                    <Text style={styles.privacyText}>
                                        By signing up, you agree to our{' '}
                                        <Text style={styles.privacyLink}>Terms of Service</Text> and{' '}
                                        <Text style={styles.privacyLink}>Privacy Policy</Text>
                                    </Text>
                                </View>
                            </>
                        )}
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
    inputLabel: {
        fontSize: 14, fontWeight: '600', color: colors.text,
        marginBottom: 8, marginLeft: 4,
    },
    inputWrapper: {
        flexDirection: 'row', alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1, borderColor: colors.border,
        borderRadius: 16, paddingHorizontal: 16, height: 56,
    },
    inputIcon: { marginRight: 12 },
    input: { flex: 1, fontSize: 16, color: colors.text },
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
    resendButton: {
        marginTop: 24,
        alignItems: 'center',
        paddingVertical: 8,
    },
    resendText: {
        fontSize: 15,
        color: colors.textMuted,
        fontWeight: '500',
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
    loginRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 32,
        marginBottom: 20,
    },
    loginText: { color: colors.textMuted, fontSize: 15, fontWeight: '500' },
    loginActionText: { color: colors.text, fontSize: 15, fontWeight: '700' },
    privacyContainer: {
        alignItems: 'center',
        marginTop: 10,
        paddingHorizontal: 20,
    },
    privacyText: {
        color: colors.textMuted,
        fontSize: 13,
        textAlign: 'center',
        lineHeight: 18,
    },
    privacyLink: {
        fontWeight: '700',
        textDecorationLine: 'underline',
    },
});
