import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Action, Card, colors, Field, IconAction } from '../../components/ui';
import { ApiError } from '../../lib/api-client';
import { pickImage, uploadImage } from '../../lib/media-upload';
import { accountCopy } from '../account/account-copy';
import { onboardingCopy } from '../account/onboarding-copy';
import { useSession } from '../account/session';
import { useLabelLanguage } from '../labels/language';
import type { ProfilePatch } from './api';
import { Note, SaveRow } from './parts';
import { profileCopy } from './profile-copy';
import { type SectionProps, useReportPending } from './unsaved';
import { useProfileSave } from './use-profile-save';
import { useTyping } from './use-typing';

type Edits = { name?: string; email?: string; password?: string; image?: ImagePickerAsset };

/** Name, email, password and photo. */
export function AccountSection({ profile, report }: SectionProps) {
  const { api } = useSession();
  const { language } = useLabelLanguage();
  const copy = profileCopy[language].account;
  const setup = onboardingCopy[language];
  const recover = accountCopy[language].recover;
  const [open, setOpen] = useState(false);
  const [edits, setEdits] = useState<Edits>({});
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [done, setDone] = useState<string>();
  const { typing, watch } = useTyping<'name' | 'email' | 'password'>();
  const save = useProfileSave<{ patch: ProfilePatch; image?: ImagePickerAsset }>((service, { patch, image }) => (image
    ? service.updateProfileWithPhoto(patch, () => uploadImage(api, image, 'avatar-images', profile.id))
    : service.updateProfile(patch)), () => {
    setDone(edits.password ? copy.passwordChanged : profileCopy[language].saved);
    close();
  });

  const name = edits.name ?? profile.displayName;
  const email = edits.email ?? profile.email ?? '';
  const password = edits.password ?? '';
  const patch: ProfilePatch = {
    ...(name.trim() !== profile.displayName && { displayName: name.trim() }),
    ...(email.trim() !== (profile.email ?? '') && { email: email.trim() }),
    ...(password && { newPassword: password }),
  };
  const changed = Object.keys(patch).length > 0 || Boolean(edits.image);
  useReportPending('account', changed, save.saving, report);
  const problems = [
    { name: 'name', wrong: patch.displayName !== undefined && patch.displayName.length < 2, text: copy.shortName },
    { name: 'email', wrong: patch.email !== undefined && !/^\S+@\S+\.\S+$/.test(patch.email), text: recover.invalidEmail },
    { name: 'password', wrong: Boolean(password) && password.length < 8, text: copy.shortPassword },
  ].filter(({ wrong }) => wrong);
  const error = (photoFailed && copy.photoError) || (save.error
    && (save.error instanceof ApiError && save.error.status === 409 ? copy.emailTaken : save.errorText));

  function close() {
    setOpen(false);
    setEdits({});
    setPasswordVisible(false);
    setPhotoFailed(false);
  }
  function edit(change: Edits) {
    save.reset();
    setPhotoFailed(false);
    setEdits((previous) => ({ ...previous, ...change }));
  }
  function choosePhoto() {
    setPhotoFailed(false);
    void pickImage('library').then((image) => { if (image) edit({ image }); }).catch(() => setPhotoFailed(true));
  }

  const photo = edits.image?.uri ?? profile.avatarUrl;
  return (
    <Card>
      <View style={styles.hero}>
        <View style={styles.avatar}>
          {photo ? <Image source={{ uri: photo }} accessibilityLabel={copy.photo} style={styles.image} />
            : <MaterialIcons name="person" size={32} color={colors.action} />}
        </View>
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={styles.name}>{profile.displayName.trim() || '—'}</Text>
          {profile.email && <Text style={styles.email}>{profile.email}</Text>}
        </View>
      </View>
      {open ? <>
        <Action title={copy.choosePhoto} icon="camera-alt" variant="outline" disabled={save.saving} onPress={choosePhoto} />
        <Field label={setup.name} value={name} onChangeText={(value) => edit({ name: value })} maxLength={120} {...watch('name')}
          autoComplete="name" editable={!save.saving} />
        <Field label={recover.email} value={email} onChangeText={(value) => edit({ email: value })} autoCapitalize="none"
          keyboardType="email-address" autoComplete="email" {...watch('email')} editable={!save.saving} />
        <Field label={recover.password} value={password} onChangeText={(value) => edit({ password: value })}
          secureTextEntry={!passwordVisible} autoCapitalize="none" autoComplete="new-password" {...watch('password')}
          editable={!save.saving}
          trailing={<IconAction label={passwordVisible ? recover.hidePassword : recover.showPassword}
            icon={passwordVisible ? 'visibility' : 'visibility-off'} color={colors.muted}
            onPress={() => setPasswordVisible(!passwordVisible)} />} />
        <SaveRow title={copy.save} problem={problems.find((problem) => problem.name !== typing)?.text} error={error}
          saving={save.saving} saved={false}
          disabled={!changed || problems.length > 0 || save.busy} onPress={() => save.save({ patch, image: edits.image })} />
        <Action title={setup.cancel} variant="text" disabled={save.saving} onPress={() => { save.reset(); close(); }} />
      </> : <>
        {done && <Note>{done}</Note>}
        <Action title={copy.edit} variant="outline" onPress={() => { save.reset(); setDone(undefined); setOpen(true); }} />
      </>}
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 4 },
  identity: { flex: 1, gap: 4 },
  name: { fontSize: 18, color: colors.ink, fontWeight: '600' },
  email: { fontSize: 14, color: colors.muted },
  avatar: { width: 64, height: 64, borderRadius: 32, overflow: 'hidden', backgroundColor: colors.actionContainer,
    alignItems: 'center', justifyContent: 'center' },
  image: { width: '100%', height: '100%' },
});
