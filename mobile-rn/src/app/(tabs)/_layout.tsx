import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { router, Tabs } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '../../components/ui';

export default function TabLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{
      headerStyle: { backgroundColor: colors.background },
      headerTintColor: colors.ink,
      headerShadowVisible: false,
      headerTitleAlign: 'center',
      tabBarActiveTintColor: '#2196F3',
      tabBarInactiveTintColor: colors.muted,
      tabBarLabelPosition: 'below-icon',
      tabBarLabelStyle: styles.label,
      tabBarItemStyle: styles.item,
      tabBarStyle: [styles.bar, { height: 66 + bottom }],
    }}>
      <Tabs.Screen name="index" options={{ title: 'Dashboard', headerShown: false,
        tabBarIcon: ({ color }) => <MaterialIcons name="dashboard" size={24} color={color} /> }} />
      <Tabs.Screen name="diary" options={{ title: 'Diary',
        tabBarIcon: ({ color }) => <MaterialIcons name="book" size={24} color={color} /> }} />
      <Tabs.Screen name="actions" options={{ title: 'Add', tabBarAccessibilityLabel: 'Add',
        tabBarLabel: () => null, tabBarIcon: () => <View style={styles.add}>
          <MaterialIcons name="add" color={colors.surface} size={28} />
        </View> }} listeners={{
        tabPress: (event) => { event.preventDefault(); router.push('/add'); },
      }} />
      <Tabs.Screen name="progress" options={{ title: 'Progress',
        tabBarIcon: ({ color }) => <MaterialIcons name="bar-chart" size={24} color={color} /> }} />
      <Tabs.Screen name="more" options={{ title: 'More',
        tabBarIcon: ({ color }) => <MaterialIcons name="more-horiz" size={24} color={color} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: { backgroundColor: colors.surface, borderTopColor: colors.line,
    shadowColor: '#1E2A36', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: -2 },
    elevation: 8 },
  item: { justifyContent: 'center', paddingVertical: 4 },
  add: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#2196F3', shadowColor: '#2196F3', shadowOpacity: 0.25, shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  label: { fontSize: 12, fontWeight: '500' },
});
