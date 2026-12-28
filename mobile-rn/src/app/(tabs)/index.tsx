import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ComponentProps, PropsWithChildren } from 'react';
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { colors, Loading, Message } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createDiaryApi, type Dashboard as DashboardData } from '../../features/diary/api';
import { createNotificationsApi } from '../../features/notifications/api';
import { localDateKey } from '../../lib/local-date';

type IconName = ComponentProps<typeof MaterialIcons>['name'];

const ringRadius = 42;
const circumference = 2 * Math.PI * ringRadius;
const checklistLabels = [
  ['foodLogged', 'Logged foods / meals'], ['waterLogged', 'Logged water'],
  ['exerciseLogged', 'Logged exercise'], ['weightLogged', 'Added weight'],
] as const;

function progress(current: number, target: number) {
  return Math.min(1, Math.max(0, current / Math.max(1, target)));
}

function Panel({ icon, title, onPress, children, tint = false }: PropsWithChildren<{
  icon: IconName; title: string; onPress?: () => void; tint?: boolean;
}>) {
  const content = <>
    <View style={styles.titleRow}>
      <MaterialIcons name={icon} size={22} color={colors.action} />
      <Text style={styles.title}>{title}</Text>
      {onPress && <MaterialIcons name="chevron-right" size={20} color={colors.muted} />}
    </View>
    {children}
  </>;

  return onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.panel, pressed && styles.pressed]}>{content}</Pressable>
  ) : <View style={[styles.panel, tint && styles.tinted]}>{content}</View>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <View style={styles.metric}>
    <Text style={styles.muted}>{label}</Text>
    <Text style={styles.value}>{value}</Text>
  </View>;
}

function Meter({ current, target, color }: { current: number; target: number; color: string }) {
  const width: `${number}%` = `${progress(current, target) * 100}%`;
  return <View style={styles.track}>
    <View style={[styles.fill, { width, backgroundColor: color }]} />
  </View>;
}

function CalorieBudget({ calories }: { calories: DashboardData['calories'] }) {
  const exceeded = calories.status === 'exceeded' || calories.remaining < 0;
  const close = calories.status === 'close';
  const accent = exceeded ? colors.error : close ? '#9C4400' : colors.action;
  const status = exceeded ? 'You exceeded your calorie target'
    : close ? 'You are close to your daily goal' : 'You are on track today';
  const fraction = progress(calories.consumed, calories.target);

  return <Panel icon="local-fire-department" title="Calories budget" onPress={() => router.navigate('/diary')}>
    <View style={styles.calorieRow}>
      <View style={styles.ring}>
        <Svg width={96} height={96} style={StyleSheet.absoluteFill}>
          <Circle cx={48} cy={48} r={ringRadius} fill="none" stroke={colors.track} strokeWidth={9} />
          {fraction > 0 && <Circle cx={48} cy={48} r={ringRadius} fill="none" stroke={accent} strokeWidth={9}
            strokeDasharray={[circumference, circumference]} strokeDashoffset={circumference * (1 - fraction)}
            strokeLinecap="round" rotation={-90} originX={48} originY={48} />}
        </Svg>
        <Text style={styles.remaining}>{calories.remaining}</Text>
        <Text style={styles.small}>kcal left</Text>
      </View>
      <View style={styles.calorieMetrics}>
        <Metric label="Consumed" value={calories.consumed + ' kcal'} />
        <Metric label="Burned" value={calories.burned + ' kcal'} />
        <Metric label="Remaining" value={calories.remaining + ' kcal'} />
        <Metric label="Goal" value={calories.target + ' kcal'} />
      </View>
    </View>
    <Text style={[styles.status, { color: accent }]}>{status}</Text>
  </Panel>;
}

