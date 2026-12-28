// Loading the font takes a moment, and the app waits for it. A test finds it there at once.
jest.mock('expo-font', () => ({ ...jest.requireActual('expo-font'), useFonts: jest.fn(() => [true, null]) }));
