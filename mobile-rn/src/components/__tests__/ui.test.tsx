import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { resetLanguageForTests } from '../../features/labels/language';
import { ApiError } from '../../lib/api-client';
import { Action, Card, ChoiceTabs, colors, Field, Loading, Message, PickRow, Screen, Sheet, Text, TextInput } from '../ui';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);

let warn: jest.SpyInstance;
beforeEach(async () => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  warn.mockClear();
  await AsyncStorage.clear();
  resetLanguageForTests();
});

async function show(language: string, element: React.ReactElement) {
  await AsyncStorage.setItem('label-language', language);
  render(element);
  // Lets the saved language load.
  await act(async () => undefined);
}

it.each([
  ['vi', new TypeError('Network request failed'), 'Không kết nối được. Kiểm tra mạng rồi thử lại.'],
  ['ja', new TypeError('Network request failed'), '接続できません。ネットワークを確認して、もう一度お試しください。'],
  ['en', new TypeError('Network request failed'), 'Could not connect. Check your network and try again.'],
  ['vi', new ApiError(429, 'Too Many Requests'), 'Bạn đã thử quá nhiều lần. Hãy đợi một lúc rồi thử lại.'],
  ['ja', new ApiError(429, 'Too Many Requests'), '試行回数が多すぎます。しばらく待ってから、もう一度お試しください。'],
  ['vi', new ApiError(500, 'Internal server error'), 'Có lỗi xảy ra. Hãy thử lại.'],
  ['ja', new Error('Something in a library broke'), 'エラーが発生しました。もう一度お試しください。'],
  ['en', new ApiError(400, 'email must be an email'), 'Something went wrong. Please try again.'],
])('says in %s what is behind %s', async (language, error, sentence) => {
  await show(language, <Message error={error} />);
  expect(screen.getByRole('alert')).toHaveTextContent(sentence, { exact: true });
});

it('shows a sentence of the screen as it is, and nothing without an error', async () => {
  await show('ja', <><Message error="体重を入力してください。" /><Message error={null} /></>);
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.getByText('体重を入力してください。')).toBeOnTheScreen();
});

it('tells a developer, and nobody else, what is behind the sentence', async () => {
  const error = new Error('Set EXPO_PUBLIC_API_URL to connect.');
  await show('en', <><Message error={error} text="Could not log in." /><Message error="A sentence" /></>);
  expect(screen.getByText('Could not log in.')).toBeOnTheScreen();
  expect(warn.mock.calls).toEqual([[error]]);

  warn.mockClear();
  const scope = globalThis as unknown as { __DEV__: boolean };
  scope.__DEV__ = false;
  try {
    render(<Message error={new Error('private')} />);
    expect(warn).not.toHaveBeenCalled();
  } finally {
    scope.__DEV__ = true;
  }
});

it.each([['vi', 'Thử lại', 'Đang tải'], ['ja', 'もう一度試す', '読み込み中'], ['en', 'Try again', 'Loading']])(
  'names retry and loading in %s', async (language, retry, loading) => {
    await show(language, <><Message error="!" retry={jest.fn()} /><Loading /></>);
    expect(screen.getByRole('button', { name: retry })).toBeOnTheScreen();
    expect(screen.getByLabelText(loading)).toBeOnTheScreen();
  });

const styleOf = (item: { props: { style?: StyleProp<ViewStyle> } }) => StyleSheet.flatten(item.props.style);

it.each([
  ['filled', colors.action, colors.onAction], ['soft', colors.control, colors.ink],
  ['text', 'transparent', colors.action], ['danger', 'transparent', colors.error],
] as const)('draws a %s button without a frame', (variant, backgroundColor, color) => {
  render(<Action title="Lưu" variant={variant} onPress={jest.fn()} />);
  expect(styleOf(screen.getByRole('button'))).toMatchObject({ backgroundColor, minHeight: 52 });
  expect(styleOf(screen.getByRole('button')).borderWidth).toBeUndefined();
  expect(screen.getByText('Lưu')).toHaveStyle({ color });
});

it('shows which row is picked, and tells it', () => {
  const pick = jest.fn();
  render(<>
    <PickRow label="Giảm cân" detail="0,5 kg mỗi tuần" selected onPress={jest.fn()} />
    <PickRow label="Giữ cân" selected={false} onPress={pick} />
    <PickRow label="Sữa" role="checkbox" selected onPress={jest.fn()} />
  </>);
  expect(screen.getByRole('radio', { name: 'Giảm cân, 0,5 kg mỗi tuần', checked: true })).toHaveStyle({ backgroundColor: colors.action });
  expect(screen.getByText('0,5 kg mỗi tuần')).toHaveStyle({ color: colors.onAction });
  expect(screen.getByRole('checkbox', { name: 'Sữa', checked: true })).toBeOnTheScreen();
  const other = screen.getByRole('radio', { name: 'Giữ cân', checked: false });
  expect(other).toHaveStyle({ backgroundColor: colors.surface });
  fireEvent.press(other);
  expect(pick).toHaveBeenCalledTimes(1);
});

