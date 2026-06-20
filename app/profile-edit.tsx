import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Query } from 'react-native-appwrite';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { databases } from '../lib/appwrite';

import { APPWRITE_CONFIG } from '../constants/AppwriteConfig';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const {
    PROFILES: PROFILES_COLLECTION_ID
} = APPWRITE_CONFIG.COLLECTIONS;

export default function ProfileEditScreen() {
    const router = useRouter();
    const { colors, isDark } = useTheme();
    const { user, profile, refreshProfile, updateName } = useAuth();
    const { showToast } = useToast();

    const [fullName, setFullName] = useState(profile?.full_name || '');
    const [username, setUsername] = useState(profile?.username || '');
    const [bio, setBio] = useState(profile?.bio || '');
    const [phoneNumber, setPhoneNumber] = useState(profile?.phone_number || '');
    const [location, setLocation] = useState(profile?.location || '');
    const [gender, setGender] = useState(profile?.gender || '');
    const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || null);
    const [newImageUri, setNewImageUri] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [genderModalVisible, setGenderModalVisible] = useState(false);
    const { rank } = useAuth();

    const pickImage = async () => {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
            showToast('Permission needed for your cool avatar! 📸', 'warning');
            return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.8,
        });

        if (!result.canceled) {
            setNewImageUri(result.assets[0].uri);
        }
    };

    const uploadAvatar = async (uri: string) => {
        if (!user?.$id) return null;

        try {
            const cloudName = process.env.EXPO_PUBLIC_CLOUDINARY_CLOUD_NAME;
            const uploadPreset = process.env.EXPO_PUBLIC_CLOUDINARY_UPLOAD_PRESET;

            if (!cloudName || !uploadPreset) {
                throw new Error('Cloudinary configuration missing in .env');
            }

            const formData = new FormData();
            formData.append('file', {
                uri: uri,
                type: 'image/jpeg',
                name: 'avatar.jpg',
            } as any);
            formData.append('upload_preset', uploadPreset);

            const response = await fetch(
                `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
                {
                    method: 'POST',
                    body: formData,
                }
            );

            const data = await response.json();
            if (data.error) throw new Error(data.error.message);

            return data.secure_url;
        } catch (error) {
            console.error('Avatar upload error:', error);
            throw error;
        }
    };

    const styles = React.useMemo(() => getStyles(colors, isDark), [colors, isDark]);

    const handleSave = async () => {
        if (!user?.$id) return;
        if (!fullName.trim() || !username.trim()) {
            showToast('Wait! Name and Username are required ✍️', 'info');
            return;
        }

        setLoading(true);
        try {
            // Check if username is already taken by someone else
            if (username.toLowerCase() !== profile?.username?.toLowerCase()) {
                const response = await databases.listDocuments(
                    DATABASE_ID,
                    PROFILES_COLLECTION_ID,
                    [
                        Query.equal('username', username.toLowerCase()),
                        Query.notEqual('$id', user.$id)
                    ]
                );

                if (response.total > 0) {
                    showToast('That username is already taken! 👤', 'warning');
                    setLoading(false);
                    return;
                }
            }

            // The account update logic is now handled by the updateName helper from useAuth
            
            let currentAvatarUrl = avatarUrl;

            if (newImageUri) {
                const uploadedUrl = await uploadAvatar(newImageUri);
                if (uploadedUrl) {
                    currentAvatarUrl = uploadedUrl;
                }
            }

            // Update Account Name and Profile in sync
            await updateName(fullName);

            await databases.updateDocument(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                user.$id,
                {
                    username: username,
                    bio: bio,
                    phone_number: phoneNumber,
                    location: location,
                    gender: gender,
                    avatar_url: currentAvatarUrl,
                }
            );

            await refreshProfile();
            showToast('Profile updated! You look great ✨', 'success');
            router.back();
        } catch (error: any) {
            console.error('Error updating Appwrite profile:', error);
            showToast(error.message || 'Update failed', 'error');
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Edit Profile</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

                <View style={styles.formContainer}>
                    {/* Avatar Picker */}
                    <View style={styles.avatarPickerContainer}>
                        <TouchableOpacity onPress={pickImage} style={styles.avatarWrapper}>
                            <Image
                                source={{ uri: newImageUri || avatarUrl || 'https://i.pravatar.cc/150' }}
                                style={styles.avatar}
                            />
                            <View style={styles.editBadge}>
                                <Ionicons name="camera" size={16} color="#fff" />
                            </View>
                        </TouchableOpacity>
                        <Text style={styles.avatarLabel}>Change Profile Photo</Text>
                    </View>
                    {/* Full Name */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Full Name</Text>
                        <View style={styles.inputWrapper}>
                            <Ionicons name="person-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="Your full name"
                                placeholderTextColor="#9ca3af"
                                value={fullName}
                                onChangeText={setFullName}
                                editable={!loading}
                            />
                        </View>
                    </View>

                    {/* Username */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Username</Text>
                        <View style={styles.inputWrapper}>
                            <Ionicons name="at-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="username"
                                placeholderTextColor="#9ca3af"
                                autoCapitalize="none"
                                value={username}
                                onChangeText={setUsername}
                                editable={!loading}
                            />
                        </View>
                    </View>

                    {/* Bio */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Bio</Text>
                        <View style={[styles.inputWrapper, styles.bioWrapper]}>
                            <Ionicons name="information-circle-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                            <TextInput
                                style={[styles.input, styles.bioInput]}
                                placeholder="Describe yourself..."
                                placeholderTextColor="#9ca3af"
                                multiline
                                numberOfLines={4}
                                value={bio}
                                onChangeText={setBio}
                                editable={!loading}
                            />
                        </View>
                    </View>

                    {/* Phone Number */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Phone Number</Text>
                        <View style={styles.inputWrapper}>
                            <Ionicons name="call-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="+1 234 567 890"
                                placeholderTextColor="#9ca3af"
                                keyboardType="phone-pad"
                                value={phoneNumber}
                                onChangeText={setPhoneNumber}
                                editable={!loading}
                            />
                        </View>
                    </View>

                    {/* Location */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Location</Text>
                        <View style={styles.inputWrapper}>
                            <Ionicons name="location-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="City, Country"
                                placeholderTextColor="#9ca3af"
                                value={location}
                                onChangeText={setLocation}
                                editable={!loading}
                            />
                        </View>
                    </View>

                    {/* Gender */}
                    <View style={styles.inputGroup}>
                        <Text style={styles.inputLabel}>Gender</Text>
                        <TouchableOpacity
                            style={styles.inputWrapper}
                            onPress={() => !loading && setGenderModalVisible(true)}
                        >
                            <Ionicons name="person-outline" size={20} color="#9ca3af" style={styles.inputIcon} />
                            <Text style={[styles.input, !gender && { color: '#9ca3af' }, { paddingTop: 14 }]}>
                                {gender || 'Select Gender'}
                            </Text>
                            <Ionicons name="chevron-down" size={20} color="#9ca3af" />
                        </TouchableOpacity>
                    </View>

                    {/* Profile Rank (Read Only) */}
                    <View style={styles.inputGroup}>
                        <View style={styles.labelRow}>
                            <Text style={styles.inputLabel}>OllOyHi Rank</Text>
                            <View style={styles.readonlyBadge}>
                                <Ionicons name="lock-closed" size={10} color="#6b7280" />
                                <Text style={styles.readonlyText}>Automatic</Text>
                            </View>
                        </View>
                        <View style={[styles.inputWrapper, styles.readonlyWrapper]}>
                            <View style={[styles.rankBadgeStub, { backgroundColor: rank?.color || '#46A0E1' }]}>
                                <Ionicons name="trophy" size={12} color="#000" />
                                <Text style={styles.rankNameStub}>{rank?.name || 'Novice'}</Text>
                            </View>
                            <Text style={[styles.input, { color: '#6b7280' }]}>
                                {rank?.stars || 1} Star {rank?.name || 'Novice'}
                            </Text>
                        </View>
                        <Text style={styles.rankHint}>Earn points by posting and interacting to level up!</Text>
                    </View>

                    {/* Save Button */}
                    <TouchableOpacity
                        style={[styles.button, loading && styles.buttonDisabled]}
                        onPress={handleSave}
                        activeOpacity={0.8}
                        disabled={loading}
                    >
                        {loading ? (
                            <ActivityIndicator color={isDark ? colors.background : colors.surface} />
                        ) : (
                            <Text style={styles.buttonText}>Save Changes</Text>
                        )}
                    </TouchableOpacity>
                </View>

            </ScrollView>

            {/* Gender Selection Modal */}
            <Modal visible={genderModalVisible} transparent animationType="fade">
                <TouchableOpacity
                    style={styles.modalOverlay}
                    activeOpacity={1}
                    onPress={() => setGenderModalVisible(false)}
                >
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Select Gender</Text>
                            <TouchableOpacity onPress={() => setGenderModalVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        {['Male', 'Female', 'Non-Binary', 'Prefer not to say'].map((option) => (
                            <TouchableOpacity
                                key={option}
                                style={[
                                    styles.genderOption,
                                    gender === option && styles.genderOptionSelected
                                ]}
                                onPress={() => {
                                    setGender(option);
                                    setGenderModalVisible(false);
                                }}
                            >
                                <Text style={[
                                    styles.genderOptionText,
                                    gender === option && styles.genderOptionTextSelected
                                ]}>
                                    {option}
                                </Text>
                                {gender === option && (
                                    <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
                                )}
                            </TouchableOpacity>
                        ))}
                    </View>
                </TouchableOpacity>
            </Modal>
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
        paddingHorizontal: 20,
        paddingTop: 10,
        paddingBottom: 20,
    },
    backButton: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: colors.border,
    },
    headerTitle: {
        fontSize: 20,
        fontWeight: '800',
        color: colors.text,
        letterSpacing: -0.5,
    },
    scroll: {
        paddingTop: 10,
        paddingBottom: 40,
    },
    formContainer: {
        paddingHorizontal: 30,
    },
    avatarPickerContainer: {
        alignItems: 'center',
        marginBottom: 30,
    },
    avatarWrapper: {
        position: 'relative',
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
        borderWidth: 3,
        borderColor: colors.surface,
    },
    editBadge: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        backgroundColor: colors.text,
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.background,
    },
    avatarLabel: {
        marginTop: 12,
        fontSize: 14,
        fontWeight: '700',
        color: colors.text,
    },
    inputGroup: {
        marginBottom: 24,
    },
    inputLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 8,
        marginLeft: 4,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    readonlyBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.input,
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 6,
        gap: 4,
    },
    readonlyText: {
        fontSize: 10,
        fontWeight: '600',
        color: colors.textMuted,
        textTransform: 'uppercase',
    },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 16,
        paddingHorizontal: 16,
        height: 56,
    },
    bioWrapper: {
        height: 100,
        alignItems: 'flex-start',
        paddingVertical: 12,
    },
    inputIcon: {
        marginRight: 12,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: colors.text,
    },
    readonlyWrapper: {
        backgroundColor: colors.input,
        borderColor: colors.border,
    },
    bioInput: {
        height: '100%',
        textAlignVertical: 'top',
    },
    rankBadgeStub: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 8,
        marginRight: 10,
        gap: 4,
    },
    rankNameStub: {
        fontSize: 12,
        fontWeight: '800',
        color: '#000',
    },
    rankHint: {
        fontSize: 12,
        color: colors.textMuted,
        marginTop: 8,
        fontStyle: 'italic',
    },
    button: {
        backgroundColor: colors.text,
        width: '100%',
        paddingVertical: 18,
        borderRadius: 99,
        alignItems: 'center',
        marginTop: 12,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: isDark ? 0.3 : 0.2,
        shadowRadius: 10,
        elevation: 8,
    },
    buttonDisabled: {
        backgroundColor: colors.textMuted,
    },
    buttonText: {
        color: colors.background,
        fontSize: 18,
        fontWeight: '700',
        letterSpacing: 0.5,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'flex-end',
    },
    modalContent: {
        backgroundColor: colors.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 24,
        paddingBottom: 40,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 20,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    genderOption: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 16,
        paddingHorizontal: 16,
        borderRadius: 12,
        marginBottom: 8,
        backgroundColor: isDark ? '#1f2937' : '#f9fafb',
    },
    genderOptionSelected: {
        backgroundColor: isDark ? `${colors.primary}15` : `${colors.primary}10`,
        borderWidth: 1,
        borderColor: colors.primary,
    },
    genderOptionText: {
        fontSize: 16,
        color: colors.text,
        fontWeight: '500',
    },
    genderOptionTextSelected: {
        color: colors.primary,
        fontWeight: '700',
    },
});
