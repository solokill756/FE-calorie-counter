import { createProfileApi } from '../../features/profile/api';
import { uploadImage } from '../media-upload';

jest.mock('expo', () => ({ ...jest.requireActual('expo'), isRunningInExpoGo: () => false }));
jest.mock('expo-image-picker', () => ({}));

const asset = { uri: 'file:///photo.jpg', width: 1, height: 1, mimeType: 'image/jpeg' };
const putFile = jest.fn();
const storage = { getStorage: jest.fn(), ref: jest.fn(), putFile, getDownloadURL: async () => 'https://test.invalid/1.jpg' };
const request = jest.fn(async () => ({}));
const save = () => createProfileApi({ request } as never)
  .updateProfileWithPhoto({ displayName: 'Lan' }, () =>
    uploadImage({ request } as never, asset, 'avatar-images', 7, '', async () => storage as never));

beforeEach(() => { jest.useFakeTimers(); request.mockClear(); });
afterEach(() => { jest.useRealTimers(); });

test('a photo that does not arrive in two minutes is given up, and the profile stays as it was', async () => {
  let arrive!: () => void;
  putFile.mockReturnValue(new Promise<void>((resolve) => { arrive = resolve; }));
  const settled = jest.fn();
  const saving = save();
  saving.catch(settled);
  await jest.advanceTimersByTimeAsync(119_999);
  expect(settled).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(1);
  await expect(saving).rejects.toMatchObject({ name: 'TypeError', message: 'Network request failed' });
  arrive();
  await jest.advanceTimersByTimeAsync(0);
  expect(request).not.toHaveBeenCalled();
});

test('a photo that arrives is saved with the profile', async () => {
  putFile.mockResolvedValue(undefined);
  await save();
  expect(request).toHaveBeenCalledWith('users/profile', {
    method: 'PATCH', body: { displayName: 'Lan', avatarUrl: 'https://test.invalid/1.jpg' },
  });
  expect(jest.getTimerCount()).toBe(0);
});
