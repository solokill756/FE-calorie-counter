import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Stack } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, Body, colors, IconAction, Loading, Message, Screen, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { mealLabels, meals, type Meal } from '../../features/diary/api';
import { useRecipeJob } from '../../features/recipes/jobs';
import { localDateKey } from '../../lib/local-date';
import { pickImage, recognizePhoto } from '../../lib/media-upload';

export default function PhotoRecipe() {
  const { api, profile } = useSession();
  const job = useRecipeJob();
  const [image, setImage] = useState<ImagePickerAsset>();
  const [pickError, setPickError] = useState<unknown>();
  const [meal, setMeal] = useState<Meal>('dinner');
  const [selected, setSelected] = useState<Record<string, number>>({});
  const recognize = useMutation({
    mutationFn: async (asset: ImagePickerAsset) => {
      if (!profile) throw new Error('Sign in before recognizing ingredients.');
      return recognizePhoto(api, asset, profile.id);
    },
    onSuccess: ({ ingredients }) => {
      setSelected(Object.fromEntries(ingredients.flatMap((item) => {
        const top = item.candidates[0];
        return top ? [[item.clientIngredientId, top.foodId]] : [];
      })));
    },
  });
  const ids = [...new Set(Object.values(selected))];

  function recognizeImage(asset: ImagePickerAsset) {
    setPickError(undefined);
    setSelected({});
    recognize.mutate(asset);
  }

  function choose(source: 'camera' | 'library') {
    setPickError(undefined);
    void pickImage(source).then((asset) => {
      if (!asset) return;
      setImage(asset);
      recognizeImage(asset);
    }).catch(setPickError);
  }

  return (
    <Screen white>
      <Stack.Screen options={{ title: 'AI recipe from photo', headerStyle: { backgroundColor: colors.surface } }} />
      <View style={styles.preview}>
        {image ? (
          <Image accessibilityLabel="Selected ingredients" source={{ uri: image.uri }} style={styles.image} />
        ) : <MaterialIcons name="image-search" size={42} color={colors.muted} />}
      </View>
      <View style={styles.photoActions}>
        <View style={styles.flex}>
          <Action title="Gallery" icon="photo-library" variant="outline" disabled={recognize.isPending}
            onPress={() => choose('library')} />
        </View>
        <View style={styles.flex}>
          <Action title="Camera" icon="photo-camera" variant="outline" disabled={recognize.isPending}
            onPress={() => choose('camera')} />
        </View>
      </View>
      <Action title={recognize.isPending ? 'Processing…' : 'Recognize ingredients'} icon="auto-awesome"
        disabled={!image || recognize.isPending} onPress={() => { if (image) recognizeImage(image); }} />
      {recognize.isPending && <Loading />}
      <Message error={pickError ?? recognize.error} />
      {recognize.data?.ingredients.length === 0 && <Body>No ingredients were recognized.</Body>}
      {!!recognize.data?.ingredients.length && <SectionTitle>Detected ingredients</SectionTitle>}
      {recognize.data?.ingredients.map((item) => (
        <View style={styles.card} key={item.clientIngredientId}>
          <View style={styles.ingredientHeader}>
            <Text style={styles.ingredientName}>{item.detectedName}</Text>
            {!!selected[item.clientIngredientId] && <IconAction label={`Skip ${item.detectedName}`} icon="delete-outline"
              color={colors.error} onPress={() => setSelected((values) => {
                const next = { ...values };
                delete next[item.clientIngredientId];
                return next;
              })} />}
          </View>
          {item.candidates.length === 0 && <Text style={styles.noMatch}>No matching foods found</Text>}
          <View accessibilityRole="radiogroup">
            {item.candidates.map((food) => {
              const checked = selected[item.clientIngredientId] === food.foodId;
              return (
                <Pressable key={food.foodId} accessibilityRole="radio" accessibilityState={{ checked }}
                  style={styles.candidate}
                  onPress={() => setSelected((values) => ({ ...values, [item.clientIngredientId]: food.foodId }))}>
                  <MaterialIcons name={checked ? 'radio-button-checked' : 'radio-button-unchecked'} size={22}
                    color={checked ? colors.action : colors.muted} />
                  <View style={styles.flex}>
                    <Text style={styles.candidateName}>{food.foodName}</Text>
                    {!!food.brandName && <Text style={styles.brand}>{food.brandName}</Text>}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
      {!!recognize.data?.ingredients.length && <>
        <View style={styles.card}>
          <Text style={styles.optionsTitle}>Recipe options</Text>
          <View style={styles.chips}>
            {meals.map((value) => (
              <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: value === meal }}
                onPress={() => setMeal(value)} style={[styles.chip, value === meal && styles.selectedChip]}>
                {value === meal && <MaterialIcons name="check" color={colors.action} size={16} />}
                <Text style={[styles.chipText, value === meal && styles.selectedText]}>{mealLabels[value]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Action title={job.busy ? 'Generating…' : 'Generate and save recipe'} disabled={!ids.length || job.busy || !!job.draft}
          onPress={() => job.generate({ foodIds: ids, meal, date: localDateKey(new Date()) })} />
      </>}
      {job.ready && <Body>Saved · {job.ready}</Body>}
      <Message error={job.error} />
      {job.draft && !job.busy && <Action title="Retry saving recipe" variant="outline" onPress={job.retryDraft} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  preview: { aspectRatio: 1.6, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.track, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  photoActions: { flexDirection: 'row', gap: 10 },
  flex: { flex: 1 },
  card: { borderWidth: 1, borderRadius: 8, borderColor: colors.line, gap: 8, padding: 12, backgroundColor: colors.surface },
  ingredientHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  ingredientName: { flex: 1, fontSize: 15, color: colors.ink, fontWeight: '600' },
  noMatch: { fontSize: 13, color: colors.error },
  candidate: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  candidateName: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  brand: { color: colors.muted, fontSize: 12 },
  optionsTitle: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 36, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, borderWidth: 1, borderColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 4 },
  selectedChip: { backgroundColor: colors.actionContainer, borderColor: colors.actionContainer },
  chipText: { fontSize: 13, color: colors.ink },
  selectedText: { color: colors.action, fontWeight: '600' },
});
