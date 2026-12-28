import { readFileSync } from 'fs';
import { join } from 'path';
import config from '../../../app.config';

const root = join(__dirname, '../../..');

// The phone shows these before the app can: the texts are built into it.
test('asks for the camera and the photos in the three languages', () => {
  const files = config.locales as Record<string, string>;
  expect(Object.keys(files).sort()).toEqual(['en', 'ja', 'vi']);
  const texts = Object.values(files).map((file) => JSON.parse(readFileSync(join(root, file), 'utf8')));
  for (const text of texts) {
    // Under "ios" only: anything else also lands in the texts of the Android app.
    expect(Object.keys(text)).toEqual(['ios']);
    expect(Object.keys(text.ios).sort()).toEqual(['NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription']);
    // A quote would end the text early in the file that is made of it.
    for (const sentence of Object.values(text.ios)) expect(sentence).toMatch(/^[^"\\]+$/);
  }
  expect(new Set(texts.map(({ ios }) => ios.NSCameraUsageDescription)).size).toBe(3);
  const named = { en: [/food labels/, /barcodes/], vi: [/nhãn thực phẩm/, /mã vạch/], ja: [/食品ラベル/, /バーコード/] };
  for (const [language, [labels, barcodes]] of Object.entries(named)) {
    const { ios } = JSON.parse(readFileSync(join(root, files[language]), 'utf8'));
    expect(ios.NSCameraUsageDescription).toMatch(labels);
    expect(ios.NSCameraUsageDescription).toMatch(barcodes);
    expect(ios.NSPhotoLibraryUsageDescription).toMatch(labels);
  }
  expect(config.ios?.infoPlist).toMatchObject({ CFBundleAllowMixedLocalizations: true, CFBundleDevelopmentRegion: 'en' });
});

// Neither the camera nor the photos of this app record sound.
test('asks for no microphone', () => {
  expect(config.plugins).toEqual(expect.arrayContaining([
    ['expo-camera', { microphonePermission: false, recordAudioAndroid: false }],
    ['expo-image-picker', { microphonePermission: false }],
  ]));
  expect(config.ios?.infoPlist).not.toHaveProperty('NSMicrophoneUsageDescription');
});
