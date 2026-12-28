import { isRunningInExpoGo } from 'expo';
import * as picker from 'expo-image-picker';
import type { ImagePickerAsset } from 'expo-image-picker';
import { createRecipeApi, type Detection } from '../features/recipes/api';
import type { ApiClient } from './api-client';
import { SLOW_ANSWER_MS, within } from './time-limit';

/** So that a screen can say this in its own language. */
export class CameraAccessError extends Error {
  constructor() {
    super('Camera access is required to take a photo.');
  }
}

export async function pickImage(source: 'camera' | 'library') {
  if (source === 'camera') {
    const permission = await picker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new CameraAccessError();
  }
  const options = {
    mediaTypes: ['images'] as ['images'],
    quality: 0.8,
    preferredAssetRepresentationMode: picker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  };
  const result = source === 'camera' ? await picker.launchCameraAsync(options)
    : await picker.launchImageLibraryAsync(options);
  return result.canceled ? null : result.assets[0];
}

type Destination = 'avatar-images' | 'ingredient-images' | 'recipe-images' | 'meal-images' | 'weight';

function photoFile(asset: ImagePickerAsset) {
  const extension = asset.fileName?.match(/\.(jpg|jpeg|png|webp|gif|heic|heif)$/i)?.[1]?.toLowerCase()
    ?? asset.mimeType?.split('/')[1]?.replace('jpeg', 'jpg') ?? 'jpg';
  return { uri: asset.uri, name: 'photo.' + extension, type: asset.mimeType ?? 'image/jpeg' };
}

function photoForm(asset: ImagePickerAsset) {
  const form = new FormData();
  form.append('file', asset.file ?? (photoFile(asset) as unknown as Blob));
  return form;
}

export async function uploadImage(
  api: ApiClient,
  asset: ImagePickerAsset,
  folder: Destination,
  ownerId: number,
  apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '',
  // Not loaded inside Expo Go, which has no native Firebase.
  loadStorage = () => import('@react-native-firebase/storage'),
) {
  if (isRunningInExpoGo()) {
    const { path } = await api.request<{ path: string }>(`api/photos/${folder}`, {
      method: 'POST',
      body: photoForm(asset),
      timeoutMs: SLOW_ANSWER_MS,
    });
    return apiUrl.replace(/\/+$/, '') + '/' + path;
  }

  const { getDownloadURL, getStorage, putFile, ref } = await loadStorage();
  const file = photoFile(asset);
  const object = ref(getStorage(), `${folder}/${ownerId}/${Date.now()}.${file.name.split('.').pop()}`);
  return within(SLOW_ANSWER_MS, async () => {
    await putFile(object, file.uri, { contentType: file.type });
    return getDownloadURL(object);
  });
}

export async function recognizePhoto(api: ApiClient, asset: ImagePickerAsset, ownerId: number) {
  if (isRunningInExpoGo()) {
    return api.request<{ ingredients: Detection[] }>('recipe-builder/vision/recognize-photo', {
      method: 'POST',
      body: photoForm(asset),
      timeoutMs: SLOW_ANSWER_MS,
    });
  }
  const url = await uploadImage(api, asset, 'ingredient-images', ownerId);
  return createRecipeApi(api).recognize(url);
}
