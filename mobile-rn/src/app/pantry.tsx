import AsyncStorage from '@react-native-async-storage/async-storage';
import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { randomUUID } from 'expo-crypto';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { AppState, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Action, Body, colors, Loading, Message, Screen } from '../components/ui';
import { useSession } from '../features/account/session';
import { createDiaryApi } from '../features/diary/api';
import { notifyRecipeStatus } from '../features/notifications/native';
import { createRecipeApi } from '../features/recipes/api';
import { localDateKey } from '../lib/local-date';

export default function Pantry() {
  const { api, profile } = useSession();
  const client = useQueryClient();
  const service = createRecipeApi(api);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const prefs = `calorie-counter.auto-create-plan.${profile?.id}`;
  const setting = useQuery({ queryKey: ['pantry-preference', prefs], queryFn: async () => (await AsyncStorage.getItem(prefs)) === 'true' });
  const updateSetting = useMutation({
    mutationFn: (value: boolean) => AsyncStorage.setItem(prefs, String(value)),
    onSuccess: (_, value) => client.setQueryData(['pantry-preference', prefs], value),
  });
  const list = useQuery({ queryKey: ['pantry'], queryFn: service.staples });
  const quota = useQuery({
    queryKey: ['fridge-quota'], queryFn: service.quota,
    refetchInterval: (query) => query.state.data?.inProgress ? 5_000 : false,
  });
  const candidates = useQuery({
    queryKey: ['foods', 'pantry', query], enabled: Boolean(query),
    queryFn: () => createDiaryApi(api).searchFoods(query, 1),
  });
  const change = useMutation({
    mutationFn: ({ action, id }: { action: 'add' | 'remove'; id: number }) =>
      action === 'add' ? service.addStaple(id) : service.removeStaple(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['pantry'] }),
  });
  const plan = useMutation({
    mutationFn: ({ date }: { date: string; jobId: string }) => service.plan(date),
    onSuccess: async (_, { jobId }) => {
      if (profile && AppState.currentState !== 'active') {
        await notifyRecipeStatus({
          ownerId: profile.id, kind: 'pantry', jobId, title: 'Meal plan ready', body: 'Open your pantry to see today’s plan.',
        }).catch(() => undefined);
      }
    },
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: ['fridge-quota'] }),
      client.invalidateQueries({ queryKey: ['recipes'] }),
    ]),
  });

  const submitSearch = () => setQuery(search.trim());
  const generating = plan.isPending || quota.data?.inProgress;

  return (
    <Screen white>
      <Stack.Screen options={{
        headerStyle: { backgroundColor: colors.surface },
        headerTitleStyle: { color: '#1E88E5', fontWeight: '600', fontSize: 18 },
      }} />
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>Search &amp; add</Text>
        <View style={styles.search}>
          <Pressable accessibilityLabel="Search" accessibilityRole="button" onPress={submitSearch} style={styles.iconButton}>
            <MaterialIcons name="search" size={22} color={colors.muted} />
          </Pressable>
          <TextInput accessibilityLabel="Find pantry foods" autoCorrect={false} value={search}
            onChangeText={setSearch} onSubmitEditing={submitSearch} returnKeyType="search"
            placeholder="Search foods to add to pantry" placeholderTextColor={colors.muted} style={styles.searchInput} />
        </View>
      </View>
      {candidates.isFetching && <Loading />}
      {!!candidates.data?.items.length && <View style={styles.results}>
        {candidates.data.items.map((food) => {
          const inPantry = list.data?.some((item) => item.id === food.id);
          return (
            <Pressable key={food.id} accessibilityRole="button"
              accessibilityLabel={inPantry ? `${food.description} is in your pantry` : `Add ${food.description}`}
              disabled={Boolean(inPantry) || change.isPending}
              onPress={() => change.mutate({ action: 'add', id: food.id })}
              style={({ pressed }) => [styles.result, pressed && styles.pressed]}>
              <Text style={styles.resultName}>{food.description}</Text>
              <MaterialIcons name={inPantry ? 'check-circle-outline' : 'add-circle-outline'} size={22}
                color={inPantry ? colors.tertiary : '#1E88E5'} />
            </Pressable>
          );
        })}
      </View>}
      {!!query && candidates.isSuccess && candidates.data.items.length === 0 && <Text style={styles.empty}>No results found</Text>}
      <Message error={list.error ?? candidates.error ?? change.error} />
      <View style={styles.preference}>
        <Text style={styles.heading}>Auto create plan recipes</Text>
        <Switch accessibilityLabel="Auto create plan recipes" value={setting.data ?? false}
          disabled={updateSetting.isPending} trackColor={{ true: colors.action }}
          onValueChange={(value) => updateSetting.mutate(value)} />
      </View>
      <Message error={setting.error ?? updateSetting.error} />
      {!setting.data && (
        <Pressable accessibilityRole="button" disabled={generating || !list.data?.length}
          onPress={() => plan.mutate({ date: localDateKey(new Date()), jobId: randomUUID() })}
          style={({ pressed }) => [styles.generate, (pressed || generating || !list.data?.length) && styles.pressed]}>
          <MaterialIcons name="auto-awesome" size={19} color={colors.surface} />
          <Text style={styles.generateText}>{generating ? 'Generating plan…' : 'Generate Today'}</Text>
        </Pressable>
      )}
      {plan.data?.slots.map((slot) => <Body key={slot.mealSlot}>
        {slot.mealSlot} · {slot.status}{slot.reason ? ` · ${slot.reason}` : ''}
      </Body>)}
      <Message error={plan.error ?? quota.error} />
      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.heading}>Your staples</Text>
        {list.isPending && <Loading />}
        {list.data?.length === 0 && <Text style={styles.empty}>No staples yet. Search above to add foods you cook with often.</Text>}
        {list.data?.map((food) => (
          <View style={styles.staple} key={food.id}>
            <MaterialIcons name="inventory-2" size={22} color="#1E88E5" />
            <Text style={styles.stapleName}>{food.description}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${food.description}`}
              disabled={change.isPending} onPress={() => change.mutate({ action: 'remove', id: food.id })}
              style={styles.iconButton}>
              <MaterialIcons name="delete-outline" size={22} color={colors.error} />
            </Pressable>
          </View>
        ))}
      </View>
      <Action title="View recipes" variant="outline" onPress={() => router.navigate('/recipes')} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: 8 },
  heading: { color: colors.ink, fontSize: 14, fontWeight: '600' },
  search: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderColor: '#BBDEFB', borderWidth: 1, backgroundColor: '#F5F5F5' },
  iconButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  searchInput: { flex: 1, minHeight: 46, paddingRight: 12, color: colors.ink, fontSize: 14 },
  results: { borderRadius: 12, borderColor: '#BBDEFB', borderWidth: 1, backgroundColor: '#FAFAFA', overflow: 'hidden' },
  result: { minHeight: 48, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#E3F2FD' },
  resultName: { flex: 1, fontSize: 14, color: colors.ink },
  preference: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  generate: { minHeight: 46, borderRadius: 24, backgroundColor: '#1E88E5', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 14 },
  generateText: { color: colors.surface, fontSize: 14, fontWeight: '700' },
  pressed: { opacity: 0.55 },
  staple: { minHeight: 58, paddingLeft: 12, paddingRight: 4, backgroundColor: '#E3F2FD', borderRadius: 10, borderWidth: 1, borderColor: '#BBDEFB', flexDirection: 'row', alignItems: 'center', gap: 10 },
  stapleName: { flex: 1, color: '#1976D2', fontSize: 14, fontWeight: '600' },
  empty: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 6 },
});
