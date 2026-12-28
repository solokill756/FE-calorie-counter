import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Card, colors, Field, IconAction, type MaterialIconName, Message, Screen, SectionTitle } from '../../components/ui';
import { activityOptions, conditions } from '../../features/account/onboarding';
import { useSession } from '../../features/account/session';
import { createProfileApi, goalOptions } from '../../features/profile/api';
import { pickImage, uploadImage } from '../../lib/media-upload';

const absent = 'Not provided';

function readable(value?: string | null) {
  const text = value?.trim().replaceAll('_', ' ');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : absent;
}

function measure(value: number | null | undefined, unit: string) {
  return value != null && value > 0 ? `${value} ${unit}` : absent;
}

function Avatar({ uri, large }: { uri?: string | null; large?: boolean }) {
  return (
    <View style={[styles.avatar, large && styles.avatarLarge]}>
      {uri ? <Image source={{ uri }} accessibilityLabel="Profile photo" style={styles.image} />
        : <MaterialIcons name="person" size={large ? 48 : 32} color={large ? colors.surface : colors.action} />}
    </View>
  );
}

function ProfileSection({ title, icon, rows, action }: {
  title: string;
  icon: MaterialIconName;
  rows: [string, string][];
  action?: ReactNode;
}) {
  return (
    <Card>
      <View style={styles.sectionHeading}>
        <View style={styles.sectionTitle}><SectionTitle icon={icon}>{title}</SectionTitle></View>
        {action}
      </View>
      {rows.map(([label, value]) => <View key={label} style={styles.row}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.value}>{value}</Text>
      </View>)}
    </Card>
  );
}

