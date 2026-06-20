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
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';

export default function ForgotPasswordScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const { sendPasswordResetOtp, verifyPasswordResetOtp } = useAuth();
    const { showToast } = useToast();
    
    // 'email' -> 'otp' -> 'new_password'
    const [step, setStep] = useState<'email' | 'otp' | 'new_password'>('email');
    
    const [email, setEmail] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [newPass, setNewPass] = useState('');
    const [userId, setUserId] = useState('');
    
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const handleSendOtp = async () => {
        if (!email.trim()) {
            showToast('Enter your email to reset! 📧', 'info');
            return;
        }
        setLoading(true);
        try {
            const id = await sendPasswordResetOtp(email.trim());
            setUserId(id);
            setStep('otp');
            showToast('Code sent! Check your inbox 📥', 'success');
        } catch (error: any) {
            showToast(error.message || 'Could not send code', 'error');
        } finally {
            setLoading(false);
        }
    };

    const handleVerifyOtp = () => {
        if (!otpCode || otpCode.length < 6) {
            showToast('Enter the full 6-digit code! 🔢', 'warning');
            return;
        }
        // Move to the next step to gather the user's new password
        setStep('new_password');
    };

    const handleResetPassword = async () => {
        if (!newPass || newPass.length < 8) {
            showToast('Password must be 8+ characters! 🔒', 'info');
            return;
        }
        setLoading(true);
        try {
            await verifyPasswordResetOtp(userId, otpCode, newPass);
            showToast('Password reset! Welcome back! 🎉', 'success');
            router.push('/(tabs)');
        } catch (error: any) {
            showToast(error.message || 'OTP expired', 'error');
            // Allow them to retry OTP
            setStep('otp');
        } finally {
            setLoading(false);
        }
    };

    const navigateBack = () => {
        if (step === 'new_password') setStep('otp');
        else if (step === 'otp') setStep('email');
        else if (router.canGoBack()) router.back();
        else router.replace('/signin');
    };

    const renderStepSpecificInput = () => {
        if (step === 'email') {
            return (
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
                            autoFocus
                        />
                    </View>
                </View>
            );
        }

        if (step === 'otp') {
            return (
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
            );
        }

        if (step === 'new_password') {
            return (
                <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>New Password</Text>
                    <View style={styles.inputWrapper}>
                        <Ionicons name="lock-closed-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                        <TextInput
                            style={styles.input}
                            placeholder="••••••••"
                            placeholderTextColor="#9ca3af"
                            secureTextEntry={!showPassword}
                            value={newPass}
                            onChangeText={setNewPass}
                            editable={!loading}
                            autoFocus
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
            );
        }
        return null;
    };

    const getPrimaryAction = () => {
        if (step === 'email') return handleSendOtp;
        if (step === 'otp') return handleVerifyOtp;
        return handleResetPassword;
    };

    const getPrimaryActionText = () => {
        if (step === 'email') return 'Send Recovery Code';
        if (step === 'otp') return 'Verify Code';
        return 'Reset Password';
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
                        {/* Header / Back Button */}
                <View style={styles.header}>
                    <TouchableOpacity onPress={navigateBack} style={styles.backButton}>
                        <Ionicons name="arrow-back" size={24} color={colors.text} />
                    </TouchableOpacity>
                </View>

                {/* Typography */}
                <View style={styles.textSection}>
                    <Text style={styles.title}>Reset Password</Text>
                    <Text style={styles.subtitle}>
                        {step === 'email' && 'Enter your email and we will send you a 6-digit OTP code to reset your password.'}
                        {step === 'otp' && `We sent a 6-digit code to ${email}.`}
                        {step === 'new_password' && 'Enter your new password below to regain access to your account.'}
                    </Text>
                </View>

                {/* Form */}
                <View style={styles.formContainer}>
                    {renderStepSpecificInput()}

                    {/* Primary Action Button */}
                    <TouchableOpacity
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={getPrimaryAction()}
                        activeOpacity={0.8}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color={isDark ? colors.background : colors.surface} />
                        ) : (
                            <Text style={styles.buttonText}>{getPrimaryActionText()}</Text>
                        )}
                    </TouchableOpacity>

                    <View style={styles.loginRow}>
                        <Text style={styles.loginText}>Remember your password? </Text>
                        <TouchableOpacity onPress={() => router.replace('/signin')} activeOpacity={0.6}>
                            <Text style={styles.loginActionText}>Login</Text>
                        </TouchableOpacity>
                        </View>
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
textSection: { marginBottom: 20 },
title: {
    fontSize: 34, fontWeight: '800', color: colors.text,
    letterSpacing: -1, marginBottom: 8,
},
subtitle: { fontSize: 16, color: colors.textMuted, lineHeight: 24 },
formContainer: { },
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
    loginRow: {
        flexDirection: 'row', alignItems: 'center',
        justifyContent: 'center', marginTop: 32, marginBottom: 20,
    },
    loginText: { color: colors.textMuted, fontSize: 15, fontWeight: '500' },
    loginActionText: { color: colors.text, fontSize: 15, fontWeight: '700' },
});
