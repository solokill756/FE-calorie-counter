import { appleToken, googleToken } from '../../features/account/social';
import { launchCameraAsync, launchImageLibraryAsync, requestCameraPermissionsAsync } from 'expo-image-picker';
import { pickImage, recognizePhoto, uploadImage } from '../media-upload';

jest.mock('expo', () => ({ ...jest.requireActual('expo'), isRunningInExpoGo: () => true }));
jest.mock('@react-native-firebase/auth', () => {
  throw new Error('Firebase Auth native module loaded in Expo Go');
});
jest.mock('@react-native-firebase/storage', () => {
  throw new Error('Firebase Storage native module loaded in Expo Go');
});
jest.mock('@react-native-google-signin/google-signin', () => {
  throw new Error('Google Sign-In native module loaded in Expo Go');
});
jest.mock('expo-image-picker', () => ({
  UIImagePickerPreferredAssetRepresentationMode: { Compatible: 'compatible' },
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

test('blocks native social sign-in inside Expo Go before loading native modules', async () => {
  await expect(googleToken()).rejects.toThrow('Use email to sign in inside Expo Go.');
  await expect(appleToken()).rejects.toThrow('Use email to sign in inside Expo Go.');
});

const asset = { uri: 'file:///photo.jpg', width: 1, height: 1, mimeType: 'image/jpeg' };

test('opens camera and gallery inside Expo Go', async () => {
  jest.mocked(requestCameraPermissionsAsync).mockResolvedValue({ granted: true } as never);
  jest.mocked(launchCameraAsync).mockResolvedValue({ canceled: false, assets: [asset] });
  jest.mocked(launchImageLibraryAsync).mockResolvedValue({ canceled: false, assets: [asset] });

  await expect(pickImage('camera')).resolves.toBe(asset);
  await expect(pickImage('library')).resolves.toBe(asset);
  expect(requestCameraPermissionsAsync).toHaveBeenCalledTimes(1);
});

test('uploads an avatar to the backend using multipart instead of native storage', async () => {
  const request = jest.fn().mockResolvedValue({ path: 'api/photos/123.jpg' });
  await expect(uploadImage({ request }, asset, 'avatar-images', 1, 'http://100.64.135.10:8088/'))
    .resolves.toBe('http://100.64.135.10:8088/api/photos/123.jpg');
  expect(request).toHaveBeenCalledWith('api/photos/avatar-images', {
    method: 'POST', body: expect.any(FormData), timeoutMs: 120_000,
  });
});

test('sends a recipe photo directly to the recognition API', async () => {
  const request = jest.fn().mockResolvedValue({ ingredients: [] });
  await expect(recognizePhoto({ request }, asset, 1)).resolves.toEqual({ ingredients: [] });
  expect(request).toHaveBeenCalledWith('recipe-builder/vision/recognize-photo', {
    method: 'POST', body: expect.any(FormData), timeoutMs: 120_000,
  });
});
