import { errorText, uiCopy } from '../../components/ui-copy';
import { ApiError } from '../../lib/api-client';
import type { LabelLanguage } from '../labels/language';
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
    passwordHint: string;
    submit: string;
    busy: string;
    haveAccount: string;
    emailTaken: string;
    refused: string;
  };
};

export const authCopy: Record<LabelLanguage, AuthCopy> = {
  vi: {
    welcome: {
      welcome: 'Chào mừng bạn đến với',
      slides: ['Bắt đầu ghi món ăn, dễ lắm!', 'Hiểu món ăn ảnh hưởng đến bạn thế nào', 'Và giữ thói quen ăn uống lành mạnh lâu dài'],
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
      locked: 'Bạn đã nhập sai quá nhiều lần. Hãy đợi khoảng 30 phút rồi thử lại, hoặc đặt lại mật khẩu.',
      providerFailed: (provider) => `Chưa đăng nhập được bằng ${provider}. Hãy thử lại hoặc dùng email.`,
    },
    register: {
      title: 'Tạo tài khoản',
      heading: 'Chào bạn! Hãy thiết lập Calorie Counter theo mục tiêu của bạn.',
      name: 'Tên hiển thị',
      passwordHint: 'Ít nhất 8 ký tự.',
      submit: 'Đăng ký',
      busy: 'Đang đăng ký…',
      haveAccount: 'Bạn đã có tài khoản?',
      emailTaken: 'Email này đã có tài khoản. Hãy đăng nhập.',
      refused: 'Chưa tạo được tài khoản. Hãy kiểm tra lại thông tin đã nhập.',
    },
  },
  ja: {
    welcome: {
      welcome: 'ようこそ',
      slides: ['食事の記録を始めましょう。とても簡単です！', '食べたものが体に与える影響がわかります', '食事を意識する習慣を、これからもずっと'],
      showSlide: (number, count) => `${count}枚中${number}枚目を表示`,
      logIn: 'ログイン',
      register: '新規登録',
      weekdays: ['月', '火', '水', '木', '金', '土', '日'],
      remaining: '残り',
      baseGoal: '目標',
      food: '摂取',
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
      locked: 'パスワードの間違いが続いたため、ログインを一時的に停止しています。30分ほど待ってからもう一度試すか、パスワードを再設定してください。',
      providerFailed: (provider) => `${provider}でログインできませんでした。もう一度試すか、メールアドレスでログインしてください。`,
    },
    register: {
      title: 'アカウントを作成',
      heading: 'ようこそ！目標に合わせてCalorie Counterを設定しましょう。',
      name: '表示名',
      passwordHint: '8文字以上で入力してください。',
      submit: '登録する',
      busy: '登録中…',
      haveAccount: 'アカウントをお持ちの方',
      emailTaken: 'このメールアドレスは登録済みです。ログインしてください。',
      refused: 'アカウントを作成できませんでした。入力内容を確認してください。',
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
      busy: 'Logging in…',
      forgot: 'Forgot password?',
      or: 'OR',
      continueWith: (provider) => `Continue with ${provider}`,
      wrongPassword: 'The email or password is not right.',
      locked: 'Too many wrong tries. Wait about 30 minutes, then try again, or reset your password.',
      providerFailed: (provider) => `Could not sign in with ${provider}. Try again or use your email.`,
    },
    register: {
      title: 'Create account',
      heading: 'Welcome! Let’s customize Calorie Counter for your goals.',
      name: 'Display name',
      passwordHint: 'At least 8 characters.',
      submit: 'Sign Up',
      busy: 'Signing up…',
      haveAccount: 'Already have an account?',
      emailTaken: 'This email already has an account. Log in instead.',
      refused: 'Your account could not be created. Check what you entered.',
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
  // Firebase's name for it, and the one of Google's own window on Android.
  const { code } = error as { code?: string };
  if (code === 'auth/network-request-failed' || (provider === 'Google' && code === '7')) return uiCopy[language].offline;
  return error instanceof TypeError || (error instanceof ApiError && error.status === 429)
    ? errorText(language, error) : authCopy[language].signIn.providerFailed(provider);
}

export function registerErrorText(language: LabelLanguage, error: Error, email: string) {
  if (error instanceof ApiError && error.status === 409) return authCopy[language].register.emailTaken;
  // The server does not say what is wrong, so the address is blamed only when it looks wrong.
  if (error instanceof ApiError && error.status === 400) {
    return /^\S+@\S+\.\S+$/.test(email.trim()) ? authCopy[language].register.refused : accountCopy[language].recover.invalidEmail;
  }
  return errorText(language, error);
}
