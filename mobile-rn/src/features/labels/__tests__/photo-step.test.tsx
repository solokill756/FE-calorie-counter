import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { CameraAccessError } from '../../../lib/media-upload';
import type { LabelPhoto } from '../api';
import { labelCopy } from '../copy';
import { resetLanguageForTests, type LabelLanguage } from '../language';
import { MAX_PHOTOS, PhotoStep } from '../photo-step';

const mockPick = jest.fn();
const mockForget = jest.fn();
jest.mock('../photos', () => ({
  pickLabelPhoto: (source: string) => mockPick(source),
  forgetPhoto: (uri: string) => mockForget(uri),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../account/session', () => ({ useSession: () => ({}) }));

const t = labelCopy.en.photos;
const photo = (name: string): LabelPhoto => ({ uri: `file:///cache/${name}.jpg`, name: 'label.jpg', type: 'image/jpeg' });
const onRead = jest.fn();
const onStop = jest.fn();
const onTypeIn = jest.fn();

type Node = { type: unknown; props: { accessibilityLabel?: string }; children: unknown[] };
type Props = Partial<Omit<Parameters<typeof PhotoStep>[0], 'photos' | 'change'>> & { start?: LabelPhoto[] };

function Flow({ start = [], ...props }: Props) {
  const [photos, change] = useState(start);
  return <PhotoStep photos={photos} change={change} newCode={false} reading={false} alreadyRead={false}
    onRead={onRead} onStop={onStop} onTypeIn={onTypeIn} {...props} />;
}

async function show(props: Props = {}, language: LabelLanguage = 'en') {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const view = render(<Flow {...props} />);
  await act(async () => undefined);
  return view;
}

const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => act(async () => { fireEvent.press(button(name)); });

beforeEach(() => {
  jest.clearAllMocks();
  mockPick.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

test('says where the photos go before there is any photo', async () => {
  await show();
  expect(screen.getByText(t.notice)).toBeOnTheScreen();
  expect(screen.getByText(t.what)).toBeOnTheScreen();
  expect(screen.queryByText(t.newCode)).not.toBeOnTheScreen();
  expect(screen.queryByLabelText(t.photo(1))).not.toBeOnTheScreen();
  expect(button(t.read)).toBeDisabled();
  expect(mockPick).not.toHaveBeenCalled();
});

test('tells that nobody has scanned the barcode, and offers to type instead', async () => {
  await show({ newCode: true });
  expect(screen.getByText(t.newCode)).toBeOnTheScreen();
  await press(t.typeIn);
  expect(onTypeIn).toHaveBeenCalled();
});

test('adds up to three photos and removes one with its copy', async () => {
  await show();
  for (const [name, title] of [['a', t.take], ['b', t.choose], ['c', t.choose]]) {
    mockPick.mockResolvedValueOnce(photo(name));
    await press(title);
  }
  expect(mockPick.mock.calls).toEqual([['camera'], ['library'], ['library']]);
  expect(screen.getByLabelText(t.photo(MAX_PHOTOS))).toBeOnTheScreen();
  expect(button(t.take)).toBeDisabled();
  expect(button(t.choose)).toBeDisabled();
  await press(t.remove(1));
  expect(mockForget).toHaveBeenCalledWith(photo('a').uri);
  expect(screen.queryByLabelText(t.photo(3))).not.toBeOnTheScreen();
  expect(button(t.take)).toBeEnabled();
  await press(t.read);
  expect(onRead).toHaveBeenCalled();
});

test('changes nothing when the person chooses no photo', async () => {
  await show({ start: [photo('a')] });
  mockPick.mockResolvedValue(null);
  await press(t.take);
  expect(screen.getByLabelText(t.photo(1))).toBeOnTheScreen();
  expect(screen.queryByLabelText(t.photo(2))).not.toBeOnTheScreen();
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
});

test('picks one photo at a time and keeps a removal made meanwhile', async () => {
  await show({ start: [photo('a')] });
  let done: (value: LabelPhoto) => void = () => undefined;
  mockPick.mockReturnValue(new Promise((resolve) => { done = resolve; }));
  await press(t.take);
  expect(button(t.choose)).toBeDisabled();
  expect(button(t.read)).toBeDisabled();
  await press(t.take);
  await press(t.choose);
  expect(mockPick).toHaveBeenCalledTimes(1);
  await press(t.remove(1));
  await act(async () => done(photo('b')));
  expect(screen.getByLabelText(t.photo(1))).toHaveProp('source', { uri: photo('b').uri });
  expect(screen.queryByLabelText(t.photo(2))).not.toBeOnTheScreen();
});

test.each(['vi', 'ja', 'en'] as const)('says in %s that the camera was refused, and the library still works', async (language) => {
  const copy = labelCopy[language].photos;
  await show({}, language);
  mockPick.mockRejectedValueOnce(new CameraAccessError());
  await press(copy.take);
  expect(screen.getByRole('alert')).toHaveTextContent(copy.cameraRefused);
  mockPick.mockResolvedValueOnce(photo('a'));
  await press(copy.choose);
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  expect(screen.getByLabelText(copy.photo(1))).toBeOnTheScreen();
});

test('keeps the photos after a failed reading, to read again', async () => {
  await show({ start: [photo('a')], error: labelCopy.en.errors.slow });
  expect(screen.getByRole('alert')).toHaveTextContent(labelCopy.en.errors.slow);
  expect(screen.getByLabelText(t.photo(1))).toBeOnTheScreen();
  await press(t.read);
  expect(onRead).toHaveBeenCalled();
});

test('offers to see again what was read from these photos', async () => {
  await show({ start: [photo('a')], alreadyRead: true });
  expect(screen.queryByRole('button', { name: t.read })).not.toBeOnTheScreen();
  await press(t.again);
  expect(onRead).toHaveBeenCalled();
});

test('only lets the person stop while the AI reads', async () => {
  await show({ start: [photo('a')], reading: true, error: 'old' });
  expect(screen.getByText(t.reading)).toBeOnTheScreen();
  expect(screen.getByLabelText(t.reading)).toBeOnTheScreen();
  for (const name of [t.read, t.typeIn]) expect(screen.queryByRole('button', { name })).not.toBeOnTheScreen();
  expect(screen.queryByRole('alert')).not.toBeOnTheScreen();
  for (const name of [t.take, t.choose, t.remove(1)]) expect(button(name)).toBeDisabled();
  await press(t.stop);
  expect(onStop).toHaveBeenCalled();
});

test('shows no Latin letters in Japanese, except AI', async () => {
  const props = { start: [photo('a')], newCode: true, error: labelCopy.ja.errors.ai };
  for (const reading of [false, true]) {
    const view = await show({ ...props, reading }, 'ja');
    const seen: string[] = [];
    for (const node of view.root.findAll((found: Node) => typeof found.type === 'string') as Node[]) {
      if (node.props.accessibilityLabel) seen.push(node.props.accessibilityLabel);
      seen.push(...node.children.filter((child): child is string => typeof child === 'string'));
    }
    expect(seen.length).toBeGreaterThan(3);
    expect(seen.join(' ').replace(/AI/g, '')).not.toMatch(/[A-Za-zÀ-ỹ]/);
    view.unmount();
  }
});
