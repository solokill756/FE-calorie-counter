import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, StyleSheet, View } from 'react-native';
import { Action, Body, Card, colors, IconAction, Loading, Message, Text } from '../../components/ui';
import { Columns, FormPage } from '../food/log-food-controls';
import type { LabelPhoto } from './api';
import { labelCopy, labelErrorText } from './copy';
import { useLabelLanguage } from './language';
import { forgetPhoto, pickLabelPhoto } from './photos';

export const MAX_PHOTOS = 3;

export function PhotoStep({ photos, change, newCode, reading, error, alreadyRead, onRead, onStop, onTypeIn }: {
  photos: LabelPhoto[]; change(photos: LabelPhoto[]): void;
  /** A barcode was scanned and nobody saved it yet. */ newCode: boolean;
  /** The AI is reading. */ reading: boolean;
  /** Already in the chosen language. */ error?: string;
  /** These very photos were read before. */ alreadyRead: boolean;
  onRead(): void; onStop(): void; onTypeIn(): void;
}) {
  const { language } = useLabelLanguage();
  const t = labelCopy[language].photos;
  const [picking, setPicking] = useState(false);
  const [pickError, setPickError] = useState<unknown>(null);
  // A second tap can come before the buttons are drawn as disabled.
  const busy = useRef(false);
  // Picking takes a while, in which a photo can be removed.
  const current = useRef(photos);
  useLayoutEffect(() => { current.current = photos; }, [photos]);
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => { gone.current = true; };
  }, []);

  useEffect(() => { if (reading) AccessibilityInfo.announceForAccessibility(t.reading); }, [reading, t]);

  async function pick(source: 'camera' | 'library') {
    if (busy.current) return;
    busy.current = true;
    setPicking(true);
    setPickError(null);
    try {
      const photo = await pickLabelPhoto(source);
      if (!photo) return;
      // By now the photos may be of another product.
      if (gone.current) forgetPhoto(photo.uri);
      else change([...current.current, photo]);
    } catch (failure) {
      setPickError(failure);
    } finally {
      busy.current = false;
      setPicking(false);
    }
  }

  function remove(uri: string) {
    forgetPhoto(uri);
    change(photos.filter((photo) => photo.uri !== uri));
  }

  const full = photos.length >= MAX_PHOTOS;
  const footer = reading ? <Action title={t.stop} variant="text" onPress={onStop} /> : <>
    <Message error={error} />
    {/* Not while a photo is on its way: it would be left out. */}
    <Action title={alreadyRead ? t.again : t.read} disabled={!photos.length || picking} onPress={onRead} />
    <Action title={t.typeIn} variant="text" onPress={onTypeIn} />
  </>;

  return <FormPage footer={footer}>
    {newCode && <Card tone="advice"><Body>{t.newCode}</Body></Card>}
    <Body>{t.what}</Body>
    <Text style={styles.notice}>{t.notice}</Text>
    {photos.length > 0 && <View style={styles.photos}>
      {photos.map((photo, index) => <View key={photo.uri} style={styles.photo}>
        <Image accessible accessibilityRole="image" accessibilityLabel={t.photo(index + 1)} source={{ uri: photo.uri }}
          style={styles.image} />
        <IconAction label={t.remove(index + 1)} icon="close" color={colors.muted} disabled={reading}
          onPress={() => remove(photo.uri)} />
      </View>)}
    </View>}
    <Columns>
      <Action title={t.take} icon="photo-camera" variant="soft" disabled={full || reading || picking}
        onPress={() => void pick('camera')} />
      <Action title={t.choose} icon="photo-library" variant="soft" disabled={full || reading || picking}
        onPress={() => void pick('library')} />
    </Columns>
    {reading && <>
      <Loading label={t.reading} />
      <Text accessible={false} style={styles.reading}>{t.reading}</Text>
    </>}
    <Message error={pickError} text={pickError ? labelErrorText(language, pickError, 'read') : undefined} />
  </FormPage>;
}

const styles = StyleSheet.create({
  notice: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  photo: { alignItems: 'center' },
  image: { width: 92, height: 122, borderRadius: 16, backgroundColor: colors.surface },
  reading: { textAlign: 'center', fontSize: 15, lineHeight: 21 },
});
