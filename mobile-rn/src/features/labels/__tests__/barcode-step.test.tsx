import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { AppState, Linking } from 'react-native';
import { BarcodeStep } from '../barcode-step';
import { labelCopy } from '../copy';
import { resetLanguageForTests, type LabelLanguage } from '../language';

type Camera = {
  facing: string;
  barcodeScannerSettings: { barcodeTypes: string[] };
  onBarcodeScanned?(result: { data: string }): void;
  onMountError(event: { message: string }): void;
};

let mockCamera: Camera | undefined;
let mockPermission: { granted: boolean; canAskAgain: boolean; status: string };
const mockRequest = jest.fn();
const mockGet = jest.fn();

jest.mock('expo-camera', () => {
  const { useCallback, useState } = jest.requireActual('react');
  return {
    CameraView: (props: Camera) => {
      mockCamera = props;
      return null;
    },
    useCameraPermissions: () => {
      const [permission, set] = useState(mockPermission);
      const request = useCallback(async () => set(await mockRequest()), []);
      const get = useCallback(async () => set(await mockGet()), []);
      return [permission, request, get];
    },
  };
});
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@expo/vector-icons/MaterialIcons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({ SafeAreaView: jest.requireActual('react-native').View }));
jest.mock('../../account/session', () => ({ useSession: () => ({ api: { request: jest.fn() }, profile: null }) }));

const granted = { granted: true, canAskAgain: true, status: 'granted' };
const undetermined = { granted: false, canAskAgain: true, status: 'undetermined' };
const denied = { granted: false, canAskAgain: true, status: 'denied' };
const blocked = { granted: false, canAskAgain: false, status: 'denied' };
const code = '4901234567894';
const t = labelCopy.vi.code;

const handlers = { onCode: jest.fn(), onRetry: jest.fn(), onSkip: jest.fn() };
const step = (props: Partial<ComponentProps<typeof BarcodeStep>> = {}) => <BarcodeStep busy={false} {...handlers} {...props} />;

async function show(props: Partial<ComponentProps<typeof BarcodeStep>> = {}, language: LabelLanguage = 'vi') {
  await AsyncStorage.setItem('label-language', language);
  resetLanguageForTests();
  const view = render(step(props));
  await act(async () => undefined);
  return view;
}

/** Everything on the screen that is read or heard. */
function words(node: ReturnType<typeof screen.toJSON> | string): string {
  if (!node || typeof node === 'string') return node ?? '';
  if (Array.isArray(node)) return node.map(words).join(' ');
  const { accessibilityLabel, accessibilityHint, value } = node.props;
  return [accessibilityLabel, accessibilityHint, value, ...(node.children ?? []).map(words)].join(' ');
}

const scan = (data = code) => act(() => mockCamera?.onBarcodeScanned?.({ data }));
const button = (name: string) => screen.getByRole('button', { name });
const type = (value: string) => fireEvent.changeText(screen.getByLabelText(t.type), value);

beforeEach(() => {
  jest.clearAllMocks();
  mockCamera = undefined;
  mockPermission = granted;
});

afterEach(() => jest.restoreAllMocks());

test('looks for product codes with the back camera', async () => {
  await show();
  expect(screen.getByLabelText(t.camera)).toBeOnTheScreen();
  expect(screen.getByText(t.hint)).toBeOnTheScreen();
  expect(mockCamera).toMatchObject({ facing: 'back', barcodeScannerSettings: { barcodeTypes: ['ean13', 'ean8'] } });
  expect(mockRequest).not.toHaveBeenCalled();
});

test('looks a code up once, however often the camera reports it', async () => {
  await show();
  scan();
  scan();
  scan();
  expect(handlers.onCode.mock.calls).toEqual([[code]]);
});

test('scans and finds nothing while a lookup runs', async () => {
  await show({ busy: true });
  scan();
  type(code);
  expect(handlers.onCode).not.toHaveBeenCalled();
  expect(button(t.find)).toBeDisabled();
  expect(screen.getByLabelText(t.finding)).toBeOnTheScreen();
});

test('after an error offers a retry, and scans the same code again when asked', async () => {
  const view = await show();
  scan();
  view.rerender(step({ error: 'Lỗi' }));
  scan('96385074');
  expect(handlers.onCode).toHaveBeenCalledTimes(1);
  fireEvent.press(button('Thử lại'));
  expect(handlers.onRetry).toHaveBeenCalled();
  fireEvent.press(button(t.another));
  expect(screen.queryByText('Lỗi')).toBeNull();
  scan();
  expect(handlers.onCode.mock.calls).toEqual([[code], [code]]);
  // The same words again, from the second lookup.
  expect(screen.getByText('Lỗi')).toBeOnTheScreen();
});

test('asks for the camera once by itself when the phone never asked', async () => {
  mockPermission = undetermined;
  mockRequest.mockResolvedValue(granted);
  await show();
  expect(mockRequest).toHaveBeenCalledTimes(1);
  expect(screen.getByLabelText(t.camera)).toBeOnTheScreen();
});

test('without the camera asks again on request, and a typed number still works', async () => {
  mockPermission = denied;
  mockRequest.mockResolvedValue(denied);
  await show();
  expect(mockRequest).not.toHaveBeenCalled();
  expect(screen.getByText(t.noCamera)).toBeOnTheScreen();
  expect(screen.queryByLabelText(t.camera)).toBeNull();
  await act(async () => { fireEvent.press(button(t.allow)); });
  expect(mockRequest).toHaveBeenCalledTimes(1);
  type('96385074');
  fireEvent.press(button(t.find));
  expect(handlers.onCode).toHaveBeenCalledWith('96385074');
  fireEvent.press(button(t.without));
  expect(handlers.onSkip).toHaveBeenCalled();
});

test('opens Settings when the phone no longer asks, and shows the camera on the way back', async () => {
  mockPermission = blocked;
  mockGet.mockResolvedValue(granted);
  const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
  let change: ((state: string) => void) | undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, listener) => {
    change = listener as typeof change;
    return { remove: jest.fn() } as never;
  });
  await show();
  fireEvent.press(button(t.openSettings));
  expect(open).toHaveBeenCalled();
  await act(async () => change?.('active'));
  expect(screen.getByLabelText(t.camera)).toBeOnTheScreen();
});

test('says so when the request for the camera fails', async () => {
  mockPermission = undetermined;
  mockRequest.mockRejectedValue(new Error('no camera'));
  await show();
  expect(screen.getByText(t.noCamera)).toBeOnTheScreen();
});

test('says so when the camera does not start', async () => {
  await show();
  act(() => mockCamera?.onMountError({ message: 'busy' }));
  expect(screen.getByText(t.noCamera)).toBeOnTheScreen();
  expect(screen.queryByLabelText(t.camera)).toBeNull();
});

test('takes 8 or 13 digits, full-width ones too', async () => {
  await show();
  for (const wrong of ['', '1234567', '123456789012', '4901234a67894']) {
    type(wrong);
    expect(button(t.find)).toBeDisabled();
  }
  type(' ４９０１２３４５６７８９４ ');
  fireEvent.press(button(t.find));
  expect(handlers.onCode).toHaveBeenCalledWith(code);
});

test.each([granted, blocked])('has no Latin words in Japanese (camera granted: $granted)', async (permission) => {
  mockPermission = permission;
  await show({ busy: true }, 'ja');
  expect(screen.getByText(labelCopy.ja.code.without)).toBeOnTheScreen();
  expect(words(screen.toJSON())).not.toMatch(/[A-Za-z]/);
});
