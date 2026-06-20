import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { RankDetails, STAR_LABELS } from '../context/AuthContext';

export const RANK_DATA: Record<string, { name: string; description: string }> = {
    '☘️': {
        name: 'Novice',
        description: 'You are just starting your journey. Focus on learning the basics and posting your first achievements.',
    },
    '🧭': {
        name: 'Explorer',
        description: 'You are beginning to branch out. Keep exploring new content and engaging with the community!',
    },
    '✍️': {
        name: 'Contributor',
        description: 'Your voice matters! You are regularly contributing valuable posts and comments.',
    },
    '⚡': {
        name: 'Influencer',
        description: 'You have a growing following and your content consistently sparks engagement.',
    },
    '🛡️': {
        name: 'Elite',
        description: 'A distinguished member of the community. Your expertise and dedication are well-recognized.',
    },
    '☄️': {
        name: 'Legend',
        description: 'Your impact is undeniable. You have reached a level of fame that few ever achieve.',
    },
    '🔱': {
        name: 'Titan',
        description: 'The pinnacle of achievement. You are a true master of the platform.',
    },
};

const EMOJI_MAP: Record<string, string> = {
    'Novice': '☘️',
    'Explorer': '🧭',
    'Contributor': '✍️',
    'Influencer': '⚡',
    'Elite': '🛡️',
    'Legend': '☄️',
    'Titan': '🔱',
};

interface RankBadgeProps {
    rank: RankDetails | null;
    showName?: boolean;
}

export default function RankBadge({ rank }: RankBadgeProps) {
    const { colors, isDark } = useTheme();
    const [showInfo, setShowInfo] = useState(false);

    if (!rank) return null;

    const emoji = EMOJI_MAP[rank.name] || '☘️';
    const rankData = RANK_DATA[emoji];

    return (
        <View style={styles.container}>
            <View style={styles.badgeWrapper}>
                <Pressable 
                    onPress={() => setShowInfo(true)}
                    style={({ pressed }) => [
                        styles.emojiContainer,
                        { backgroundColor: rank.color + '22' },
                        pressed && styles.pressed
                    ]}
                >
                    <Text style={styles.emoji}>{emoji}</Text>
                </Pressable>
                
                <Text style={[styles.subRankText, { color: colors.text }]}>
                    {rank.starLabel}
                </Text>
            </View>

            <Modal
                visible={showInfo}
                transparent={true}
                animationType="fade"
                onRequestClose={() => setShowInfo(false)}
            >
                <Pressable 
                    style={styles.modalOverlay} 
                    onPress={() => setShowInfo(false)}
                >
                    <View 
                        style={[
                            styles.modalContent, 
                            { backgroundColor: colors.surface, borderLeftColor: rank.color }
                        ]}
                    >
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalEmoji}>{emoji}</Text>
                            <View>
                                <Text style={[styles.modalRankName, { color: colors.text }]}>
                                    Level {rank.starLabel}
                                </Text>
                                <Text style={[styles.modalRankTitle, { color: colors.textMuted }]}>
                                    {rank.name} Perk
                                </Text>
                            </View>
                        </View>
                        
                        <Text style={[styles.modalDescription, { color: colors.text }]}>
                            {rankData?.description}
                        </Text>

                        <TouchableOpacity 
                            style={[styles.closeBtn, { backgroundColor: colors.input }]}
                            onPress={() => setShowInfo(false)}
                        >
                            <Text style={[styles.closeBtnText, { color: colors.text }]}>Got it</Text>
                        </TouchableOpacity>
                    </View>
                </Pressable>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    badgeWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    emojiContainer: {
        width: 32,
        height: 32,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pressed: {
        opacity: 0.8,
        transform: [{ scale: 0.9 }],
    },
    emoji: {
        fontSize: 16,
    },
    subRankText: {
        fontSize: 16,
        fontWeight: '900',
        letterSpacing: 1,
    },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.6)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 30,
    },
    modalContent: {
        width: '100%',
        maxWidth: 320,
        borderRadius: 24,
        padding: 24,
        borderLeftWidth: 8,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.3,
        shadowRadius: 20,
        elevation: 10,
    },
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
        marginBottom: 16,
    },
    modalEmoji: {
        fontSize: 40,
    },
    modalRankName: {
        fontSize: 22,
        fontWeight: '900',
    },
    modalRankTitle: {
        fontSize: 12,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 1,
    },
    modalDescription: {
        fontSize: 15,
        lineHeight: 22,
        marginBottom: 24,
        opacity: 0.9,
    },
    closeBtn: {
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    closeBtnText: {
        fontSize: 15,
        fontWeight: '700',
    },
});