it('takes no answer while it is disabled, and says so', () => {
  const answer = jest.fn();
  render(<Card>
    <ChoiceTabs options={['Ngày', 'Tuần']} value="Ngày" onChange={answer} disabled />
    <PickRow label="Giảm cân" selected onPress={answer} disabled />
    <PickRow label="Giữ cân" detail="như bây giờ" selected={false} onPress={answer} disabled />
  </Card>);
  const parts = [
    screen.getByRole('tab', { name: 'Ngày', selected: true, disabled: true }),
    screen.getByRole('tab', { name: 'Tuần', selected: false, disabled: true }),
    screen.getByRole('radio', { name: 'Giảm cân', checked: true, disabled: true }),
    screen.getByRole('radio', { name: 'Giữ cân, như bây giờ', checked: false, disabled: true }),
  ];
  for (const part of parts) {
    fireEvent.press(part);
    expect(part).toHaveStyle({ opacity: 0.65 });
  }
  expect(answer).not.toHaveBeenCalled();
  expect(screen.getByText('như bây giờ')).toHaveStyle({ color: colors.ink });
});

it.each([['ios', colors.action], ['android', undefined]] as const)('a bare text field can be read on %s', (os, selection) => {
  const system = jest.replaceProperty(Platform, 'OS', os);
  render(<TextInput accessibilityLabel="Tên" />);
  expect(screen.getByLabelText('Tên')).toHaveStyle({ color: colors.ink });
  // On Android it would also colour the marked text, which `cursorColor` leaves alone.
  expect(screen.getByLabelText('Tên').props.selectionColor).toBe(selection);
  system.restore();
});

it('keeps pills and rows apart from the card or sheet they are on', () => {
  const parts = <>
    <ChoiceTabs options={['Ngày', 'Tuần']} value="Ngày" onChange={jest.fn()} />
    <PickRow label="Giữ cân" selected={false} onPress={jest.fn()} />
  </>;
  render(parts);
  const others = () => [screen.getByRole('tab', { name: 'Tuần' }), screen.getByRole('radio')].map((item) => styleOf(item).backgroundColor);
  expect(others()).toEqual([colors.surface, colors.surface]);
  expect(screen.getByRole('tab', { selected: true })).toHaveStyle({ backgroundColor: colors.action });
  screen.rerender(<Card>{parts}</Card>);
  expect(others()).toEqual([colors.control, colors.control]);
  screen.rerender(<Sheet onClose={jest.fn()} closeLabel="Đóng">{parts}</Sheet>);
  expect(others()).toEqual([colors.control, colors.control]);
});

it('shows the hint under a field and says it with the field', () => {
  render(<Field label="Tên" hint="Không bắt buộc" />);
  expect(screen.getByText('Không bắt buộc')).toHaveStyle({ color: colors.muted });
  const input = screen.getByLabelText('Tên');
  expect(input.props.accessibilityHint).toBe('Không bắt buộc');
  expect(input).toHaveStyle({ borderColor: colors.inputBorder, borderWidth: 1 });
  fireEvent(input, 'focus');
  expect(input).toHaveStyle({ borderColor: colors.action, borderWidth: 2 });
});

it('closes the sheet by what is behind it and by the back button, but not while it may not close', () => {
  const close = jest.fn();
  const sheet = (closable?: boolean) => <Sheet onClose={close} closeLabel="Đóng" closable={closable}><Text>nội dung</Text></Sheet>;
  render(sheet());
  fireEvent.press(screen.getByText('nội dung'));
  expect(close).not.toHaveBeenCalled();
  fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
  act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
  expect(close).toHaveBeenCalledTimes(2);

  screen.rerender(sheet(false));
  expect(screen.getByRole('button', { name: 'Đóng' })).toBeDisabled();
  fireEvent.press(screen.getByRole('button', { name: 'Đóng' }));
  act(() => screen.UNSAFE_getByType(Modal).props.onRequestClose());
  expect(close).toHaveBeenCalledTimes(2);
});

it('gives a card the background of what it holds', () => {
  render(<><Card><Text>a</Text></Card><Card tone="advice"><Text>b</Text></Card></>);
  const cards = screen.toJSON() as unknown as { props: { style: StyleProp<ViewStyle> } }[];
  expect(cards.map((card) => styleOf(card))).toMatchObject([{ backgroundColor: colors.surface }, { backgroundColor: colors.advice }]);
});

describe.each([['android'], ['ios']] as const)('above the keyboard on %s', (os) => {
  let system: jest.ReplaceProperty<typeof Platform.OS>;
  beforeEach(() => { system = jest.replaceProperty(Platform, 'OS', os); });
  afterEach(() => { system.restore(); });

  it('lifts a sheet', () => {
    render(<Sheet onClose={jest.fn()} closeLabel="Đóng"><Text>nội dung</Text></Sheet>);
    expect(screen.UNSAFE_getByType(KeyboardAvoidingView).props.behavior).toBe('padding');
  });

  it('makes room in a screen once: around it on Android, by the scroll view itself on an iPhone', () => {
    render(<Screen><Text>nội dung</Text></Screen>);
    expect(screen.UNSAFE_getByType(KeyboardAvoidingView).props).toMatchObject({ behavior: 'padding', enabled: os === 'android' });
    // Does nothing on Android.
    expect(screen.UNSAFE_getByType(ScrollView).props.automaticallyAdjustKeyboardInsets).toBe(true);
  });
});