export default function Profile() {
  const { api, profile, setProfile } = useSession();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.displayName ?? '');
  const [email, setEmail] = useState(profile?.email ?? '');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [image, setImage] = useState<ImagePickerAsset | null>(null);
  const [pickError, setPickError] = useState<unknown>();
  const save = useMutation({
    mutationFn: () => {
      const service = createProfileApi(api);
      const patch = {
        displayName: name.trim(),
        ...(email.trim() && email.trim() !== profile?.email ? { email: email.trim() } : {}),
        ...(password ? { newPassword: password } : {}),
      };
      return image && profile
        ? service.updateProfileWithPhoto(patch, () => uploadImage(api, image, 'avatar-images', profile.id))
        : service.updateProfile(patch);
    },
    onSuccess: (updated) => {
      setProfile(updated);
      setPassword('');
      setImage(null);
      setEditing(false);
    },
  });

  function openEditor() {
    setName(profile?.displayName ?? '');
    setEmail(profile?.email ?? '');
    setPassword('');
    setPasswordVisible(false);
    setImage(null);
    setPickError(undefined);
    save.reset();
    setEditing(true);
  }

  function selectImage() {
    setPickError(undefined);
    void pickImage('library').then((picked) => { if (picked) setImage(picked); }).catch(setPickError);
  }

  const profileName = profile?.displayName.trim() || absent;
  const goal = goalOptions.find(([key]) => key === profile?.goalType)?.[1] ?? readable(profile?.goalType);
  const activity = activityOptions.find(([key]) => key === profile?.activityLevel)?.[1] ?? readable(profile?.activityLevel);
  const weight = profile?.currentWeightKg;
  const height = profile?.heightCm;
  const bmi = weight && height && weight > 0 && height > 0 ? (weight / (height / 100) ** 2).toFixed(1) : absent;
  const target = profile?.nutritionTargets;
  const listedConditions = profile?.conditionTypes?.map((value) => (
    conditions.find(([key]) => key === value.toLowerCase())?.[1] ?? readable(value)
  )).join(', ');
  const limits = profile?.nutritionalThresholds?.map(({ nutrient, minAmount, maxAmount, unit }) => {
    const parts = [minAmount == null ? null : `min ${minAmount}`, maxAmount == null ? null : `max ${maxAmount}`];
    return [readable(nutrient), parts.filter(Boolean).join(' / '), unit].filter(Boolean).join(' ');
  }).join(', ');

  return (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={[styles.safe, editing && styles.editorBackground]}>
      <Stack.Screen options={{
        title: editing ? 'Edit profile' : 'Profile',
        headerStyle: { backgroundColor: editing ? colors.surface : colors.background },
        headerTitleStyle: { fontSize: 18, fontWeight: '600' },
        headerBackVisible: !editing,
        headerLeft: editing ? () => <IconAction label="Cancel edit" icon="arrow-back" color={colors.ink}
          disabled={save.isPending} onPress={() => setEditing(false)} /> : undefined,
        headerRight: editing ? undefined : () => <Action title="Edit" variant="text" onPress={openEditor} />,
      }} />
      <Screen key={editing ? 'edit' : 'summary'} white={editing} padded>
        {editing ? <>
          <View style={styles.editorAvatar}>
            <Avatar uri={image?.uri ?? profile?.avatarUrl} large />
            <Pressable accessibilityRole="button" accessibilityLabel="Choose photo" disabled={save.isPending}
              onPress={selectImage} style={({ pressed }) => [styles.camera, pressed && styles.pressed]}>
              <MaterialIcons name="camera-alt" size={21} color={colors.ink} />
            </Pressable>
          </View>
          <Field label="Display name" value={name} onChangeText={setName} autoComplete="name" editable={!save.isPending} />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none"
            keyboardType="email-address" autoComplete="email" editable={!save.isPending} />
          <Field label="New password" placeholder="Optional" value={password} onChangeText={setPassword}
            secureTextEntry={!passwordVisible} autoComplete="new-password" editable={!save.isPending}
            trailing={<IconAction label={passwordVisible ? 'Hide password' : 'Show password'}
              icon={passwordVisible ? 'visibility' : 'visibility-off'} color={colors.muted}
              onPress={() => setPasswordVisible((visible) => !visible)} />} />
          <Message error={pickError ?? save.error} />
          <Action title={save.isPending ? 'Saving…' : 'Save profile'} disabled={!name.trim() || save.isPending}
            onPress={() => save.mutate()} />
        </> : <>
          <Card>
            <View style={styles.hero}>
              <Avatar uri={profile?.avatarUrl} />
              <View style={styles.identity}>
                <Text accessibilityRole="header" style={styles.name}>{profileName}</Text>
                {profile?.email && <Text style={styles.email}>{profile.email}</Text>}
              </View>
            </View>
          </Card>
          <ProfileSection title="Basic info" icon="badge" rows={[
            ['Gender', readable(profile?.gender)],
            ['Age', measure(profile?.age, 'years')],
          ]} />
          <ProfileSection title="Goals" icon="flag" rows={[
            ['Primary goal', goal],
            ['Goal weight', measure(profile?.goalWeightKg, 'kg')],
          ]} />
          <ProfileSection title="Body metrics" icon="monitor-weight" rows={[
            ['Height', measure(height, 'cm')],
            ['Current weight', measure(weight, 'kg')],
            ['BMI', bmi],
          ]} />
          <ProfileSection title="Lifestyle" icon="directions-run" rows={[['Activity level', activity]]} />
          <ProfileSection title="Health context" icon="health-and-safety"
            action={<Action title="Edit health profile" variant="text" onPress={() => router.push('/profile/health')} />}
            rows={[
              ['Allergies', profile?.barriers?.join(', ') || absent],
              ['Medical conditions', listedConditions || absent],
            ]} />
          <ProfileSection title="Nutrition targets" icon="local-fire-department" rows={[
            ['Daily calories', measure(target?.targetCalories, 'kcal')],
            ['Carbs', measure(target?.carbsG, 'g')],
            ['Protein', measure(target?.proteinG, 'g')],
            ['Fat', measure(target?.fatG, 'g')],
            ['Nutrient limits', limits || absent],
          ]} />
        </>}
      </Screen>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  editorBackground: { backgroundColor: colors.surface },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 4 },
  identity: { flex: 1, gap: 4 },
  name: { fontSize: 18, color: colors.ink, fontWeight: '600' },
  email: { fontSize: 14, color: colors.muted },
  avatar: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden', backgroundColor: colors.actionContainer,
    alignItems: 'center', justifyContent: 'center' },
  avatarLarge: { width: 104, height: 104, borderRadius: 52, backgroundColor: colors.action },
  image: { width: '100%', height: '100%' },
  editorAvatar: { alignSelf: 'center', marginBottom: 12 },
  camera: { position: 'absolute', bottom: -2, right: -4, width: 44, height: 44, borderRadius: 22,
    backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.72 },
  sectionHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  sectionTitle: { flex: 1, minWidth: 110 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 2 },
  label: { flex: 2, color: colors.muted, fontSize: 14 },
  value: { flex: 3, color: colors.ink, fontSize: 14, fontWeight: '500', textAlign: 'right' },
});
