import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useContext, useEffect, useReducer, useRef, useState } from 'react';
import { AppState, Image, KeyboardAvoidingView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaInsetsContext, SafeAreaView } from 'react-native-safe-area-context';
import { FigureTile, TileRow } from '../../components/figures';
import { Action, Body, colors, Field, Loading, Message, Screen, SectionTitle, Text } from '../../components/ui';
import { formatNumber, parseNumber, validKg } from '../../features/account/form-values';
import { useSession } from '../../features/account/session';
import { OtherDay } from '../../features/diary/other-day';
import { keyDay, todayCopy, typedNumber } from '../../features/diary/today-copy';
import { useLabelLanguage } from '../../features/labels/language';
import { profileCopy } from '../../features/profile/profile-copy';
import { useTyping } from '../../features/profile/use-typing';
import { createProgressApi, type WeightEntry } from '../../features/progress/api';
import { weekCopy } from '../../features/progress/week-copy';
import { weightCopy } from '../../features/progress/weight-copy';
import { isRefusal } from '../../features/diary/confirm-save';
import { localDateKey, parseLocalDate } from '../../lib/local-date';
import { CameraAccessError, pickImage, uploadImage } from '../../lib/media-upload';

class PhotoUploadError extends Error {}

export default function WeightEditor() {
  const { api } = useSession();
  const { id, date } = useLocalSearchParams<{ id?: string; date?: string }>();
  const entry = useQuery({
    queryKey: ['progress', 'weight', id], enabled: Boolean(id),
    queryFn: () => api.request<WeightEntry>(`api/Weight/${Number(id)}`),
  });
  const { language } = useLabelLanguage();
  const title = weightCopy[language].title;
  const header = <Stack.Screen options={{ title: id ? weightCopy[language].editTitle : weightCopy[language].addTitle }} />;
  if (id && entry.isPending) return <Screen title={title}>{header}<Loading /></Screen>;
  if (entry.error) return <Screen title={title}>
    {header}<Message error={todayCopy[language].loadFailed} retry={() => void entry.refetch()} />
  </Screen>;
  return <WeightForm entry={entry.data} askedDay={date} />;
}

/** What is still to lose or to gain. None once it is reached, or for someone who keeps their weight. */
function kgLeft(goalType: string | undefined, goalKg: number, lastKg: number) {
  const left = goalType === 'weight_loss' ? lastKg - goalKg : goalType === 'weight_gain' || goalType === 'muscle_gain' ? goalKg - lastKg : 0;
  return left > 0 ? Math.round(left * 10) / 10 : 0;
}

