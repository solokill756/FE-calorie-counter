import { pickLabelPhoto } from '../photos';

const mockPickImage = jest.fn();
const mockManipulate = jest.fn();
const mockResize = jest.fn();
const mockRender = jest.fn();
const mockSave = jest.fn();
const mockDelete = jest.fn();
jest.mock('../../../lib/media-upload', () => ({ pickImage: (source: string) => mockPickImage(source) }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: {
    manipulate: (uri: string) => {
      mockManipulate(uri);
      return { resize: mockResize, renderAsync: mockRender };
    },
  },
}));
jest.mock('expo-file-system', () => ({
  Paths: { cache: { uri: 'file:///app/cache/' } },
  File: jest.fn((uri: string) => ({ delete: () => mockDelete(uri) })),
}));

const cached = 'file:///app/cache/picker/original.jpg';
const chosen = (width: number, height: number, uri = cached) => mockPickImage.mockResolvedValue({ uri, width, height });

beforeEach(() => {
  jest.clearAllMocks();
  mockSave.mockResolvedValue({ uri: 'file:///app/cache/small.jpg' });
  mockRender.mockResolvedValue({ saveAsync: mockSave });
});

test.each([
  [4000, 3000, { width: 1600 }],
  [3000, 4000, { height: 1600 }],
])('shrinks a photo of %i×%i by its longer side', async (width, height, size) => {
  chosen(width, height);
  await pickLabelPhoto('library');
  expect(mockResize.mock.calls).toEqual([[size]]);
});

test('keeps the size of a small photo and saves it as a JPEG', async () => {
  chosen(1200, 900);
  await expect(pickLabelPhoto('camera')).resolves.toEqual(
    { uri: 'file:///app/cache/small.jpg', name: 'label.jpg', type: 'image/jpeg' });
  expect(mockPickImage).toHaveBeenCalledWith('camera');
  expect(mockResize).not.toHaveBeenCalled();
  expect(mockSave).toHaveBeenCalledWith({ compress: 0.8, format: 'jpeg' });
});

test('gives null when the person chooses none', async () => {
  mockPickImage.mockResolvedValue(null);
  await expect(pickLabelPhoto('library')).resolves.toBeNull();
  expect(mockManipulate).not.toHaveBeenCalled();
  expect(mockDelete).not.toHaveBeenCalled();
});

test('deletes the copy the app made of the original', async () => {
  chosen(1200, 900);
  await pickLabelPhoto('library');
  expect(mockDelete.mock.calls).toEqual([[cached]]);
});

test('never deletes a file outside the cache folder', async () => {
  chosen(1200, 900, 'file:///storage/DCIM/mine.jpg');
  await pickLabelPhoto('library');
  expect(mockDelete).not.toHaveBeenCalled();
});

test('deletes the copy of the original when shrinking fails too', async () => {
  chosen(4000, 3000);
  mockRender.mockRejectedValue(new Error('no memory'));
  await expect(pickLabelPhoto('camera')).rejects.toThrow('no memory');
  expect(mockDelete.mock.calls).toEqual([[cached]]);
});