export default function Dashboard() {
  const { api, profile } = useSession();
  const now = new Date();
  const date = localDateKey(now);
  const { data, error, isPending, isRefetching, refetch } = useQuery({
    queryKey: ['dashboard', date],
    queryFn: () => createDiaryApi(api).getDashboard(date),
  });
  const suggestion = useQuery({
    queryKey: ['suggestion', date], queryFn: () => createDiaryApi(api).getSuggestion(date),
    enabled: !!data, staleTime: 5 * 60 * 1000,
  });
  const unread = useQuery({
    queryKey: ['notifications', 'unread'], queryFn: createNotificationsApi(api).count,
  });
  const dailySuggestion = suggestion.data?.message ? suggestion.data : data?.aiSuggestion;

  const name = profile?.displayName?.trim() || data?.user?.displayName?.trim();
  const avatar = profile?.avatarUrl === undefined ? data?.user?.avatarUrl : profile.avatarUrl;
  const greeting = now.getHours() < 12 ? 'Good Morning' : now.getHours() < 17 ? 'Good Afternoon' : 'Good Evening';
  const dateLabel = new Intl.DateTimeFormat('en', { month: 'long', day: 'numeric' }).format(now);
  const quickActions: { label: string; icon: IconName; color: string; fill: string; open: () => void }[] = [
    { label: 'Food', icon: 'restaurant', color: colors.action, fill: colors.actionContainer,
      open: () => router.push({ pathname: '/food/search', params: { date, meal: 'breakfast' } }) },
    { label: 'Water', icon: 'water-drop', color: colors.tertiary, fill: colors.tertiaryContainer,
      open: () => router.push('/water') },
    { label: 'Exercise', icon: 'fitness-center', color: colors.secondary, fill: colors.secondaryContainer,
      open: () => router.push('/exercise') },
    { label: 'Weight', icon: 'monitor-weight', color: colors.action, fill: colors.actionContainer,
      open: () => router.push('/weight/form') },
  ];
  const macros = data?.macros && [
    { label: 'Protein', color: '#1565C0', ...data.macros.protein },
    { label: 'Carbs', color: '#E65100', ...data.macros.carbs },
    { label: 'Fat', color: '#6A1B9A', ...data.macros.fat },
  ];

  return (
    <LinearGradient colors={[colors.background, '#F1F6FC']} style={styles.page}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.page}>
        <ScrollView contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={isRefetching} tintColor={colors.action} colors={[colors.action]}
            onRefresh={() => { void refetch(); if (data) void suggestion.refetch(); }} />}>
          <View style={styles.header}>
            <View style={styles.greeting}>
              <Text accessibilityRole="header" style={styles.heading}>{name ? greeting + ', ' + name : greeting}</Text>
              <Text style={styles.date}>TODAY · {dateLabel.toUpperCase()}</Text>
            </View>
            <Pressable accessibilityRole="button"
              accessibilityLabel={unread.data ? 'Notifications (' + unread.data + ' unread)' : 'Notifications'}
              style={styles.bell} onPress={() => router.push('/notifications')}>
              <MaterialIcons name="notifications-none" size={26} color={colors.ink} />
              {Boolean(unread.data) && <Text style={styles.badge}>{Math.min(unread.data ?? 0, 99)}</Text>}
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Profile"
              style={styles.avatar} onPress={() => router.push('/profile')}>
              {avatar ? <Image source={{ uri: avatar }} style={styles.avatarImage} />
                : <Text style={styles.initial}>{name?.[0]?.toUpperCase() || '?'}</Text>}
            </Pressable>
          </View>
          {isPending && <Loading />}
          <Message error={error} retry={() => void refetch()} />
          {data && <CalorieBudget calories={data.calories} />}
          <Panel title="Macros" icon="pie-chart" onPress={() => router.push('/nutrition')}>
            {macros?.map((macro) => <View key={macro.label} style={styles.macro}>
              <Metric label={macro.label} value={Math.trunc(macro.current) + 'g / ' + Math.trunc(macro.target) + 'g'} />
              <Meter {...macro} />
            </View>)}
          </Panel>
          <View style={styles.macro}>
            <Text accessibilityRole="header" style={styles.title}>Quick actions</Text>
            <View style={styles.shortcuts}>
              {quickActions.map(({ label, icon, color, fill, open }) => (
                <Pressable key={label} accessibilityRole="button" accessibilityLabel={label}
                  onPress={open} style={({ pressed }) => [styles.shortcut, pressed && styles.pressed]}>
                  <View style={[styles.shortcutIcon, { backgroundColor: fill }]}>
                    <MaterialIcons name={icon} color={color} size={22} />
                  </View>
                  <Text style={styles.shortcutText}>{label}</Text>
                </Pressable>
              ))}
            </View>
          </View>
          {data?.exercise && <Panel title="Exercise" icon="fitness-center" onPress={() => router.push('/exercise')}>
            <Metric label="Duration" value={data.exercise.minutes + ' min'} />
            <Metric label="Burned" value={data.exercise.caloriesBurned + ' kcal'} />
          </Panel>}
          {data?.water && <Panel title="Water" icon="water-drop" onPress={() => router.push('/water')}>
            <Metric label="Today" value={data.water.currentMl + ' / ' + data.water.targetMl + ' ml'} />
            <Meter current={data.water.currentMl} target={data.water.targetMl} color={colors.tertiary} />
          </Panel>}
          {data?.weight && <Panel title="Weight" icon="monitor-weight" onPress={() => router.navigate('/progress')}>
            <Metric label="Current" value={data.weight.currentKg == null ? '—' : data.weight.currentKg + ' kg'} />
            {data.weight.goalKg != null && <Metric label="Goal" value={data.weight.goalKg + ' kg'} />}
          </Panel>}
          {data?.alerts && <Panel title="Health alerts" icon="health-and-safety">
            {data.alerts.length === 0 && <Text style={styles.muted}>No health alerts today</Text>}
            {data.alerts.slice(0, 3).map((alert, index) => {
              const critical = alert.severity === 'critical' || alert.type === 'red';
              const color = critical ? colors.error : '#984200';
              return <View key={alert.id || index} style={[styles.alert, { backgroundColor: critical ? '#FDF0EF' : '#FFF4E6' }]}>
                <MaterialIcons name={critical ? 'error-outline' : 'warning-amber'} size={22} color={color} />
                <View style={styles.alertBody}>
                  <Text style={styles.value}>{alert.title?.trim() || 'Notice'}</Text>
                  <Text style={styles.muted}>{alert.message}</Text>
                  {alert.current != null && alert.limit != null &&
                    <Text style={[styles.status, { color }]}>{alert.current} / {alert.limit} {alert.unit}</Text>}
                </View>
              </View>;
            })}
          </Panel>}
          {(dailySuggestion?.message || suggestion.isFetching) && <Panel
            title={dailySuggestion?.title || 'Suggestion'} icon="auto-awesome" tint>
            {dailySuggestion?.message ? <Text style={styles.muted}>{dailySuggestion.message}</Text> : <Loading />}
          </Panel>}
          {data?.checklist && <Panel title="Daily checklist" icon="checklist">
            {checklistLabels.map(([key, label]) => {
              const checked = data.checklist?.[key] === true;
              return <View key={key} accessible accessibilityLabel={label + (checked ? ', complete' : ', incomplete')}
                style={styles.checkRow}>
                <MaterialIcons name={checked ? 'check-circle' : 'radio-button-unchecked'} size={25}
                  color={checked ? colors.action : colors.muted} />
                <Text style={styles.muted}>{label}</Text>
              </View>;
            })}
          </Panel>}
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 16, paddingBottom: 24, gap: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  greeting: { flex: 1, gap: 6 },
  heading: { fontSize: 22, fontWeight: '600', color: colors.ink },
  date: { fontSize: 11, letterSpacing: 0.6, fontWeight: '600', color: colors.muted },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 0, right: 2, minWidth: 17, paddingHorizontal: 3, textAlign: 'center',
    borderRadius: 9, backgroundColor: colors.error, color: colors.surface, fontSize: 11, fontWeight: '700' },
  avatar: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.action, overflow: 'hidden' },
  avatarImage: { width: '100%', height: '100%' },
  initial: { color: colors.surface, fontSize: 18, fontWeight: '600' },
  panel: { padding: 18, gap: 12, borderRadius: 16, backgroundColor: colors.surface, borderColor: colors.line,
    borderWidth: 1, shadowColor: '#1E2A36', shadowOpacity: 0.06, shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 }, elevation: 1 },
  pressed: { backgroundColor: '#EDF5FC' },
  tinted: { backgroundColor: '#EFF7FE' },
  alert: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, padding: 12, borderRadius: 12 },
  alertBody: { flex: 1, gap: 4 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flexShrink: 1, fontSize: 17, fontWeight: '600', color: colors.ink },
  calorieRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  calorieMetrics: { flex: 1, gap: 7 },
  ring: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  remaining: { fontSize: 22, fontWeight: '700', color: colors.ink, fontVariant: ['tabular-nums'] },
  small: { fontSize: 11, color: colors.muted },
  status: { fontSize: 13, fontWeight: '500' },
  metric: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  muted: { fontSize: 14, color: colors.muted },
  value: { fontSize: 14, fontWeight: '600', color: colors.ink, fontVariant: ['tabular-nums'] },
  macro: { gap: 8 },
  track: { height: 8, borderRadius: 4, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  shortcuts: { flexDirection: 'row', gap: 8 },
  shortcut: { flex: 1, minHeight: 82, alignItems: 'center', justifyContent: 'center', paddingVertical: 8, gap: 6,
    borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  shortcutIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  shortcutText: { fontSize: 12, fontWeight: '600', color: colors.ink, textAlign: 'center' },
});
