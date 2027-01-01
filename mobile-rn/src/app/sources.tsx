import { Stack } from 'expo-router';
import { StyleSheet } from 'react-native';
import { Body, Card, colors, Screen, SectionTitle, Text } from '../components/ui';
import { useLabelLanguage } from '../features/labels/language';
import { appFont, foodTables, sourcesCopy } from '../features/sources/sources-copy';

/** Where the figures of the Japanese foods and the letters come from. The makers of both ask for it to be said. */
export default function Sources() {
  const { language } = useLabelLanguage();
  const t = sourcesCopy[language];
  return <Screen>
    <Stack.Screen options={{ title: t.title }} />
    <Card>
      <SectionTitle>{t.foods}</SectionTitle>
      <Text accessibilityLanguage="ja" style={styles.name}>{foodTables.name}</Text>
      <Body>{t.tables}</Body>
      <Text accessibilityLanguage="ja" style={styles.small}>{foodTables.quoted}</Text>
      <Body>{t.processed}</Body>
      <Body>{t.shopFoods}</Body>
    </Card>
    <Card>
      <SectionTitle>{t.font}</SectionTitle>
      <Text style={styles.name}>{appFont.name}</Text>
      <Text style={styles.small}>{appFont.license}</Text>
      <Text style={styles.small}>{appFont.copyright}</Text>
    </Card>
  </Screen>;
}

const styles = StyleSheet.create({
  name: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  small: { color: colors.muted, fontSize: 14, lineHeight: 21 },
});
