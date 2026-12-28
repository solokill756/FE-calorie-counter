import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';
import { pickImage } from '../../lib/media-upload';
import type { LabelPhoto } from './api';

const LONGEST_SIDE = 1600;

/** Removes the copy the app made for itself. Never a photo of the person, which lies elsewhere. */
export function forgetPhoto(uri: string) {
  if (Platform.OS === 'web') return;
  try {
    if (uri.startsWith(Paths.cache.uri)) new File(uri).delete();
  } catch {
    // The phone clears the folder itself when it needs the room.
  }
}

/** A photo of a label, small enough to send three of them. `null` when the person chose none. */
export async function pickLabelPhoto(source: 'camera' | 'library'): Promise<LabelPhoto | null> {
  const asset = await pickImage(source);
  if (!asset) return null;
  const { uri, width, height } = asset;
  const image = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > LONGEST_SIDE) image.resize(width >= height ? { width: LONGEST_SIDE } : { height: LONGEST_SIDE });
  try {
    const small = await (await image.renderAsync()).saveAsync({ compress: 0.8, format: SaveFormat.JPEG });
    const photo = { uri: small.uri, name: 'label.jpg', type: 'image/jpeg' };
    return Platform.OS === 'web' ? { ...photo, file: await (await fetch(small.uri)).blob() } : photo;
  } finally {
    forgetPhoto(uri);
  }
}
