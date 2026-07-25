import { Ionicons } from '@expo/vector-icons';
import { getLegalDocument, LEGAL_ENTITY_INFO } from '@feedforward/shared';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/**
 * Single screen reused for every document in the legal registry —
 * including the four "planned" placeholders, which render a clear
 * not-yet-published state rather than a broken/missing screen.
 */
export default function LegalDocumentScreen() {
  const theme = useTheme();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const document = slug ? getLegalDocument(slug) : null;

  return (
    <ThemedView style={styles.flex}>
      <Stack.Screen
        options={{
          title: document?.title ?? 'Document',
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={theme.text} />
            </Pressable>
          ),
        }}
      />
      <SafeAreaView style={styles.flex} edges={['bottom', 'left', 'right']}>
        {!document ? (
          <View style={styles.centered}>
            <ThemedText type="default" themeColor="textSecondary">
              This document could not be found.
            </ThemedText>
          </View>
        ) : document.status === 'planned' ? (
          <View style={styles.centered}>
            <Ionicons name="document-text-outline" size={32} color={theme.textSecondary} />
            <ThemedText type="subtitle" style={styles.plannedTitle}>
              {document.title}
            </ThemedText>
            <ThemedText type="default" themeColor="textSecondary" style={styles.plannedBody}>
              This document is planned but has not been written yet.
            </ThemedText>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content}>
            <View style={[styles.draftBanner, { borderColor: '#FF6B6B' }]}>
              <Ionicons name="warning-outline" size={16} color={theme.error} />
              <ThemedText type="smallBold" style={styles.draftBannerText}>
                Draft — requires legal review before public launch.
              </ThemedText>
            </View>

            <ThemedText type="small" themeColor="textSecondary" style={styles.meta}>
              Version {document.version} · Last updated {document.lastUpdated}
            </ThemedText>

            {document.sections.map((section) => (
              <View key={section.heading} style={styles.section}>
                <ThemedText type="smallBold" style={styles.sectionHeading}>
                  {section.heading}
                </ThemedText>
                <ThemedText type="default" themeColor="textSecondary" style={styles.sectionBody}>
                  {section.body}
                </ThemedText>
              </View>
            ))}

            <ThemedText type="small" themeColor="textSecondary" style={styles.footer}>
              {LEGAL_ENTITY_INFO.copyright} · {LEGAL_ENTITY_INFO.website}
            </ThemedText>
          </ScrollView>
        )}
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.two,
  },
  plannedTitle: {
    fontSize: 20,
  },
  plannedBody: {
    textAlign: 'center',
  },
  content: {
    padding: Spacing.four,
    paddingBottom: Spacing.six,
  },
  draftBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 12,
    padding: Spacing.three,
    marginBottom: Spacing.three,
  },
  draftBannerText: {
    flex: 1,
    color: '#FF6B6B',
  },
  meta: {
    marginBottom: Spacing.four,
  },
  section: {
    marginBottom: Spacing.four,
  },
  sectionHeading: {
    marginBottom: Spacing.one,
  },
  sectionBody: {
    lineHeight: 22,
  },
  footer: {
    marginTop: Spacing.two,
    textAlign: 'center',
  },
});
