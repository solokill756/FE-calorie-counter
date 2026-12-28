import { render, screen } from '@testing-library/react-native';
import { PixelRatio, StyleSheet } from 'react-native';
import { AppFont } from '../font';
import { colors, Field, Text, TextInput } from '../ui';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);

const styleOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);

test.each([
  [undefined, '400Regular'], ['normal', '400Regular'], ['300', '400Regular'], ['500', '500Medium'], ['600', '600SemiBold'],
  ['700', '700Bold'], ['bold', '700Bold'], ['800', '700Bold'], [600, '600SemiBold'],
] as const)('writes weight %s with the file made for it', (fontWeight, file) => {
  render(<AppFont value><Text style={{ fontWeight }}>Phở</Text></AppFont>);
  expect(styleOf('Phở').fontFamily).toBe('BeVietnamPro_' + file);
  // A weight on top would thicken it again on Android.
  expect(styleOf('Phở').fontWeight).toBeUndefined();
});

test('leaves the font of the phone and its weight alone without the font of the app', () => {
  render(<Text style={{ fontWeight: '600' }}>食塩</Text>);
  expect(styleOf('食塩')).toMatchObject({ fontWeight: '600' });
  expect(styleOf('食塩').fontFamily).toBeUndefined();
});

test('a text inside a text keeps the font and the colour around it, unless it has its own weight', () => {
  render(<AppFont value>
    <Text style={{ fontWeight: '600' }}>702 <Text style={{ fontSize: 14 }}>kcal</Text><Text style={{ fontWeight: '400' }}>/ngày</Text></Text>
  </AppFont>);
  expect(styleOf('kcal')).toEqual({ fontSize: 14 });
  expect(styleOf('/ngày')).toEqual({ fontFamily: 'BeVietnamPro_400Regular' });
});

test('text fields follow the same rule', () => {
  render(<AppFont value><TextInput accessibilityLabel="a" style={{ fontWeight: '600' }} /><Field label="b" /></AppFont>);
  expect(StyleSheet.flatten(screen.getAllByLabelText('a')[0].props.style)).toEqual({ color: colors.ink, fontFamily: 'BeVietnamPro_600SemiBold' });
  expect(StyleSheet.flatten(screen.getAllByLabelText('b')[0].props.style)).toMatchObject({ fontFamily: 'BeVietnamPro_400Regular' });
});

test('makes room for the marks above a capital without moving anything', () => {
  jest.spyOn(PixelRatio, 'getFontScale').mockReturnValue(1);
  render(<AppFont value>
    <Text style={{ fontSize: 100, lineHeight: 135, paddingVertical: 10, marginTop: 4 }}>Ốc</Text>
    <Text style={{ fontSize: 100, lineHeight: 160 }}>Ếch</Text>
  </AppFont>);
  const { paddingTop, marginTop, paddingVertical } = styleOf('Ốc');
  // The highest mark is 116 above the baseline; centred in the line there is 104.25.
  expect(paddingTop).toBe(22);
  expect(marginTop).toBe(-8);
  expect(paddingVertical).toBe(10);
  expect(styleOf('Ếch').paddingTop).toBeUndefined();
  jest.restoreAllMocks();
});
