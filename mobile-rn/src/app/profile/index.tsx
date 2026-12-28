import { usePreventRemove } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams, useNavigation } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, type LayoutChangeEvent, type ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FigureTile, TileRow } from '../../components/figures';
import { Action, Card, colors, Message, Screen, SectionTitle } from '../../components/ui';
import type { UserProfile } from '../../features/account/api';
import { formatNumber } from '../../features/account/form-values';
import { adultAge, underweight } from '../../features/account/onboarding';
import { onboardingCopy } from '../../features/account/onboarding-copy';
import { useSession } from '../../features/account/session';
import { AdviceSwitch } from '../../features/advice/advice-switch';
import { showNumber } from '../../features/diary/today-copy';
import { useLabelLanguage } from '../../features/labels/language';
import { AccountSection } from '../../features/profile/account-section';
import { BodySection } from '../../features/profile/body-section';
import { GoalSection } from '../../features/profile/goal-section';
import { HealthSection } from '../../features/profile/health-section';
import { LanguagePills } from '../../features/profile/parts';
import { profileCopy } from '../../features/profile/profile-copy';
import { ReminderSection } from '../../features/profile/reminder-section';
import type { Pending, ProfilePart, ReportPending } from '../../features/profile/unsaved';

export default function Profile() {
  const { profile } = useSession();
  return profile ? <ProfileScreen key={profile.id} profile={profile} /> : null;
}

/** Right after signing in only a short profile may be known, without the conditions. Saving from it would lose them. */
const isFull = (profile: UserProfile) => Array.isArray(profile.conditionTypes) && Array.isArray(profile.barriers);

/** The target and the weight. */
function Figures({ profile }: { profile: UserProfile }) {
  const { language } = useLabelLanguage();
  const { goal, rows } = profileCopy[language];
  const { age, heightCm, currentWeightKg: weight, goalWeightKg: goalWeight, nutritionTargets: targets } = profile;
  // A stored goal that the app would refuse today is not held up as one. The part "body" says what to do about it.
  const refused = Boolean(weight && goalWeight && goalWeight < weight
    && ((age && age < adultAge) || (heightCm && underweight(weight, heightCm))));
  return <TileRow>
    <FigureTile tone="advice" label={goal.calories} value={showNumber(language, targets?.targetCalories || undefined)}
      note={targets?.targetCalories ? (targets.customCalories ? rows.byYou : rows.byApp) : undefined} />
    <FigureTile label={rows.weight} value={weight ? `${formatNumber(weight, language)} kg` : '—'}
      note={goalWeight && !refused ? rows.goalWeight(formatNumber(goalWeight, language)) : undefined} />
  </TileRow>;
}

function ProfileScreen({ profile }: { profile: UserProfile }) {
  const { api, setProfile } = useSession();
  const { language } = useLabelLanguage();
  const copy = profileCopy[language];
  const setup = onboardingCopy[language];
  // The profile in memory may be hours old. It is read once each time the screen opens, never over a change.
  const touched = useRef(false);
  const latest = useRef(profile);
  useEffect(() => { latest.current = profile; }, [profile]);
  const full = useQuery({
    queryKey: ['full-profile', profile.id],
    staleTime: 'static',
    gcTime: 0,
    queryFn: async ({ signal }) => {
      const before = latest.current;
      const current = await api.request<UserProfile>('auth/me', { signal });
      // An error is only shown while the profile is still short.
      if (latest.current !== before || current.id !== profile.id || !isFull(current)) {
        throw new Error('The full profile could not be loaded.');
      }
      if (!touched.current) setProfile(current);
      return null;
    },
  });

  const navigation = useNavigation();
  const [pending, setPending] = useState<Partial<Record<ProfilePart, Pending>>>({});
  const report = useCallback<ReportPending>((part, value) => {
    if (value && part !== 'reminder') touched.current = true;
    setPending((previous) => ((previous[part] ?? false) === value ? previous : { ...previous, [part]: value }));
  }, []);
  const lost = Object.values(pending).filter(Boolean);
  usePreventRemove(lost.length > 0, ({ data }) => {
    const reasons = [lost.includes('saving') && copy.leaveSaving, lost.includes('unsaved') && copy.leaveBody];
    Alert.alert(copy.leaveTitle, reasons.filter(Boolean).join('\n\n'), [
      { text: copy.stay, style: 'cancel' },
      { text: copy.leave, style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  // `/profile?section=goal` opens at that part, with its form.
  const { section } = useLocalSearchParams<{ section?: string }>();
  const scroll = useRef<ScrollView>(null);
  const arrived = useRef(false);
  function arrive({ nativeEvent }: LayoutChangeEvent) {
    if (arrived.current) return;
    arrived.current = true;
    scroll.current?.scrollTo({ y: nativeEvent.layout.y, animated: false });
  }

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={{ flex: 1, backgroundColor: colors.background }}>
      <Stack.Screen options={{ title: copy.title }} />
      <Screen scrollRef={scroll}>
        {isFull(profile) ? <>
          <Figures profile={profile} />
          <AccountSection profile={profile} report={report} />
          <BodySection profile={profile} report={report} />
          <View onLayout={section === 'goal' ? arrive : undefined}>
            <GoalSection profile={profile} report={report} startOpen={section === 'goal'} />
          </View>
          <View onLayout={section === 'health' ? arrive : undefined}>
            <HealthSection profile={profile} report={report} startOpen={section === 'health'} />
          </View>
        </> : full.isError && !full.isFetching ? <>
          <Message error={copy.loadError} />
          <Action title={setup.retry} onPress={() => void full.refetch()} />
        </> : <ActivityIndicator accessibilityLabel={setup.loading} color={colors.action} />}
        <Card>
          <ReminderSection report={report} />
          <AdviceSwitch />
        </Card>
        <SectionTitle>{setup.language}</SectionTitle>
        <LanguagePills />
      </Screen>
    </SafeAreaView>
  );
}
