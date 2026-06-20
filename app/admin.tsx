import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RANKS, STAR_LABELS, useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { databases } from '../lib/appwrite';

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const XP_CONFIG_COLLECTION_ID = 'xp_config';

export default function AdminScreen() {
    const { colors, isDark } = useTheme();
    const { profile, xpConfig } = useAuth();
    const { showToast } = useToast();
    const router = useRouter();

    const [config, setConfig] = useState<{ $id?: string, rank_index: number; star_level: number; xp_required: number }[]>([]);
    const [saving, setSaving] = useState(false);
    const styles = getStyles(colors, isDark);

    useEffect(() => {
        // Load editable copy from context
        setConfig([...xpConfig].sort((a, b) => a.rank_index - b.rank_index || a.star_level - b.star_level));
    }, [xpConfig]);

    // Gate: only admins can view this screen (moved AFTER all hooks)
    if (!profile || profile.role !== 'admin') {
        return (
            <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
                <View style={styles.gateWrap}>
                    <Ionicons name="lock-closed" size={64} color={colors.textMuted} />
                    <Text style={[styles.gateText, { color: colors.text }]}>Admin Access Only</Text>
                    <TouchableOpacity onPress={() => router.back()} style={[styles.backBtn, { backgroundColor: colors.primary }]}>
                        <Text style={styles.backBtnText}>Go Back</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    const updateCell = (rankIndex: number, starLevel: number, value: string) => {
        const num = parseInt(value) || 0;
        setConfig(prev =>
            prev.map(row =>
                row.rank_index === rankIndex && row.star_level === starLevel
                    ? { ...row, xp_required: Math.max(0, num) }
                    : row
            )
        );
    };

    const saveChanges = async () => {
        setSaving(true);
        try {
            // Updated to update individual docs in Appwrite
            for (const item of config) {
                if (item.$id) {
                    await databases.updateDocument(
                        DATABASE_ID,
                        XP_CONFIG_COLLECTION_ID,
                        item.$id,
                        { xp_required: item.xp_required }
                    );
                }
            }
            showToast('XP thresholds updated! 🛡️✨', 'success');
        } catch (e: any) {
            console.error('Error saving XP config in Appwrite:', e);
            showToast(e.message || 'Failed to save changes 🔧', 'error');
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.headerBack}>
                    <Ionicons name="arrow-back" size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>XP Admin Panel</Text>
                <TouchableOpacity
                    onPress={saveChanges}
                    style={[styles.saveBtn, { backgroundColor: colors.primary }]}
                    disabled={saving}
                >
                    {saving
                        ? <ActivityIndicator size="small" color="#fff" />
                        : <Text style={styles.saveBtnText}>Save</Text>
                    }
                </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
                <Text style={[styles.hint, { color: colors.textMuted }]}>
                    Adjust the XP required for each rank tier. Changes take effect immediately.
                </Text>

                {/* Column headers */}
                <View style={styles.tableHeader}>
                    <Text style={[styles.colRank, { color: colors.textMuted }]}>Rank</Text>
                    {STAR_LABELS.map(label => (
                        <Text key={label} style={[styles.colStar, { color: colors.textMuted }]}>{label}</Text>
                    ))}
                </View>

                {RANKS.map((rankName, rankIndex) => (
                    <View key={rankName} style={[styles.tableRow, { borderBottomColor: colors.border }]}>
                        <View style={styles.rankLabelWrap}>
                            <Text style={[styles.rankLabel, { color: colors.text }]}>{rankName}</Text>
                        </View>
                        {[1, 2, 3, 4, 5].map(star => {
                            const cell = config.find(r => r.rank_index === rankIndex && r.star_level === star);
                            return (
                                <TextInput
                                    key={star}
                                    style={[styles.xpInput, { color: colors.text, backgroundColor: colors.surface, borderColor: colors.border }]}
                                    value={cell ? String(cell.xp_required) : ''}
                                    onChangeText={v => updateCell(rankIndex, star, v)}
                                    keyboardType="number-pad"
                                    selectTextOnFocus
                                />
                            );
                        })}
                    </View>
                ))}

                <View style={styles.noteCard}>
                    <Ionicons name="information-circle" size={16} color={colors.textMuted} />
                    <Text style={[styles.noteText, { color: colors.textMuted }]}>
                        XP thresholds should be ascending. Lower tiers must have lower XP than higher tiers.
                    </Text>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: { flex: 1 },
    gateWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, padding: 40 },
    gateText: { fontSize: 20, fontWeight: '700' },
    backBtn: { paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24 },
    backBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    headerBack: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
    headerTitle: { fontSize: 17, fontWeight: '800' },
    saveBtn: {
        paddingHorizontal: 18,
        paddingVertical: 8,
        borderRadius: 20,
        minWidth: 60,
        alignItems: 'center',
    },
    saveBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
    hint: { fontSize: 13, paddingHorizontal: 16, paddingVertical: 12, lineHeight: 18 },
    // Table
    tableHeader: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingBottom: 8,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    colRank: { flex: 2, fontSize: 11, fontWeight: '600', textTransform: 'uppercase' },
    colStar: { flex: 1, fontSize: 11, fontWeight: '600', textAlign: 'center', textTransform: 'uppercase' },
    tableRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderBottomWidth: StyleSheet.hairlineWidth,
        gap: 4,
    },
    rankLabelWrap: { flex: 2 },
    rankLabel: { fontSize: 13, fontWeight: '700' },
    xpInput: {
        flex: 1,
        height: 38,
        borderRadius: 8,
        borderWidth: 1,
        textAlign: 'center',
        fontSize: 12,
        fontWeight: '600',
        paddingHorizontal: 2,
    },
    noteCard: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 8,
        marginHorizontal: 16,
        marginTop: 20,
        padding: 12,
        backgroundColor: isDark ? '#1e293b' : '#f8fafc',
        borderRadius: 12,
    },
    noteText: { flex: 1, fontSize: 12, lineHeight: 18 },
});
