import { Ionicons } from '@expo/vector-icons';
import { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import React, { useEffect, useState } from 'react';
import {
    Dimensions,
    Platform,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Query } from 'react-native-appwrite';
import Svg, { Path } from 'react-native-svg';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { databases } from '../lib/appwrite';

const DATABASE_ID = process.env.EXPO_PUBLIC_APPWRITE_DATABASE_ID || 'main';
const FRIENDSHIPS_COLLECTION_ID = 'friendships';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// Design constants
const TAB_BAR_WIDTH = SCREEN_WIDTH - 40; // Floating look
const TAB_BAR_HEIGHT = 65;

export const CustomTabBar = ({ state, descriptors, navigation }: BottomTabBarProps) => {
    const { colors, isDark } = useTheme();
    const { user, loading: authLoading } = useAuth();
    const [pendingCount, setPendingCount] = useState(0);

    const fetchPendingCount = async () => {
        if (!user?.$id) {
            setPendingCount(0);
            return;
        }
        try {
            const response = await databases.listDocuments(
                DATABASE_ID,
                FRIENDSHIPS_COLLECTION_ID,
                [
                    Query.equal('friend_id', user.$id),
                    Query.equal('status', 'pending'),
                    Query.limit(25)
                ]
            );

            // Use documents.length — not response.total — so both filters are respected
            setPendingCount(response.documents.length);
        } catch (err) {
            console.error('Error fetching pending count in Appwrite tab bar:', err);
            setPendingCount(0);
        }
    };

    useEffect(() => {
        // Don't fetch until auth has finished loading
        if (authLoading) return;

        fetchPendingCount();
        const interval = setInterval(fetchPendingCount, 10000);
        return () => clearInterval(interval);
    }, [user?.$id, authLoading]);

    const focusedOptions = descriptors[state.routes[state.index].key].options;

    const tabBarStyle = focusedOptions.tabBarStyle as any;
    if (tabBarStyle?.display === 'none') {
        return null;
    }

    // Generate a simple rounded rectangle path
    const path = `
    M 20 0 
    H ${TAB_BAR_WIDTH - 20} 
    Q ${TAB_BAR_WIDTH} 0 ${TAB_BAR_WIDTH} 20 
    V ${TAB_BAR_HEIGHT - 20} 
    Q ${TAB_BAR_WIDTH} ${TAB_BAR_HEIGHT} ${TAB_BAR_WIDTH - 20} ${TAB_BAR_HEIGHT} 
    H 20 
    Q 0 ${TAB_BAR_HEIGHT} 0 ${TAB_BAR_HEIGHT - 20} 
    V 20 
    Q 0 0 20 0 
    Z
  `;

    return (
        <View style={styles.container}>
            <View style={styles.svgContainer}>
                <Svg width={TAB_BAR_WIDTH} height={TAB_BAR_HEIGHT}>
                    <Path d={path} fill={isDark ? colors.surface : "#2D3321"} />
                </Svg>
            </View>

            <View style={styles.content}>
                {state.routes
                    .filter(route => ['index', 'notifications', 'leaderboard', 'profile'].includes(route.name))
                    .map((route) => {
                        const index = state.routes.indexOf(route);
                        const { options } = descriptors[route.key];
                        const isFocused = state.index === index;

                        const onPress = () => {
                            const event = navigation.emit({
                                type: 'tabPress',
                                target: route.key,
                                canPreventDefault: true,
                            });

                            if (!isFocused && !event.defaultPrevented) {
                                navigation.navigate(route.name);
                            }
                        };

                        // Render Normal Tabs
                        let iconName: any = 'home-outline';
                        let label = '';
                        let hasBadge = false;

                        switch (route.name) {
                            case 'index':
                                iconName = 'home-outline';
                                label = 'Home';
                                break;
                            case 'notifications':
                                iconName = 'notifications-outline';
                                label = 'Alerts';
                                hasBadge = pendingCount > 0;
                                break;
                            case 'leaderboard':
                                iconName = 'trophy-outline';
                                label = 'Ranks';
                                break;
                            case 'profile':
                                iconName = 'person-outline';
                                label = 'Profile';
                                break;
                        }

                        return (
                            <TouchableOpacity
                                key={route.key}
                                onPress={onPress}
                                style={styles.tabItem}
                                activeOpacity={0.6}
                            >
                                <Ionicons
                                    name={isFocused ? (iconName.replace('-outline', '')) : iconName}
                                    size={24}
                                    color={isFocused ? colors.primary : '#fff'}
                                />
                                {hasBadge && (
                                    <View style={styles.badge}>
                                        <Text style={styles.badgeText}>{pendingCount > 9 ? '9+' : pendingCount}</Text>
                                    </View>
                                )}
                                <Text style={[styles.tabLabel, { color: isFocused ? colors.primary : '#fff' }]}>
                                    {label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
            </View>
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        position: 'absolute',
        bottom: Platform.OS === 'ios' ? 34 : 20,
        alignSelf: 'center',
        width: TAB_BAR_WIDTH,
        height: TAB_BAR_HEIGHT,
    },
    svgContainer: {
        ...StyleSheet.absoluteFillObject,
        // Shadow for the entire bar
        shadowRadius: 15,
        elevation: 10,
    },
    content: {
        flexDirection: 'row',
        height: TAB_BAR_HEIGHT,
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 20,
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    tabLabel: {
        fontSize: 10,
        fontWeight: '700',
        marginTop: 4,
    },
    badge: {
        position: 'absolute',
        top: 10,
        right: '25%',
        backgroundColor: '#ef4444',
        minWidth: 16,
        height: 16,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 4,
        borderWidth: 1.5,
        borderColor: '#2D3321', // Match background fill color roughly
    },
    badgeText: {
        color: '#fff',
        fontSize: 9,
        fontWeight: '900',
    },
});
