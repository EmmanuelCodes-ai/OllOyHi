import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { StyleSheet, TouchableOpacity } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { useTheme } from '@/context/ThemeContext';

export default function ModalScreen() {
  const { colors } = useTheme();

  return (
    <ThemedView style={[styles.container, { backgroundColor: colors.background }]}>
      <Ionicons name="information-circle-outline" size={64} color={colors.primary} style={{ marginBottom: 20 }} />
      <ThemedText type="title" style={{ color: colors.text }}>OllOyHi Info</ThemedText>
      <ThemedText style={{ color: colors.textMuted, textAlign: 'center', marginTop: 10, paddingHorizontal: 40 }}>
        This is a demo of the OllOyHi social network built with React Native and Appwrite.
      </ThemedText>

      <Link href="/" dismissTo asChild>
        <TouchableOpacity style={[styles.button, { backgroundColor: colors.text }]}>
          <ThemedText style={{ color: colors.background, fontWeight: '700' }}>Back to Home</ThemedText>
        </TouchableOpacity>
      </Link>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  button: {
    marginTop: 40,
    paddingHorizontal: 30,
    paddingVertical: 15,
    borderRadius: 30,
  },
  link: {
    marginTop: 15,
    paddingVertical: 15,
  },
});