function WeightForm({ entry, askedDay }: { entry?: WeightEntry; askedDay?: string }) {
  const { api, profile, restore } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const t = weightCopy[language];
  const entryDate = entry && localDateKey(new Date(entry.recordedAt));
  // Unset until typed or opened for another day: a new weight belongs to the day it is saved on, however long the form was open.
  const [picked, setDate] = useState(() =>
    (askedDay && parseLocalDate(askedDay) && askedDay !== localDateKey(new Date()) ? askedDay : undefined));
  const date = picked ?? entryDate ?? localDateKey(new Date());
  // Coming back to the app after midnight shows, and looks up, the new day.
  const [, redraw] = useReducer((count: number) => count + 1, 0);
  useEffect(() => {
    const listener = AppState.addEventListener('change', redraw);
    return () => listener.remove();
  }, []);
  const [weight, setWeight] = useState(() => formatNumber(entry?.weightKg, language));
  const [image, setImage] = useState<ImagePickerAsset>();
  const [photoError, setPhotoError] = useState<unknown>();
  const [more, setMore] = useState(false);
  const day = parseLocalDate(date);
  // The server keeps one weight a day: a new one for a day that has one takes its place.
  const moved = date !== entryDate;
  const taken = useQuery({
    queryKey: ['progress', 'weight-on', date], enabled: moved && Boolean(day), retry: false,
    queryFn: () => createProgressApi(api).onDay(date),
  });
  const last = useQuery({
    queryKey: ['progress', 'weight-last'], retry: false, queryFn: () => createProgressApi(api).list(1),
  }).data?.items[0];
  const goalKg = profile?.goalWeightKg || undefined;
  const left = goalKg && last ? kgLeft(profile?.goalType, goalKg, last.weightKg) : 0;
  const kg = (value: number) => typedNumber(language, value) + ' kg';
  const { fontScale } = useWindowDimensions();
  // The header of the phone lies above this screen. A little too much only leaves a gap above the keyboard.
  const header = (useContext(SafeAreaInsetsContext)?.top ?? 0) + 56;
  const other = moved ? taken.data?.items.find((item) => item.id !== entry?.id) : undefined;
  const checking = moved && taken.isFetching;
  const { typing, watch } = useTyping<'weight'>();
  // The sentence waits for a second digit ("6" on the way to "65").
  const wrongWeight = !validKg(weight) && weight.trim().length > (typing ? 1 : 0);
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: async () => {
      const now = new Date();
      const chosen = picked ?? entryDate;
      const at = chosen ? parseLocalDate(chosen) : now;
      if (!at) throw new Error('Invalid date.');
      const photoUrl = image && profile
        ? await uploadImage(api, image, 'weight', profile.id).catch(() => { throw new PhotoUploadError(); })
        : entry?.photoUrl;
      const recordedAt = entry && chosen === entryDate ? entry.recordedAt : at.toISOString();
      return createProgressApi(api).save({ weightKg: parseNumber(weight), recordedAt, photoUrl }, entry?.id);
    },
    onSuccess: async () => {
      // Advice comes in the background, so it does not hold up the form.
      void client.invalidateQueries({ queryKey: ['advice'] });
      await Promise.all([
        client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] !== 'advice' }), restore(),
      ]);
      router.back();
    },
    onError: () => { saving.current = false; },
  });
  function select(source: 'library' | 'camera') {
    setPhotoError(undefined);
    void pickImage(source).then((asset) => { if (asset) setImage(asset); }).catch(setPhotoError);
  }
  // Never the server's or the system's English.
  function saveProblem(error: unknown) {
    if (error instanceof PhotoUploadError) return t.uploadFailed;
    return todayCopy[language][isRefusal(error) ? 'saveFailed' : 'saveUnknown'];
  }
  const photoProblem = photoError instanceof CameraAccessError ? t.cameraDenied
    : photoError ? profileCopy[language].account.photoError : undefined;
  const photoUri = image?.uri ?? entry?.photoUrl;
  const canSave = Boolean(day) && validKg(weight) && !checking && !save.isPending;
  function submit() {
    if (saving.current) return;
    saving.current = true;
    // Or it would stay in front of what saving says.
    setPhotoError(undefined);
    save.mutate();
  }
  return (
    // Android too: its window keeps its size when the keyboard comes.
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={header} style={styles.page}>
      <Stack.Screen options={{ title: entry ? t.editTitle : t.addTitle }} />
      <Screen>
        {(last || goalKg) && <TileRow>
          {last && <FigureTile label={t.last} value={kg(last.weightKg)} note={keyDay(language, localDateKey(new Date(last.recordedAt)))} />}
          {goalKg && <FigureTile label={t.goal} value={kg(goalKg)} note={left ? t.toGo(kg(left)) : undefined} />}
        </TileRow>}
        <OtherDay date={date} style={styles.day} />
        <Field label={t.field} value={weight} onChangeText={setWeight} keyboardType="decimal-pad" {...watch('weight')} />
        <Message error={wrongWeight && weekCopy[language].weightRange} />
        {!save.isPending && !save.isSuccess && <>
          {checking && <Body>{t.checking}</Body>}
          {!checking && moved && taken.isError && <Body>{t.notChecked(keyDay(language, date), Boolean(entry))}</Body>}
          {!checking && other && <Body>
            {t.taken(typedNumber(language, other.weightKg), keyDay(language, date), Boolean(entry))
              + (!entry && other.photoUrl ? (language === 'ja' ? '' : ' ') + t.photoKept : '')}
          </Body>}
        </>}
        <Action title={more ? t.less : t.more} variant="text" expanded={more} onPress={() => setMore(!more)} />
        {more && <>
          <Field label={t.dateField} value={date} onChangeText={setDate}
            autoCapitalize="none" autoCorrect={false} />
          <View>
            <SectionTitle>{t.photo}</SectionTitle>
            <Text style={styles.optional}>{t.optional}</Text>
          </View>
          {photoUri && <Image accessibilityLabel={t.photo} source={{ uri: photoUri }} style={styles.photo} />}
          <View style={styles.options}>
            <View style={[styles.option, { flexBasis: 135 * fontScale }]}><Action title={t.camera} icon="photo-camera" variant="soft"
              onPress={() => select('camera')} /></View>
            <View style={[styles.option, { flexBasis: 135 * fontScale }]}><Action title={t.library} icon="photo-library" variant="soft"
              onPress={() => select('library')} /></View>
          </View>
        </>}
      </Screen>
      <SafeAreaView edges={['bottom', 'left', 'right']} style={styles.footer}>
        <Message error={photoProblem ?? (save.error ? saveProblem(save.error) : !day && t.badDate)} />
        {save.isPending && <Loading />}
        <Action title={t.save} disabled={!canSave} onPress={submit} />
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  day: { textAlign: 'left' },
  optional: { color: colors.muted, fontSize: 14, lineHeight: 21 },
  photo: { height: 190, borderRadius: 16, backgroundColor: colors.surface },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  option: { flexGrow: 1, flexShrink: 1, maxWidth: '100%' },
  footer: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 12, gap: 8 },
});
