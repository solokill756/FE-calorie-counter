import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Action, Body, Card, colors, Field, IconAction, Loading, Message, Screen, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createProgressApi, type WeightEntry } from '../../features/progress/api';
import { localDateKey, parseLocalDate } from '../../lib/local-date';
import { pickImage, uploadImage } from '../../lib/media-upload';

export default function WeightEditor() {
  const { api } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const entry = useQuery({
    queryKey: ['progress', 'weight', id], enabled: Boolean(id),
    queryFn: () => api.request<WeightEntry>(`api/Weight/${Number(id)}`),
  });
  if (id && entry.isPending) return <Screen title="Weight"><Loading /></Screen>;
  if (entry.error) return <Screen title="Weight"><Message error={entry.error} retry={() => void entry.refetch()} /></Screen>;
  return <WeightForm entry={entry.data} />;
}

function WeightForm({ entry }: { entry?: WeightEntry }) {
  const { api, profile, restore } = useSession();
  const client = useQueryClient();
  const [date, setDate] = useState(() => localDateKey(entry ? new Date(entry.recordedAt) : new Date()));
  const [weight, setWeight] = useState(entry ? String(entry.weightKg) : '');
  const [image, setImage] = useState<ImagePickerAsset>();
  const [photoError, setPhotoError] = useState<unknown>();
  const [more, setMore] = useState(false);
  const day = parseLocalDate(date);
  // The server keeps one weight a day: a new one for a day that has one takes its place.
  const taken = useQuery({
    queryKey: ['progress', 'weight-on', date], enabled: !entry && Boolean(day),
    queryFn: () => createProgressApi(api).onDay(date),
  });
  const replaced = taken.data?.items[0];
  const kg = Number(weight.trim().replace(',', '.'));
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const save = useMutation({
    mutationFn: async () => {
      if (!day) throw new Error('Enter a valid date.');
      const photoUrl = image && profile ? await uploadImage(api, image, 'weight', profile.id) : entry?.photoUrl;
      const recordedAt = entry && localDateKey(new Date(entry.recordedAt)) === date ? entry.recordedAt : day.toISOString();
      return createProgressApi(api).save({ weightKg: kg, recordedAt, photoUrl }, entry?.id);
    },
    onSuccess: async () => {
      await Promise.all([client.invalidateQueries(), restore()]);
      router.back();
    },
    onError: () => { saving.current = false; },
  });
  function select(source: 'library' | 'camera') {
    setPhotoError(undefined);
    void pickImage(source).then((asset) => { if (asset) setImage(asset); }).catch(setPhotoError);
  }
  const photoUri = image?.uri ?? entry?.photoUrl;
  const canSave = Boolean(day) && Number.isFinite(kg) && kg > 0 && !save.isPending;
  return (
    <Screen>
      <Stack.Screen options={{ title: entry ? 'Edit Weight' : 'Add Weight',
        headerRight: () => <IconAction label="Save weight" icon="check" disabled={!canSave}
          onPress={() => {
            if (saving.current) return;
            saving.current = true;
            save.mutate();
          }} />,
      }} />
      <Card>
        <SectionTitle icon="monitor-weight">Weight</SectionTitle>
        <Field label="Weight (kg)" value={weight} onChangeText={setWeight} keyboardType="decimal-pad"
          style={styles.number} trailing={<Text style={styles.unit}>kg</Text>} />
        {replaced && !save.isPending && !save.isSuccess && <Body>
          {`You already logged ${replaced.weightKg} kg on ${date}. Saving replaces it.`
            + (replaced.photoUrl ? ' Its photo is kept unless you add a new one.' : '')}
        </Body>}
      </Card>
      <Action title={more ? 'Less' : 'More'} variant="text" onPress={() => setMore(!more)} />
      {more && <>
        <Card>
          <SectionTitle icon="event">Date</SectionTitle>
          <Field label="Date (YYYY-MM-DD)" value={date} onChangeText={setDate}
            autoCapitalize="none" autoCorrect={false} />
        </Card>
        <Card>
          <SectionTitle icon="camera-alt">Progress photo</SectionTitle>
          {photoUri ? <Image accessibilityLabel="Progress photo" source={{ uri: photoUri }} style={styles.photo} />
            : <View style={styles.placeholder}>
              <MaterialIcons name="add-a-photo" size={32} color={colors.action} />
              <Text style={styles.optional}>Optional</Text>
            </View>}
          <View style={styles.options}>
            <View style={styles.option}><Action title="Camera" icon="photo-camera" variant="outline"
              onPress={() => select('camera')} /></View>
            <View style={styles.option}><Action title="Gallery" icon="photo-library" variant="outline"
              onPress={() => select('library')} /></View>
          </View>
        </Card>
      </>}
      <Message error={photoError ?? save.error ?? (!day && 'Enter a valid date.')} />
      {save.isPending && <Loading />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  number: { fontSize: 27, fontWeight: '600', paddingVertical: 8, minHeight: 62 },
  unit: { paddingHorizontal: 12, color: colors.muted, fontSize: 17 },
  photo: { height: 190, borderRadius: 12, backgroundColor: colors.background },
  placeholder: { height: 118, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.line,
    backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', gap: 6 },
  optional: { color: colors.muted, fontSize: 14 },
  options: { flexDirection: 'row', gap: 8 },
  option: { flex: 1 },
});
