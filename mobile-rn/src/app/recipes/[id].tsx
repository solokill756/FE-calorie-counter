import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useQuery } from '@tanstack/react-query';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Card, colors, Loading, type MaterialIconName, Message, Screen, SectionTitle } from '../../components/ui';
import { useSession } from '../../features/account/session';
import { createRecipeApi, type Recipe } from '../../features/recipes/api';
import { formatDisplayNumber } from '../../lib/format-display-number';

export default function RecipeDetail() {
  const { api } = useSession();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const recipeId = Number(id);
  const valid = Number.isSafeInteger(recipeId) && recipeId > 0;
  const recipe = useQuery({
    queryKey: ['recipes', recipeId], enabled: valid,
    queryFn: () => createRecipeApi(api).detail(recipeId),
  });
  const item = recipe.data;
  const warnings = [...new Set([...(item?.warnings ?? []), ...(item?.safetyWarnings ?? []), ...(item?.generationWarnings ?? [])]
    .map((warning) => warning.trim()).filter(Boolean))];

  return (
    <Screen white padded>
      <Stack.Screen options={{ title: 'Recipe Detail', headerStyle: { backgroundColor: colors.surface } }} />
      {!valid && <Message error="Recipe not found." />}
      {valid && recipe.isPending && <Loading />}
      <Message error={recipe.error} retry={() => void recipe.refetch()} />
      {item && <>
        <View style={styles.hero}>
          {!!item.imageUrl && <Image source={{ uri: item.imageUrl }} style={styles.image} />}
          <View style={styles.heroContent}>
            <Text accessibilityRole="header" style={styles.name}>{item.name}</Text>
            {!!item.description && <Text style={styles.description}>{item.description}</Text>}
            <View style={styles.chips}>
              <MetaChip icon="people-outline" label={`${item.servings} servings`} />
              {item.prepMinutes > 0 && <MetaChip icon="timer" label={`Prep ${item.prepMinutes} min`} />}
              {item.cookMinutes > 0 && <MetaChip icon="soup-kitchen" label={`Cook ${item.cookMinutes} min`} />}
              {item.prepMinutes + item.cookMinutes > 0 &&
                <MetaChip icon="schedule" label={`Total ${item.prepMinutes + item.cookMinutes} min`} />}
              {!!item.difficulty && <MetaChip icon="local-fire-department" label={
                item.difficulty[0].toUpperCase() + item.difficulty.slice(1)
              } />}
            </View>
            {!!item.tags?.length && <View style={styles.chips}>
              {item.tags.map((tag, index) => <Text key={index} style={styles.tag}>{tag}</Text>)}
            </View>}
            {warnings.map((warning) => <Text key={warning} style={styles.warning}>{warning}</Text>)}
          </View>
        </View>
        <Card>
          <SectionTitle>Ingredients</SectionTitle>
          {item.ingredients.length === 0 && <Text style={styles.description}>No ingredients added.</Text>}
          {item.ingredients.map((ingredient, index) => (
            <View key={index} style={styles.ingredientRow}>
              <View style={styles.ingredientNumber}><Text style={styles.ingredientNumberText}>{index + 1}</Text></View>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{ingredient.name}</Text>
                <Text style={styles.description}>{formatDisplayNumber(ingredient.quantity)} {ingredient.unit}</Text>
              </View>
              {typeof ingredient.calories === 'number' && Number.isFinite(ingredient.calories) &&
                Number.isFinite(ingredient.quantity) && ingredient.quantity > 0 &&
                <Text style={styles.calories}>{Math.round(ingredient.calories * ingredient.quantity)} kcal</Text>}
            </View>
          ))}
        </Card>
        <RecipeNutrition nutrition={item.nutritionPerServing} />
        <Card>
          <SectionTitle>Steps</SectionTitle>
          {item.steps.length === 0 && <Text style={styles.description}>No steps added.</Text>}
          {item.steps.map((step, index) => (
            <View key={index} style={styles.stepRow}>
              <View style={styles.stepMarker}>
                <View style={styles.stepNumber}><Text style={styles.stepNumberText}>{index + 1}</Text></View>
                {index < item.steps.length - 1 && <View style={styles.stepLine} />}
              </View>
              <View style={styles.stepBox}>
                <Text style={styles.rowTitle}>{step.instruction}</Text>
                {!!step.duration && <View style={styles.chips}><MetaChip icon="timer" label={`${step.duration} min`} /></View>}
                {!!step.tips && <Text style={styles.description}>{step.tips}</Text>}
              </View>
            </View>
          ))}
        </Card>
      </>}
    </Screen>
  );
}

