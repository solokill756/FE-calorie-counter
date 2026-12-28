import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ImagePickerAsset } from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Keyboard, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, router, Stack } from 'expo-router';
import { Action, Card, colors, Field, IconAction, Loading, Message, SectionTitle } from '../../components/ui';
import { uiCopy } from '../../components/ui-copy';
import { useSession } from '../../features/account/session';
import { createDiaryApi } from '../../features/diary/api';
import { isRefusal, isReusedId, READ_TIMEOUT_MS } from '../../features/diary/confirm-save';
import { unlessRemoved, useSendOnce } from '../../features/diary/send-once';
import { todayCopy } from '../../features/diary/today-copy';
import { createFoodApi, refreshFoods, type SavedMeal } from '../../features/food/api';
import { foodCopy, foodNumber, formFailure, sizeText } from '../../features/food/food-copy';
import { useLabelLanguage } from '../../features/labels/language';
import { profileCopy } from '../../features/profile/profile-copy';
import { pickImage, uploadImage } from '../../lib/media-upload';
import { within } from '../../lib/time-limit';

/** The meal itself was not sent. */
class PhotoNotSentError extends Error {}

/** Creates a saved meal, or edits the one in `edit`. The list itself is the Mine tab of food search. */
export default function SavedMealEditor() {
  const { api } = useSession();
  const client = useQueryClient();
  const { language } = useLabelLanguage();
  const { edit } = useLocalSearchParams<{ edit?: string }>();
  const id = edit && edit !== 'new' ? Number(edit) : undefined;
  const meal = useQuery({
    queryKey: ['meal-form', id], enabled: id !== undefined, queryFn: () => createFoodApi(api).getMeal(Number(id)),
    // Kept only while open and not refreshed with the lists, so the next edit starts from the saved values.
    gcTime: 0,
    // Opens at once, also offline, from the list the person came from.
    initialData: () => client.getQueryData<{ items: SavedMeal[] }>(['meals'])?.items.find((item) => item.id === id),
  });
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}
      keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      {id === undefined || meal.data ? <MealForm key={id ?? 'new'} value={meal.data} /> : <>
        <Stack.Screen options={{ title: foodCopy[language].meal.edit }} />
        {meal.isPending && <Loading />}
        <Message error={meal.isError && foodCopy[language].form.loadFailed} retry={() => void meal.refetch()} />
      </>}
    </ScrollView>
  );
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace('/food/search');
}

