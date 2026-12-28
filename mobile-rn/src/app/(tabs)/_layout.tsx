import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, Tabs, usePathname } from 'expo-router';
import { Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFont } from '../../components/font';
import { colors, type MaterialIconName } from '../../components/ui';
import { shownDay } from '../../features/diary/shown-day';
import { todayCopy } from '../../features/diary/today-copy';
import { useLabelLanguage } from '../../features/labels/language';
import { weekCopy } from '../../features/progress/week-copy';

/** Green for the current tab, while its label is ink. The bar itself knows one colour for both. */
const tabIcon = (name: MaterialIconName) => function TabIcon({ focused }: { focused: boolean }) {
  return <MaterialIcons name={name} size={24} color={focused ? colors.action : colors.muted} />;
};

export default function TabLayout() {
  const { top, bottom } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  // On an iPhone the labels keep their size, and holding a tab shows a large one.
  // Elsewhere they grow until four of them no longer fit beside each other.
  const grows = Platform.OS !== 'ios' && fontScale > 1;
  const labelScale = grows ? Math.min(fontScale, 1.4) : 1;
  const font = useFont();
  const { language } = useLabelLanguage();
  const onToday = usePathname() === '/';
  const t = todayCopy[language].tabs;
  return (
    <Tabs screenOptions={({ navigation }) => ({
      // The header has a fixed height, so it has to grow with the title.
      headerStyle: { backgroundColor: colors.background, height: top + Math.max(56, 36 * fontScale) },
      headerTintColor: colors.ink,
      headerShadowVisible: false,
      headerTitleAlign: 'left',
      headerTitleStyle: font(styles.title),
      tabBarLabelPosition: 'below-icon',
      tabBarActiveTintColor: colors.ink,
      tabBarInactiveTintColor: colors.muted,
      tabBarLabelStyle: font({ fontSize: grows ? 12 * labelScale / fontScale : 12, fontWeight: navigation.isFocused() ? '700' : '500' }),
      tabBarItemStyle: styles.item,
      tabBarStyle: [styles.bar, { height: 66 + 16 * (labelScale - 1) + bottom }],
    })}>
      <Tabs.Screen name="index" options={{ title: t.today, headerShown: false,
        tabBarIcon: tabIcon('today') }} />
      <Tabs.Screen name="actions" options={{ title: t.add, tabBarAccessibilityLabel: t.add,
        tabBarLabel: () => null, tabBarIcon: () => <View style={styles.add}>
          <MaterialIcons name="add" color={colors.onAction} size={28} />
        </View> }} listeners={{
        tabPress: (event) => {
          event.preventDefault();
          // On "Today", what is added belongs to the day on screen.
          router.push(onToday ? { pathname: '/add', params: { date: shownDay() } } : '/add');
        },
      }} />
      <Tabs.Screen name="progress" options={{ title: weekCopy[language].week,
        tabBarIcon: tabIcon('bar-chart') }} />
      <Tabs.Screen name="more" options={{ title: t.more,
        tabBarIcon: tabIcon('more-horiz') }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface, borderTopColor: colors.line, elevation: 0 },
  title: { fontSize: 24, fontWeight: '600' },
  item: { justifyContent: 'center', paddingVertical: 4 },
  add: { width: 52, height: 52, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.action },
});
