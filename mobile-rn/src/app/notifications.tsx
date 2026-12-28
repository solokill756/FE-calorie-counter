import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { router, Stack } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Action, colors, Loading, Message } from '../components/ui';
import { useSession } from '../features/account/session';
import { createNotificationsApi } from '../features/notifications/api';

export default function NotificationsScreen() {
  const { api, restore } = useSession();
  const client = useQueryClient();
  const service = createNotificationsApi(api);
  const notices = useInfiniteQuery({
    queryKey: ['notifications', 'list'],
    initialPageParam: undefined as number | undefined,
    queryFn: ({ pageParam }) => service.list(pageParam),
    getNextPageParam: (last) => last.hasMore ? last.items.at(-1)?.id : undefined,
  });
  const read = useMutation({
    mutationFn: async ({ id, unread }: { id: number; unread: boolean; type: string }) => {
      if (unread) await service.markRead(id);
    },
    onSuccess: async (_, { type }) => {
      await client.invalidateQueries({ queryKey: ['notifications'] });
      if (type === 'threshold_adjusted') {
        await restore();
        router.push('/nutrition');
      }
    },
  });
  const rows = notices.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <>
      <Stack.Screen options={{ headerStyle: { backgroundColor: colors.surface }, headerTitleAlign: 'left' }} />
      <FlatList
        style={styles.screen}
        data={rows}
        keyExtractor={(item) => String(item.id)}
        refreshing={notices.isRefetching && !notices.isFetchingNextPage}
        onRefresh={() => void notices.refetch()}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={notices.error || read.error ? (
          <View style={styles.footer}>
            <Message error={notices.error ?? read.error} retry={() => void notices.refetch()} />
          </View>
        ) : null}
        ListEmptyComponent={notices.isPending ? <Loading /> : notices.isSuccess ? (
          <Text style={styles.empty}>No notifications yet</Text>
        ) : null}
        ListFooterComponent={notices.hasNextPage ? (
          <View style={styles.footer}>
            <Action title="Load more" variant="text" disabled={notices.isFetchingNextPage}
              onPress={() => void notices.fetchNextPage()} />
          </View>
        ) : null}
        renderItem={({ item }) => {
          const unread = !item.readAt;
          const opensNutrition = item.type === 'threshold_adjusted';
          return (
            <Pressable
              accessibilityRole={unread || opensNutrition ? 'button' : undefined}
              accessibilityHint={opensNutrition ? 'Open nutrition' : unread ? 'Mark as read' : undefined}
              disabled={read.isPending || (!unread && !opensNutrition)}
              onPress={() => read.mutate({ id: item.id, unread, type: item.type })}
              style={({ pressed }) => [styles.row, unread && styles.unread, pressed && styles.pressed]}
            >
              <View style={styles.content}>
                <Text style={[styles.title, unread && styles.unreadTitle]}>{item.title}</Text>
                <Text style={styles.body}>{item.body}</Text>
              </View>
              <Text style={styles.timestamp}>
                {new Date(item.createdAt).toLocaleString(undefined, {
                  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
                })}
              </Text>
            </Pressable>
          );
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  row: { paddingHorizontal: 16, paddingVertical: 12, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12 },
  unread: { backgroundColor: '#EFF7FD' },
  unreadTitle: { fontWeight: '600' },
  pressed: { opacity: 0.7 },
  content: { flex: 1, gap: 3 },
  title: { color: colors.ink, fontSize: 16 },
  body: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  timestamp: { color: colors.muted, fontSize: 12, maxWidth: '34%', textAlign: 'right' },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  empty: { color: colors.ink, textAlign: 'center', marginTop: 120, fontSize: 14 },
  footer: { padding: 16 },
});