function MealForm({ value }: { value?: SavedMeal }) {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const service = createFoodApi(api);
  const { language } = useLabelLanguage();
  const copy = foodCopy[language];
  const t = copy.meal;
  const [saved, setSaved] = useState(value);
  const [name, setName] = useState(value?.name ?? '');
  const [directions, setDirections] = useState(value?.directions ?? '');
  const [image, setImage] = useState<ImagePickerAsset>();
  const [photoFailed, setPhotoFailed] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [amount, setAmount] = useState('1');
  const foods = useQuery({ queryKey: ['foods', 'meal-search', query], enabled: Boolean(query && saved),
    queryFn: () => createDiaryApi(api).searchFoods(query, 1),
  });

  const { sendOnce, forget } = useSendOnce();
  // Sent once, because another address for the same photo would be another meal to the server.
  const sentPhoto = useRef<{ image: ImagePickerAsset; url: string }>(undefined);
  async function photoUrl() {
    if (!image || !profile) return undefined;
    if (sentPhoto.current?.image !== image) {
      const url = await uploadImage(api, image, 'meal-images', profile.id).catch(() => { throw new PhotoNotSentError(); });
      sentPhoto.current = { image, url };
    }
    return sentPhoto.current.url;
  }

  /** The ingredients of a meal that are not on screen yet. */
  const newItems = (meal: SavedMeal) => meal.items.filter(({ id }) => !saved?.items.some((item) => item.id === id));

  /** Into the list at once; reading all its pages again must not hold up the form. */
  async function keep(item: SavedMeal) {
    // An ingredient whose reply was lost is on screen now: adding it again is meant.
    if (newItems(item).length) forget();
    setSaved(item);
    await client.cancelQueries({ queryKey: ['meals'] });
    void client.invalidateQueries({ queryKey: ['meals'] });
    client.setQueryData<{ items: SavedMeal[] }>(['meals'],
      (list) => list && { ...list, items: [item, ...list.items.filter(({ id }) => id !== item.id)] });
  }
  // isPending reaches the screen a moment late; this stops a second tap at once.
  const saving = useRef(false);
  const update = useMutation({
    mutationFn: async () => {
      const body = { name: name.trim(), directions, imageUrl: await photoUrl() };
      return saved ? service.saveMeal(body, saved.id) : sendOnce(body,
        (requestId) => service.saveMeal({ ...body, requestId }), ({ id }) => unlessRemoved(service.getMeal(id)));
    },
    onSuccess: async (item) => {
      setImage(undefined);
      await keep(item);
    },
    // The reply may have been lost after the meal was stored: the list shows it, so the person can look.
    onError: () => void refreshFoods(client),
    onSettled: () => { saving.current = false; },
  });
  const modifyItem = useMutation({
    mutationFn: (operation: () => Promise<SavedMeal>) => operation(),
    onSuccess: keep,
    // Awaited, so that a stored ingredient is on screen before it can be added again.
    onError: () => saved && within(READ_TIMEOUT_MS, () => service.getMeal(saved.id)).then(keep, () => undefined),
  });
  const quantity = Number(amount.replace(',', '.'));
  const addItem = (mealId: number, foodId: number) => sendOnce({ foodId, quantity }, async (requestId) => {
    try {
      return await service.addMealItem(mealId, foodId, quantity, requestId);
    } catch (error) {
      if (isRefusal(error)) throw error;
      const meal = await within(READ_TIMEOUT_MS, () => service.getMeal(mealId)).catch(() => undefined);
      if (meal && newItems(meal).some((item) => item.foodId === foodId)) return meal;
      throw error;
    }
  }, async (answer) => {
    const meal = await service.getMeal(mealId);
    const added = newItems(answer).map(({ id }) => id);
    return meal.items.some(({ id }) => added.includes(id)) ? meal : undefined;
  });
  const photo = image?.uri ?? saved?.imageUrl;
  const validQuantity = Number.isFinite(quantity) && quantity > 0;
  const pending = update.isPending || modifyItem.isPending;
  let error: string | undefined;
  if (photoFailed) error = profileCopy[language].account.photoError;
  else if (update.error instanceof PhotoNotSentError) error = t.photoNotSent;
  else if (update.isError) error = formFailure(language, update.error, !saved);
  else if (isReusedId(modifyItem.error)) error = uiCopy[language].reused;
  else if (modifyItem.isError) error = isRefusal(modifyItem.error) ? t.changeFailed : t.changeUnknown;

  return (
    <>
      <Stack.Screen options={{
        title: saved ? t.edit : t.create,
        headerStyle: { backgroundColor: colors.surface },
        headerBackVisible: false,
        headerLeft: () => <IconAction label={copy.form.back} icon="arrow-back" color={colors.ink} disabled={pending} onPress={close} />,
        headerRight: () => <IconAction label={t.save} icon="check" disabled={!name.trim() || pending}
          onPress={() => {
            if (saving.current) return;
            saving.current = true;
            Keyboard.dismiss();
            update.mutate();
          }} />,
      }} />
      <Card>
        <SectionTitle>{t.details}</SectionTitle>
        <Field label={t.name} value={name} onChangeText={setName} />
        <Field label={t.directions} value={directions} onChangeText={setDirections} multiline style={styles.directions} />
      </Card>
      <Card>
        <SectionTitle>{t.photo}</SectionTitle>
        {photo && <Image source={{ uri: photo }} style={styles.photo} />}
        <Action title={t.choosePhoto} icon="photo-library" variant="outline" disabled={pending} onPress={() => {
          setPhotoFailed(false);
          void pickImage('library').then((asset) => { if (asset) setImage(asset); }).catch(() => setPhotoFailed(true));
        }} />
      </Card>
      <Message error={error} />
      {saved && <Card>
        <SectionTitle>{t.ingredients}</SectionTitle>
        <Field label={t.quantity} value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        {saved.items.map((item) => <View key={item.id} style={styles.row}>
          <View style={styles.itemText}>
            <Text style={styles.itemName}>{item.food?.description ?? todayCopy[language].unnamed}</Text>
            <Text style={styles.meta}>{sizeText(language, item.quantity, item.unit)}</Text>
          </View>
          <IconAction label={t.updateQuantity} icon="edit" disabled={pending || !validQuantity}
            onPress={() => modifyItem.mutate(() => service.updateMealItem(saved.id, item.id, quantity))} />
          <IconAction label={t.removeItem} icon="remove-circle-outline" color={colors.error} disabled={pending}
            onPress={() => modifyItem.mutate(() => service.removeMealItem(saved.id, item.id))} />
        </View>)}
        <Field label={t.find} value={search} onChangeText={setSearch} returnKeyType="search"
          onSubmitEditing={() => setQuery(search.trim())} />
        <Action title={t.search} icon="search" variant="outline" onPress={() => setQuery(search.trim())} />
        {foods.isFetching && <Loading />}
        <Message error={foods.isError && copy.search.loadFailed} />
        {foods.data?.items.map((item) => <View key={item.id} style={styles.row}>
          <View style={styles.itemText}>
            <Text style={styles.itemName}>{item.description}</Text>
            {item.calories != null && <Text style={styles.meta}>{foodNumber(language, item.calories)} kcal</Text>}
          </View>
          <IconAction label={copy.search.add(item.description)} icon="add" disabled={pending || !validQuantity}
            onPress={() => modifyItem.mutate(() => addItem(saved.id, item.id))} />
        </View>)}
      </Card>}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  content: { padding: 20, paddingBottom: 40, gap: 16 },
  photo: { height: 160, borderRadius: 10 },
  directions: { minHeight: 85, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 10, minHeight: 60, borderColor: colors.line, borderBottomWidth: StyleSheet.hairlineWidth },
  itemText: { flex: 1, gap: 3 },
  itemName: { color: colors.ink, fontSize: 16, fontWeight: '500' },
  meta: { color: colors.muted, fontSize: 14 },
});
