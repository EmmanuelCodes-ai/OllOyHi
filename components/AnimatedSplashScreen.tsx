import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
    useAnimatedProps,
    useSharedValue,
    withDelay,
    withRepeat,
    withSequence,
    withTiming
} from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

const AnimatedG = Animated.createAnimatedComponent(G);

interface AnimatedSplashScreenProps {
    onAnimationComplete?: () => void;
}

const PRIMARY_BLUE = '#46A0E1';
const WHITE = '#FFFFFF';

export default function AnimatedSplashScreen({ onAnimationComplete }: AnimatedSplashScreenProps) {
    // Single shared value for synchronized blinking
    const blinkValue = useSharedValue(1);

    useEffect(() => {
        // Natural blinking sequence
        blinkValue.value = withRepeat(
            withSequence(
                withTiming(0, { duration: 110 }),
                withTiming(1, { duration: 110 }),
                withDelay(2200, withTiming(1, { duration: 0 }))
            ),
            -1,
            false
        );

        const timer = setTimeout(() => {
            if (onAnimationComplete) {
                onAnimationComplete();
            }
        }, 4000);

        return () => clearTimeout(timer);
    }, []);

    const blinkProps = useAnimatedProps(() => ({
        transform: [{ scaleY: blinkValue.value }],
    } as any));

    return (
        <View style={styles.container}>
            <View style={styles.content}>
                <Svg width={360} height={200} viewBox="0 0 360 200">
                    {/* Hand-traced OllOyHi Logo with identical Upper-case O's */}

                    {/* 1. First Upper-case 'O' */}
                    <G transform="translate(60, 100)">
                        <Circle cx="0" cy="0" r="30" fill={WHITE} />
                        <AnimatedG animatedProps={blinkProps as any} originY={0}>
                            {/* Left eye pupil */}
                            <Circle cx="-9" cy="-2.5" r="5.5" fill={PRIMARY_BLUE} />
                            <Circle cx="-8.5" cy="-4" r="1.8" fill={WHITE} />
                            {/* Right eye pupil */}
                            <Circle cx="11" cy="-2.5" r="5.5" fill={PRIMARY_BLUE} />
                            <Circle cx="11.5" cy="-4" r="1.8" fill={WHITE} />
                        </AnimatedG>
                    </G>

                    {/* 2. Bold 'l' (First) */}
                    <Rect x="100" y="60" width="13" height="80" rx="6.5" fill={WHITE} />

                    {/* 3. Bold 'l' (Second) */}
                    <Rect x="122" y="60" width="13" height="80" rx="6.5" fill={WHITE} />

                    {/* 4. Second Upper-case 'O' (Identical to the first) */}
                    <G transform="translate(175, 100)">
                        <Circle cx="0" cy="0" r="30" fill={WHITE} />
                        <AnimatedG animatedProps={blinkProps as any} originY={0}>
                            {/* Left eye pupil */}
                            <Circle cx="-9" cy="-2.5" r="5.5" fill={PRIMARY_BLUE} />
                            <Circle cx="-8.5" cy="-4" r="1.8" fill={WHITE} />
                            {/* Right eye pupil */}
                            <Circle cx="11" cy="-2.5" r="5.5" fill={PRIMARY_BLUE} />
                            <Circle cx="11.5" cy="-4" r="1.8" fill={WHITE} />
                        </AnimatedG>
                    </G>

                    {/* 5. Unique 'y' & Sweeping Smile */}
                    <G transform="translate(205, 100)">
                        {/* Top 'u' shape of 'y' */}
                        <Path
                            d="M 5,-10 L 12,20 L 30,-10"
                            stroke={WHITE}
                            strokeWidth="13"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            fill="none"
                        />
                        {/* The PIXEL-PERFECT SWEEPING SMILE (Sweeps under both O's) */}
                        <Path
                            d="M 12,20 Q -5,80 -195,50"
                            stroke={WHITE}
                            strokeWidth="13"
                            strokeLinecap="round"
                            fill="none"
                        />
                    </G>

                    {/* 7. Bold capital 'H' */}
                    <G transform="translate(260, 65)">
                        <Rect x="0" y="0" width="13" height="75" rx="6.5" fill={WHITE} />
                        <Rect x="32" y="0" width="13" height="75" rx="6.5" fill={WHITE} />
                        <Rect x="0" y="32" width="45" height="13" rx="4" fill={WHITE} />
                    </G>

                    {/* 8. lowercase 'i' */}
                    <G transform="translate(325, 88)">
                        <Rect x="0" y="0" width="13" height="52" rx="6.5" fill={WHITE} />
                        {/* Dot eye */}
                        <AnimatedG animatedProps={blinkProps as any} originY={-28}>
                            <Circle cx="6.5" cy="-28" r="9.5" fill={WHITE} />
                            <Circle cx="8" cy="-30" r="4.5" fill={PRIMARY_BLUE} />
                            <Circle cx="8.5" cy="-31.5" r="1.5" fill={WHITE} />
                        </AnimatedG>
                    </G>

                    {/* 9. Floating Eye (Above right) */}
                    <G transform="translate(335, 45)">
                        <AnimatedG animatedProps={blinkProps as any} originY={0}>
                            <Circle cx="0" cy="0" r="11" fill={WHITE} />
                            <Circle cx="1.5" cy="-1.5" r="5" fill={PRIMARY_BLUE} />
                            <Circle cx="2" cy="-2.5" r="1.8" fill={WHITE} />
                        </AnimatedG>
                    </G>
                </Svg>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: PRIMARY_BLUE,
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
    },
    content: {
        width: 360,
        height: 200,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
