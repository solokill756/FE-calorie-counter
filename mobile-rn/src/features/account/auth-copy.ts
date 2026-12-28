import { errorText, uiCopy } from '../../components/ui-copy';
import { ApiError } from '../../lib/api-client';
import type { LabelLanguage } from '../labels/language';
import { profileCopy } from '../profile/profile-copy';
import { accountCopy } from './account-copy';

type AuthCopy = {
  welcome: {
    welcome: string;
    slides: readonly [string, string, string];
    showSlide: (number: number, count: number) => string;
    logIn: string;
    register: string;
    /** From Monday. */
    weekdays: readonly string[];
    remaining: string;
    baseGoal: string;
    food: string;
  };
  password: string;
  signIn: {
    title: string;
    submit: string;
    busy: string;
    forgot: string;
    or: string;
    continueWith: (provider: string) => string;
    wrongPassword: string;
    locked: string;
    providerFailed: (provider: string) => string;
  };
  register: {
    title: string;
    heading: string;
    name: string;
    submit: string;
    busy: string;
    haveAccount: string;
    emailTaken: string;
  };
};

export const authCopy: Record<LabelLanguage, AuthCopy> = {
  vi: {
    welcome: {
      welcome: 'Chào mừng bạn đến với',
      slides: ['Bắt đầu ghi món ăn, dễ lắm!', 'Hiểu món ăn tác động đến bạn thế nào', 'Và tập thói quen ăn uống có ý thức'],
      showSlide: (number, count) => `Xem trang ${number} trên ${count}`,
      logIn: 'Đăng nhập',
      register: 'Đăng ký',
      weekdays: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
      remaining: 'Còn lại',
      baseGoal: 'Mục tiêu',
      food: 'Đã ăn',
    },
    password: 'Mật khẩu',
    signIn: {
      title: 'Đăng nhập',
      submit: 'Đăng nhập',
      busy: 'Đang đăng nhập…',
      forgot: 'Quên mật khẩu?',
      or: 'HOẶC',
      continueWith: (provider) => `Tiếp tục với ${provider}`,
      wrongPassword: 'Email hoặc mật khẩu không đúng.',
      locked: 'Bạn đã nhập sai quá nhiều lần. Hãy đợi khoảng 30 phút rồi thử lại.',
      providerFailed: (provider) => `Chưa đăng nhập được bằng ${provider}. Hãy thử lại hoặc dùng email.`,
    },
    register: {
      title: 'Tạo tài khoản',
      heading: 'Chào bạn! Hãy thiết lập Calorie Counter theo mục tiêu của bạn.',
      name: 'Tên hiển thị',
      submit: 'Đăng ký',
      busy: 'Đang đăng ký…',
      haveAccount: 'Bạn đã có tài khoản?',
      emailTaken: 'Email này đã có tài khoản. Hãy đăng nhập.',
    },
  },
  ja: {
    welcome: {
      welcome: 'ようこそ',
      slides: ['食事の記録を始めましょう。とても簡単です！', '食べたものの影響がわかります', '意識して食べることを、ずっと続く習慣に'],
      showSlide: (number, count) => `${count}枚中${number}枚目を表示`,
      logIn: 'ログイン',
      register: '新規登録',
      weekdays: ['月', '火', '水', '木', '金', '土', '日'],
      remaining: '残り',
      baseGoal: '目標',
      food: '食事',
    },
    password: 'パスワード',
    signIn: {
      title: 'ログイン',
      submit: 'ログイン',
      busy: 'ログイン中…',
      forgot: 'パスワードをお忘れですか？',
      or: 'または',
      continueWith: (provider) => `${provider}で続ける`,
      wrongPassword: 'メールアドレスまたはパスワードが正しくありません。',
      locked: 'パスワードの間違いが続いたため、ログインを停止しています。30分ほど待ってから、もう一度お試しください。',
      providerFailed: (provider) => `${provider}でログインできませんでした。もう一度試すか、メールアドレスでログインしてください。`,
    },
    register: {
      title: 'アカウントを作成',
      heading: 'ようこそ！目標に合わせてCalorie Counterを設定しましょう。',
      name: '表示名',
      submit: '登録する',
      busy: '登録中…',
      haveAccount: 'アカウントをお持ちですか？',
      emailTaken: 'このメールアドレスは登録済みです。ログインしてください。',
    },
  },
  en: {
    welcome: {
      welcome: 'Welcome to',
      slides: ['Ready for some wins? Start tracking, it’s easy!', 'Discover the impact of your food',
        'And make mindful eating a habit for life'],
      showSlide: (number, count) => `Show slide ${number} of ${count}`,
      logIn: 'Log In',
      register: 'Register',
      weekdays: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
      remaining: 'Remaining',
      baseGoal: 'Base goal',
      food: 'Food',
    },
    password: 'Password',
    signIn: {
      title: 'Log In',
      submit: 'Log In',
      busy: 'Signing in…',
      forgot: 'Forgot password?',
      or: 'OR',
      continueWith: (provider) => `Continue with ${provider}`,
      wrongPassword: 'The email or password is not right.',
      locked: 'Too many wrong tries. Wait about 30 minutes, then try again.',
      providerFailed: (provider) => `Could not sign in with ${provider}. Try again or use your email.`,
    },
    register: {
      title: 'Create account',
      heading: 'Welcome! Let’s customize Calorie Counter for your goals.',
      name: 'Display name',
      submit: 'Sign Up',
      busy: 'Signing up…',
      haveAccount: 'Already have an account?',
      emailTaken: 'This email already has an account. Log in instead.',
    },
  },
};

export function signInErrorText(language: LabelLanguage, error: Error) {
  const { signIn } = authCopy[language];
  if (error instanceof ApiError) {
    // Both are a 401, so the status alone does not tell them apart.
    if (error.key === 'auth.errors.invalidCredentials') return signIn.wrongPassword;
    if (error.key === 'auth.errors.accountTemporarilyLocked') return signIn.locked;
    if (error.status === 400) return accountCopy[language].recover.invalidEmail;
  }
  return errorText(language, error);
}

export function providerErrorText(language: LabelLanguage, error: Error, provider: string) {
  if ((error as { code?: string }).code === 'auth/network-request-failed') return uiCopy[language].offline;
  return error instanceof TypeError || (error instanceof ApiError && error.status === 429)
    ? errorText(language, error) : authCopy[language].signIn.providerFailed(provider);
}

export function registerErrorText(language: LabelLanguage, error: Error, name: string) {
  if (error instanceof ApiError && error.status === 409) return authCopy[language].register.emailTaken;
  // The server only says that something typed is wrong. The password was checked before sending.
  if (error instanceof ApiError && error.status === 400) {
    return name.trim().length === 1 ? profileCopy[language].account.shortName : accountCopy[language].recover.invalidEmail;
  }
  return errorText(language, error);
}
