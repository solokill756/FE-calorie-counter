import { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type DimensionValue } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, IconAction } from '../../components/ui';
import { todayCopy } from '../diary/today-copy';
import { labelCopy } from './copy';
import { useLabelLanguage } from './language';

/** Small print can only be compared when it is large: a tap opens the photo at three times the width of the screen. */
export function LabelPhotoView({ uri, number, width }: { uri: string; number: number; width: DimensionValue }) {
  const { language } = useLabelLanguage();
  const t = labelCopy[language];
  const screen = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const [ratio, setRatio] = useState(3 / 4);
  const large = screen.width * 3;
  return <>
    <Pressable accessibilityRole="imagebutton" accessibilityLabel={t.photos.photo(number)} accessibilityHint={t.check.enlarge}
      onPress={() => setOpen(true)} style={{ width }}>
      <Image source={{ uri }} resizeMode="contain" style={styles.small}
        onLoad={({ nativeEvent: { source } }) => { if (source?.width && source.height) setRatio(source.width / source.height); }} />
    </Pressable>
    {open && <Modal animationType="fade" onRequestClose={() => setOpen(false)}>
      <SafeAreaView style={styles.page} accessibilityViewIsModal>
        <View style={styles.close}>
          <IconAction label={todayCopy[language].close} icon="close" color={colors.ink} onPress={() => setOpen(false)} />
        </View>
        <ScrollView>
          <ScrollView horizontal>
            <Image accessible accessibilityRole="image" accessibilityLabel={t.photos.photo(number)} source={{ uri }}
              style={{ width: large, height: large / ratio }} />
          </ScrollView>
        </ScrollView>
      </SafeAreaView>
    </Modal>}
  </>;
}

const styles = StyleSheet.create({
  small: { width: '100%', height: 260 },
  page: { flex: 1, backgroundColor: colors.background },
  close: { alignItems: 'flex-end', paddingHorizontal: 8 },
});
