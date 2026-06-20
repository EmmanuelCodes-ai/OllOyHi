import { DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider } from '@react-navigation/native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import 'react-native-reanimated';

import * as Linking from 'expo-linking';
import { useEffect, useState } from 'react';
import { LogBox, StyleSheet } from 'react-native';
import AnimatedSplashScreen from '../components/AnimatedSplashScreen';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';

LogBox.ignoreLogs([
  'Realtime got disconnected',
  'Realtime reconnecting',
]);

const originalConsoleError = console.error;
console.error = (...args) => {
  if (typeof args[0] === 'string' && args[0].includes('Realtime got disconnected')) {
    return;
  }
  originalConsoleError(...args);
};

const originalConsoleWarn = console.warn;
console.warn = (...args) => {
  if (typeof args[0] === 'string' && args[0].includes('Realtime got disconnected')) {
    return;
  }
  originalConsoleWarn(...args);
};

export const unstable_settings = {
  anchor: '(tabs)',
};

// Inner layout that handles auth-based routing after splash
function RootLayoutNav() {
  const { isDark, colors } = useTheme();
  const { session, loading: authLoading } = useAuth();
  const router = useRouter();
  const segments = useSegments();

  const [splashDone, setSplashDone] = useState(false);
    
  // Once splash is done (and auth is resolved), route accordingly
  useEffect(() => {
    // Only wait for auth to resolve. 
    if (authLoading || !splashDone) return;

    // Handle Deep Linking if a URL was used to open the app
    const handleDeepLink = async () => {
      const initialUrl = await Linking.getInitialURL();
      if (initialUrl) {
        const { queryParams } = Linking.parse(initialUrl);
        if (queryParams?.post_id) {
          router.push({ pathname: '/view-post', params: { id: queryParams.post_id } });
          return true;
        }
      }
      return false;
    };

    const runAuthCheck = async () => {
      const wasDeepLinked = await handleDeepLink();
      if (wasDeepLinked) return;

      const inAuthGroup = ['(tabs)', 'profile-edit', 'chat', 'search', 'user', 'friend-requests', 'friends', 'view-post', 'change-password', 'privacy', 'help', 'about'].includes(segments[0]);

      if (session && !inAuthGroup) {
        // User is logged in but on a landing screen — go straight to main app
        router.replace('/(tabs)');
      } else if (!session && inAuthGroup) {
        // No session but trying to access a protected screen — push back to signin
        router.replace('/signin');
      }
    };

    runAuthCheck();
  }, [splashDone, authLoading, session, segments]);

  return (
    <NavThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <Stack>
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="signup" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="signin" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="forgot-password" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="profile-edit" options={{ headerShown: false, presentation: 'fullScreenModal' }} />
        <Stack.Screen name="user/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="view-post" options={{ headerShown: false }} />
        <Stack.Screen name="friends/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="change-password" options={{ headerShown: false }} />
        <Stack.Screen name="privacy" options={{ headerShown: false }} />
        <Stack.Screen name="help" options={{ headerShown: false }} />
        <Stack.Screen name="about" options={{ headerShown: false }} />
        <Stack.Screen name="modal" options={{ presentation: 'modal', title: 'Modal' }} />
      </Stack>

      {!splashDone && (
        <AnimatedSplashScreen onAnimationComplete={() => setSplashDone(true)} />
      )}
      <StatusBar style={!splashDone ? (isDark ? 'light' : 'dark') : (isDark ? 'light' : 'dark')} />
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <RootLayoutNav />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}


const styles = StyleSheet.create({});
