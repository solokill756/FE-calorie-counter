import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { resetLanguageForTests } from '../../features/labels/language';
import { Bar, BarChart, FigureTile, Ring, TileRow } from '../figures';
import { colors, Text } from '../ui';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);

const hidden = { includeHiddenElements: true };
const styleOf = (item: { props: { style?: StyleProp<ViewStyle> } }) => StyleSheet.flatten(item.props.style);

beforeEach(async () => {
  await AsyncStorage.clear();
  await AsyncStorage.setItem('label-language', 'vi');
  resetLanguageForTests();
});
afterEach(() => { jest.restoreAllMocks(); });

async function show(element: React.ReactElement) {
  render(element);
  await act(async () => undefined);
}

const cases: [string, number | undefined, number | undefined, number][] = [
  ['no value', undefined, 100, 0], ['no max', 50, undefined, 0], ['a max of 0', 50, 0, 0], ['nothing eaten', 0, 100, 0], ['less than nothing', -20, 100, 0],
  ['a number that is none', NaN, 100, 0], ['half', 50, 100, 0.5], ['exactly full', 100, 100, 1], ['200 %', 200, 100, 1],
];

test.each(cases)('a bar with %s', (_, value, max, share) => {
  render(<Bar value={value} max={max} color={colors.protein} />);
  const fill = screen.queryByTestId('bar-fill', hidden);
  if (share) expect(styleOf(fill!)).toMatchObject({ width: `${share * 100}%`, backgroundColor: colors.protein });
  else expect(fill).toBeNull();
  // Decoration: the figures beside it say the same.
  expect(screen.queryByTestId('bar-fill')).toBeNull();
});

test.each(cases)('a ring with %s', (_, value, max, share) => {
  render(<Ring value={value} max={max} color={colors.action} size={148}><Text>1.030</Text></Ring>);
  const arc = screen.queryByTestId('ring-fill', hidden);
  if (share) {
    const [drawn, around] = arc!.props.strokeDasharray.map(Number);
    expect(drawn / around).toBeCloseTo(share);
  } else expect(arc).toBeNull();
  expect(screen.queryByTestId('ring-fill')).toBeNull();
  expect(screen.getByText('1.030')).toBeOnTheScreen();
});

test('a tile is read as one sentence, with a missing figure in words', async () => {
  await show(<TileRow>
    <FigureTile label="Muối" value="9,8 g" note="mỗi ngày, ít nhất" tone="salt" />
    <FigureTile label="Năng lượng" value="—" />
  </TileRow>);
  expect(screen.getByLabelText('Muối, 9,8 g, mỗi ngày, ít nhất')).toHaveStyle({ backgroundColor: colors.saltTile });
  // Small letters in the colour of salt would be too weak on it.
  for (const text of ['Muối', 'mỗi ngày, ít nhất']) expect(screen.getByText(text)).toHaveStyle({ color: colors.ink });
  expect(screen.getByLabelText('Năng lượng, chưa biết')).toHaveStyle({ backgroundColor: colors.surface });
});

test('tiles get wider with the text, so that two no longer fit beside each other', async () => {
  const basis = () => styleOf(screen.getByLabelText('A, 1')).flexBasis as number;
  phone(1);
  await show(<FigureTile label="A" value="1" />);
  // A phone 320 wide has 288 between the margins, with 12 between two tiles.
  expect(2 * basis() + 12).toBeLessThanOrEqual(288);
  phone(2);
  screen.rerender(<FigureTile label="A" value="1" />);
  expect(2 * basis() + 12).toBeGreaterThan(390 - 32);
});

/** The phone of the tests is 750 wide, with text twice as large as usual. */
function phone(fontScale: number, width = 320) {
  jest.spyOn(jest.requireActual<typeof import('react-native')>('react-native'), 'useWindowDimensions').mockReturnValue({ width, height: 640, scale: 2, fontScale });
}

const week = [['T2', 'thứ Hai', 12.4], ['T3', 'thứ Ba', 6.9], ['T4', 'thứ Tư', null], ['T5', 'thứ Năm', 7.5]] as const;
const days = week.map(([label, spoken, value]) => ({ label, spoken, value }));
const format = (value: number) => value.toFixed(1).replace('.', ',');

test('the days show their figures and a line at the limit, and what is over it stands out', async () => {
  await show(<BarChart days={days} limit={7.5} limitLabel="mức nên dưới 7,5" format={format} over="salt" />);
  const chart = screen.getByRole('image', {
    name: 'thứ Hai: 12,4, vượt mức. thứ Ba: 6,9. thứ Tư: chưa biết. thứ Năm: 7,5. mức nên dưới 7,5',
  });
  for (const text of ['T2', '12,4', 'T3', '6,9', 'T4', '—', 'mức nên dưới 7,5']) expect(within(chart).getByText(text)).toBeOnTheScreen();
  const bars = within(chart).getAllByTestId('day-bar');
  expect(bars.map((bar) => styleOf(bar).backgroundColor)).toEqual([colors.salt, colors.action, colors.action]);
  expect(within(chart).getByText('12,4')).toHaveStyle({ color: colors.saltText });
  // The bar at the limit ends at the line.
  expect(styleOf(bars[2]).height).toBeCloseTo(styleOf(within(chart).getByTestId('limit-line')).bottom as number);
});

test('over the calorie target nothing changes colour, but it is still said', async () => {
  await show(<BarChart days={[{ label: 'T2', spoken: 'thứ Hai', value: 2100 }]} limit={1732} format={String} over="none" />);
  expect(screen.getByRole('image', { name: 'thứ Hai: 2100, vượt mức' })).toBeOnTheScreen();
  expect(styleOf(screen.getByTestId('day-bar')).backgroundColor).toBe(colors.action);
});

test('a week without any figure, and a chart without a limit', async () => {
  await show(<BarChart days={days.map((day) => ({ ...day, value: null }))} limit={7.5} format={format} over="salt" />);
  expect(screen.getAllByText('—')).toHaveLength(4);
  expect(screen.queryByTestId('day-bar')).toBeNull();
  expect(screen.getByTestId('limit-line')).toBeOnTheScreen();

  screen.rerender(<BarChart days={days} format={format} over="salt" />);
  expect(screen.queryByTestId('limit-line')).toBeNull();
  expect(screen.getAllByTestId('day-bar').map((bar) => styleOf(bar).backgroundColor)).toEqual(Array(3).fill(colors.action));
});

const energy = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((label) => ({ label, spoken: label, value: 1656 }));
const thousands = () => '1.656';

test('seven days with four digits stand side by side on a narrow phone, and below each other in large text', async () => {
  phone(1);
  await show(<BarChart days={energy} format={thousands} over="none" />);
  expect(styleOf(screen.getAllByTestId('day-bar')[0])).toMatchObject({ width: 16 });
  // Four digits and a point are about three times as wide as the text is high; a day has 36.
  expect(StyleSheet.flatten(screen.getAllByText('1.656')[0].props.style).fontSize! * 3.05).toBeLessThan(35);

  phone(2);
  screen.rerender(<BarChart days={energy} format={thousands} over="none" />);
  expect(styleOf(screen.getAllByTestId('day-bar')[0])).toMatchObject({ height: 12 });
  expect(screen.getAllByText('1.656')).toHaveLength(7);

  // On a tablet the same text has room.
  fireEvent(screen.getByRole('image'), 'layout', { nativeEvent: { layout: { width: 800 } } });
  expect(styleOf(screen.getAllByTestId('day-bar')[0])).toMatchObject({ width: 16 });
});
