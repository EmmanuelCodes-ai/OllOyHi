import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { getRankDetails, useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { client, databases, Query } from '../../lib/appwrite';

import { APPWRITE_CONFIG } from '../../constants/AppwriteConfig';
import RankBadge from '../../components/RankBadge';

const DATABASE_ID = APPWRITE_CONFIG.DATABASE_ID;
const PROFILES_COLLECTION_ID = APPWRITE_CONFIG.COLLECTIONS.PROFILES;

interface LeaderboardUser {
    id: string;
    username: string | null;
    full_name: string | null;
    avatar_url: string | null;
    xp: number;
}

const PODIUM_COLORS = ['#C0C0C0', '#FFD700', '#CD7F32']; // silver, gold, bronze

function XPProgressBar({ xp, color, config }: { xp: number; color: string; config: any[] }) {
    const { isDark } = useTheme();
    const rankDetails = getRankDetails(xp, config);
    const { minPoints, nextPoints } = rankDetails;
    const progress = nextPoints && nextPoints > minPoints
        ? Math.max(0, Math.min(1, (xp - minPoints) / (nextPoints - minPoints)))
        : (xp >= minPoints ? 1 : 0);

    return (
        <View style={{
            flex: 1,
            height: 4,
            flexDirection: 'row',
            backgroundColor: isDark ? '#334155' : '#e5e7eb',
            borderRadius: 2,
            overflow: 'hidden',
        }}>
            <View style={{
                flex: progress,
                height: 4,
                borderRadius: 2,
                backgroundColor: color,
            }} />
        </View>
    );
}

export default function LeaderboardScreen() {
    const { colors, isDark } = useTheme();
    const { user, profile: myProfile, xpConfig } = useAuth();
    const router = useRouter();

    const [leaderboard, setLeaderboard] = useState<LeaderboardUser[]>([]);
    const [loading, setLoading] = useState(true);
    const [myRank, setMyRank] = useState<number | null>(null);

    const fetchLeaderboard = async () => {
        try {
            setLoading(true);
            // 1. Fetch top 100 from Appwrite
            const response = await databases.listDocuments(
                DATABASE_ID,
                PROFILES_COLLECTION_ID,
                [
                    Query.orderDesc('xp'),
                    Query.limit(100)
                ]
            );

            const data = response.documents.map(doc => ({
                ...doc,
                id: doc.$id
            })) as unknown as LeaderboardUser[];

            setLeaderboard(data);
            
            // 2. Calculate user's exact rank
            if (user?.$id && myProfile) {
                try {
                    // Count users strictly with strictly more XP
                    const higherXpCount = await databases.listDocuments(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        [
                            Query.greaterThan('xp', myProfile.xp ?? 0),
                            Query.limit(1)
                        ]
                    );
                    
                    // Count users with same XP who registered earlier (to tie-break consistently)
                    const sameXpEarlierCount = await databases.listDocuments(
                        DATABASE_ID,
                        PROFILES_COLLECTION_ID,
                        [
                            Query.equal('xp', myProfile.xp ?? 0),
                            Query.lessThan('$createdAt', myProfile.$createdAt || ''),
                            Query.limit(1)
                        ]
                    );

                    setMyRank(higherXpCount.total + sameXpEarlierCount.total + 1);
                } catch (e) {
                    const idx = data.findIndex(u => u.id === user.$id);
                    setMyRank(idx >= 0 ? idx + 1 : null);
                }
            }
        } catch (error: any) {
            console.error('Error fetching leaderboard from Appwrite:', error.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLeaderboard();

        const unsubscribe = client.subscribe(
            `databases.${DATABASE_ID}.collections.${PROFILES_COLLECTION_ID}.documents`,
            () => {
                fetchLeaderboard();
            }
        );

        return () => { unsubscribe(); };
    }, []);

    // Refresh rank every time the screen comes into focus
    useFocusEffect(
        useCallback(() => {
            fetchLeaderboard();
        }, [])
    );

    const top3 = leaderboard.slice(0, 3);
    const rest = leaderboard.slice(3);
    const myRankDetails = myProfile ? getRankDetails(myProfile.xp ?? 0, xpConfig) : null;

    // Calculate dynamic podium heights based on XP ratio
    const getPodiumHeight = (pos: number) => {
        if (top3.length === 0) return 100;
        
        const maxXP = top3[0]?.xp || 1;
        const baseHeight = 180; // Height for #1
        const minHeight = 80;

        if (pos === 1) return baseHeight;
        
        const userXP = top3[pos - 1]?.xp || 0;
        const calculated = (userXP / maxXP) * baseHeight;
        return Math.max(minHeight, calculated);
    };

    const podiumHeights = [getPodiumHeight(1), getPodiumHeight(2), getPodiumHeight(3)];
    const styles = getStyles(colors, isDark);

    const renderRow = ({ item, index }: { item: LeaderboardUser; index: number }) => {
        const rankNum = index + 4; // rows start at #4
        const rankDetails = getRankDetails(item.xp ?? 0, xpConfig);
        const isMe = item.id === user?.$id;

        return (
            <TouchableOpacity
                style={[styles.listRow, isMe && styles.listRowMe]}
                onPress={() => router.push(`/user/${item.id}`)}
                activeOpacity={0.75}
            >
                <Text style={[styles.listRank, { color: colors.textMuted }]}>#{rankNum}</Text>
                <Image
                    source={{ uri: item.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(item.full_name || item.username || '?')}&background=46A0E1&color=fff` }}
                    style={styles.listAvatar}
                    contentFit="cover"
                />
                <View style={styles.listInfo}>
                    <Text style={[styles.listName, { color: colors.text }]} numberOfLines={1}>
                        {item.full_name || item.username || 'User'}
                        {isMe ? ' (You)' : ''}
                    </Text>
                    <View style={styles.listMeta}>
                        <RankBadge rank={rankDetails} />
                        <XPProgressBar xp={item.xp ?? 0} color={rankDetails.color} config={xpConfig} />
                    </View>
                </View>
                <Text style={[styles.listXp, { color: rankDetails.color }]}>{(item.xp ?? 0).toLocaleString()}</Text>
            </TouchableOpacity>
        );
    };

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
                    <Text style={[styles.backArrow, { color: colors.text }]}>‹</Text>
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: colors.text }]}>Leaderboard</Text>
                <View style={{ width: 40 }} />
            </View>

            {myProfile && myRankDetails && (
                <View style={[styles.myRankBanner, { backgroundColor: myRankDetails.color + '22', borderColor: myRankDetails.color + '55' }]}>
                    <RankBadge rank={myRankDetails} />
                    <View style={styles.myRankInfo}>
                        <Text style={[styles.myRankLabel, { color: colors.textMuted }]}>Your Rank</Text>
                        <Text style={[styles.myRankPosition, { color: colors.text }]}>
                            {myRank ? `#${myRank}` : 'Not ranked yet'}
                        </Text>
                    </View>
                    <View style={styles.myRankXpWrap}>
                        <Text style={[styles.myRankXp, { color: myRankDetails.color }]}>{(myProfile.xp ?? 0).toLocaleString()} XP</Text>
                        {myRankDetails.nextPoints && (
                            <Text style={[styles.myRankNext, { color: colors.textMuted }]}>
                                {(myRankDetails.nextPoints - (myProfile.xp ?? 0)).toLocaleString()} to next star
                            </Text>
                        )}
                    </View>
                </View>
            )}

            {loading ? (
                <ActivityIndicator style={{ marginTop: 60 }} color={colors.primary} size="large" />
            ) : (
                <FlatList
                    data={rest}
                    keyExtractor={item => item.id}
                    renderItem={renderRow}
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={{ paddingBottom: 40 }}
                    ListHeaderComponent={
                        top3.length > 0 ? (
                            <View style={styles.podiumContainer}>
                                {/* Arrange: 2nd | 1st | 3rd */}
                                {top3[1] && <PodiumBlock user={top3[1]} position={2} xpConfig={xpConfig} styles={styles} customHeight={podiumHeights[1]} />}
                                {top3[0] && <PodiumBlock user={top3[0]} position={1} xpConfig={xpConfig} styles={styles} customHeight={podiumHeights[0]} />}
                                {top3[2] && <PodiumBlock user={top3[2]} position={3} xpConfig={xpConfig} styles={styles} customHeight={podiumHeights[2]} />}
                            </View>
                        ) : null
                    }
                />
            )}
        </SafeAreaView>
    );
}

function PodiumBlock({ user, position, xpConfig, styles, customHeight }: { user: LeaderboardUser; position: number; xpConfig: any[]; styles: any; customHeight: number }) {
    const { colors } = useTheme();
    const router = useRouter();
    if (!user) return <View style={styles.podiumUser} />;
    
    const rankDetails = getRankDetails(user.xp ?? 0, xpConfig);
    const podiumColor = PODIUM_COLORS[position - 1] ?? colors.primary;
    const podiumHeight = customHeight || (position === 1 ? 170 : position === 2 ? 130 : 110);
    const medals = ['🥇', '🥈', '🥉'];

    return (
        <TouchableOpacity
            style={styles.podiumUser}
            onPress={() => router.push(`/user/${user.id}`)}
            activeOpacity={0.8}
        >
            <View style={[styles.podiumAvatarWrap, { borderColor: podiumColor }]}>
                <Image
                    source={{ uri: user.avatar_url || `https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name || user.username || '?')}&background=46A0E1&color=fff` }}
                    style={styles.podiumAvatar}
                    contentFit="cover"
                />
                <Text style={styles.podiumMedal}>{medals[position - 1]}</Text>
            </View>

            <Text style={[styles.podiumName, { color: colors.text }]} numberOfLines={1}>
                {user.full_name || user.username || 'User'}
            </Text>
            <RankBadge rank={rankDetails} />
            <Text style={[styles.podiumXp, { color: podiumColor }]}>{user.xp.toLocaleString()} XP</Text>

            <View style={[styles.podiumBlock, { height: podiumHeight, backgroundColor: podiumColor + '33', borderTopColor: podiumColor }]}>
                <Text style={[styles.podiumRank, { color: podiumColor }]}>#{position}</Text>
            </View>
        </TouchableOpacity>
    );
}

const getStyles = (colors: any, isDark: boolean) => StyleSheet.create({
    container: { flex: 1 },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    backBtn: {
        width: 40,
        height: 40,
        alignItems: 'center',
        justifyContent: 'center',
    },
    backArrow: { fontSize: 32, fontWeight: '300', lineHeight: 40 },
    headerTitle: { fontSize: 18, fontWeight: '800' },
    myRankBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        marginHorizontal: 16,
        marginVertical: 12,
        padding: 12,
        borderRadius: 16,
        borderWidth: 1,
        gap: 12,
    },
    myRankInfo: { flex: 1 },
    myRankLabel: { fontSize: 11, fontWeight: '500' },
    myRankPosition: { fontSize: 20, fontWeight: '900' },
    myRankXpWrap: { alignItems: 'flex-end' },
    myRankXp: { fontSize: 16, fontWeight: '800' },
    myRankNext: { fontSize: 10, fontWeight: '500', marginTop: 2 },
    podiumContainer: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'center',
        paddingHorizontal: 16,
        paddingTop: 20,
        paddingBottom: 8,
    },
    podiumUser: {
        flex: 1,
        alignItems: 'center',
        gap: 4,
    },
    podiumAvatarWrap: {
        borderWidth: 3,
        borderRadius: 40,
        position: 'relative',
    },
    podiumAvatar: {
        width: 64,
        height: 64,
        borderRadius: 32,
    },
    podiumMedal: {
        position: 'absolute',
        bottom: -8,
        right: -8,
        fontSize: 20,
    },
    podiumName: {
        fontSize: 12,
        fontWeight: '700',
        marginTop: 10,
        maxWidth: 90,
        textAlign: 'center',
    },
    podiumXp: { fontSize: 12, fontWeight: '800' },
    podiumBlock: {
        width: '100%',
        marginTop: 8,
        borderTopWidth: 3,
        alignItems: 'center',
        justifyContent: 'center',
    },
    podiumRank: { fontSize: 22, fontWeight: '900' },
    listRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 12,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
    },
    listRowMe: {
        backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.03)',
    },
    listRank: { width: 28, fontSize: 13, fontWeight: '700', textAlign: 'center' },
    listAvatar: {
        width: 46,
        height: 46,
        borderRadius: 23,
        backgroundColor: colors.surface,
    },
    listInfo: { flex: 1, gap: 4 },
    listName: { fontSize: 14, fontWeight: '700' },
    listMeta: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    listXp: { fontSize: 13, fontWeight: '800' },
});