function MetaChip({ icon, label }: { icon: MaterialIconName; label: string }) {
  return (
    <View style={styles.metaChip}>
      <MaterialIcons name={icon} color={colors.action} size={15} />
      <Text style={styles.metaText}>{label}</Text>
    </View>
  );
}

function RecipeNutrition({ nutrition }: { nutrition: Recipe['nutritionPerServing'] }) {
  const nutrients = [
    { key: 'calories', label: 'Calories', unit: 'kcal', color: colors.action },
    { key: 'carbs', label: 'Carbs', unit: 'g', color: colors.secondary },
    { key: 'protein', label: 'Protein', unit: 'g', color: colors.tertiary },
    { key: 'fat', label: 'Fat', unit: 'g', color: '#9B5D14' },
  ] as const;
  const totals = nutrients.flatMap((nutrient) => {
    const total = nutrition?.[nutrient.key];
    return typeof total === 'number' && Number.isFinite(total) ? [{ ...nutrient, total }] : [];
  });
  if (!totals.length) return null;

  return (
    <Card>
      <SectionTitle>Nutrition per serving</SectionTitle>
      <View style={styles.chips}>
        {totals.map(({ key, label, total, unit, color }) => (
          <View key={key} style={styles.nutritionTile}>
            <Text style={[styles.nutritionValue, { color }]}>{total} {unit}</Text>
            <Text style={styles.description}>{label}</Text>
          </View>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, overflow: 'hidden', backgroundColor: colors.surface },
  image: { width: '100%', height: 180, backgroundColor: colors.track },
  heroContent: { padding: 14, gap: 10 },
  name: { color: colors.ink, fontSize: 22, fontWeight: '700' },
  description: { fontSize: 13, lineHeight: 18, color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 18, backgroundColor: colors.actionContainer, flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: { color: colors.action, fontSize: 12, fontWeight: '600' },
  tag: { color: colors.secondary, backgroundColor: colors.secondaryContainer, borderRadius: 18, paddingHorizontal: 10, paddingVertical: 6, fontSize: 12, fontWeight: '600' },
  warning: { color: colors.error, fontSize: 13, lineHeight: 18 },
  flex: { flex: 1 },
  rowTitle: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.ink },
  ingredientRow: { flexDirection: 'row', gap: 10 },
  ingredientNumber: { width: 28, height: 28, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.track },
  ingredientNumberText: { fontSize: 12, fontWeight: '700', color: colors.muted },
  calories: { color: colors.action, fontSize: 12, fontWeight: '700' },
  nutritionTile: { flexGrow: 1, minWidth: 75, borderRadius: 10, backgroundColor: colors.background, padding: 10, alignItems: 'center', gap: 4 },
  nutritionValue: { fontSize: 14, fontWeight: '700' },
  stepRow: { flexDirection: 'row', gap: 10 },
  stepMarker: { alignItems: 'center', width: 32 },
  stepNumber: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.action },
  stepNumberText: { fontWeight: '700', fontSize: 13, color: colors.surface },
  stepLine: { flex: 1, width: 2, backgroundColor: colors.line, marginTop: 6 },
  stepBox: { flex: 1, gap: 7, padding: 12, borderRadius: 12, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.line },
});
