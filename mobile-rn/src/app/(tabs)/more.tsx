import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { Card, colors, type MaterialIconName, Message, Screen, Text } from '../../components/ui';
import { accountCopy } from '../../features/account/account-copy';
import { useSession } from '../../features/account/session';
import { isRefusal } from '../../features/diary/confirm-save';
import { useLabelLanguage } from '../../features/labels/language';
import { clearReminder } from '../../features/notifications/reminder-settings';
import { sourcesCopy } from '../../features/sources/sources-copy';
import { ApiError } from '../../lib/api-client';
import { features } from '../../lib/features';

const destinations = [
  { label: 'Goal', icon: 'flag', href: '/profile?section=goal' },
  { label: 'Nutrition', icon: 'bar-chart', href: '/nutrition' },
  { label: 'Water', icon: 'water-drop', href: '/water' },
  { label: 'Exercise', icon: 'fitness-center', href: '/exercise', hidden: !features.exercise },
  { label: 'Pantry', icon: 'inventory-2', href: '/pantry', hidden: !features.cooking },
  { label: 'Recipes', icon: 'restaurant-menu', href: '/recipes', hidden: !features.cooking },
] as const;

function MenuRow({ label, icon, onPress, opens = false, destructive = false, disabled = false }: {
  label: string; icon: MaterialIconName; onPress: () => void;
  /** Leads to another screen. */
  opens?: boolean; destructive?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.menuRow, (pressed || disabled) && styles.pressed]}>
    <MaterialIcons name={icon} size={22} color={destructive ? colors.error : colors.action} />
    <Text style={[styles.menuText, destructive && styles.destructiveText]}>{label}</Text>
    {opens && <MaterialIcons name="chevron-right" size={22} color={colors.muted} />}
  </Pressable>;
}

export default function More() {
  const { account, profile, signOut } = useSession();
  const { language } = useLabelLanguage();
  const t = accountCopy[language].more;
  const remove = useMutation({
    mutationFn: async () => {
      await account.deleteAccount();
      // Not awaited: the account is gone, whatever happens to the phone's reminder.
      void clearReminder().catch(() => undefined);
    },
  });
  // The server deletes the account before it clears up, so without its answer the account may be gone.
  const noAnswer = remove.error instanceof TypeError || (remove.error instanceof ApiError && !isRefusal(remove.error));
  // An error is not shown: the phone is signed out even when the server did not hear of it.
  const leave = useMutation({ mutationFn: signOut });
  const busy = remove.isPending || leave.isPending;
  const secondQuestion = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(secondQuestion.current), []);
  const name = profile?.displayName?.trim() || t.guest;

  function confirmAgain() {
    Alert.alert(t.finalTitle, t.finalBody, [
      { text: t.cancel, style: 'cancel' },
      { text: t.finalDelete, style: 'destructive', onPress: () => remove.mutate() },
    ]);
  }

  function confirmDelete() {
    Alert.alert(t.deleteTitle, t.deleteBody, [
      { text: t.cancel, style: 'cancel' },
      { text: t.continue, style: 'destructive', onPress: () => {
        // Asked late, so the second tap of a double tap cannot answer it.
        clearTimeout(secondQuestion.current);
        secondQuestion.current = setTimeout(confirmAgain, 600);
      } },
    ]);
  }

  return (
    <Screen>
      <Card>
        <Pressable accessibilityRole="button" accessibilityLabel={t.openProfile}
          style={styles.profile} onPress={() => router.push('/profile')}>
          <View style={styles.avatar}>
            {profile?.avatarUrl ? <Image source={{ uri: profile.avatarUrl }} style={styles.avatarImage} />
              : <Text style={styles.initial}>{name[0].toUpperCase()}</Text>}
          </View>
          <View style={styles.identity}>
            <Text accessibilityRole="header" style={styles.name}>{name}</Text>
            {profile?.email && <Text style={styles.email}>{profile.email}</Text>}
          </View>
          <MaterialIcons name="chevron-right" size={22} color={colors.muted} />
        </Pressable>
      </Card>
      <View style={styles.menu}>
        {destinations.filter((item) => !('hidden' in item && item.hidden)).map(({ label, icon, href }) =>
          <MenuRow key={href} label={(t.destinations as Partial<Record<string, string>>)[href] ?? label} icon={icon} opens
            onPress={() => router.push(href)} />)}
        <View style={styles.line} />
        <MenuRow label={t.signOut} icon="logout" disabled={busy} onPress={() => leave.mutate()} />
        <MenuRow label={t.deleteAccount} icon="delete-outline" destructive disabled={busy} onPress={confirmDelete} />
        <View style={styles.line} />
        <MenuRow label={sourcesCopy[language].title} icon="info-outline" opens onPress={() => router.push('/sources')} />
      </View>
      {busy && <Text accessibilityLiveRegion="polite" style={styles.email}>{leave.isPending ? t.signingOut : t.deleting}</Text>}
      <Message error={remove.error} text={noAnswer ? t.deleteUnknown : t.deleteFailed} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  avatar: { width: 58, height: 58, borderRadius: 29, overflow: 'hidden', backgroundColor: colors.advice,
    alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: '100%', height: '100%' },
  initial: { fontSize: 24, lineHeight: 32, fontWeight: '600' },
  identity: { flex: 1 },
  name: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  email: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  menu: { paddingHorizontal: 8 },
  menuRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 8 },
  pressed: { opacity: 0.55 },
  menuText: { flex: 1, fontSize: 16, lineHeight: 22 },
  destructiveText: { color: colors.error },
  line: { height: 1, backgroundColor: colors.line, marginVertical: 10 },
});
