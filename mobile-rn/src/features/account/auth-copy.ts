import { errorText, uiCopy } from '../../components/ui-copy';
import { ApiError } from '../../lib/api-client';
import type { LabelLanguage } from '../labels/language';
import { accountCopy } from './account-copy';

type AuthCopy = {
  welcome: {
    logIn: string;
    register: string;
    title: string;
    note: string;
    /** In the picture: the meal idea, and what stands under the calories that are left. */
    suggestion: string;
    left: string;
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
    intro: string;
    name: string;
    passwordHint: string;
    submit: string;
    busy: string;
    /** Leads to signing in. */
    haveAccount: string;
    emailTaken: string;
    refused: string;
  };
};

export const authCopy: Record<LabelLanguage, AuthCopy> = {
  vi: {
    welcome: {
      logIn: 'Đăng nhập',
      register: 'Đăng ký',
      title: 'Ăn gì ở Nhật cũng biết mình ăn bao nhiêu muối.',
      note: 'Ghi món Việt, món Nhật và nhận gợi ý bữa ăn mua ở konbini.',
      suggestion: 'Cơm trắng, cá saba hộp và xà lách.',
      left: 'kcal còn lại',
    },
    password: 'Mật khẩu',
    signIn: {
      title: 'Đăng nhập',
      submit: 'Đăng nhập',
      busy: 'Đang đăng nhập…',
      forgot: 'Quên mật khẩu?',
      or: 'hoặc',
      continueWith: (provider) => `Tiếp tục với ${provider}`,
      wrongPassword: 'Email hoặc mật khẩu không đúng.',
      locked: 'Bạn đã nhập sai quá nhiều lần. Hãy đợi khoảng 30 phút rồi thử lại, hoặc đặt lại mật khẩu.',
      providerFailed: (provider) => `Chưa đăng nhập được bằng ${provider}. Hãy thử lại hoặc dùng email.`,
    },
    register: {
      title: 'Tạo tài khoản',
      intro: 'Mất khoảng một phút, sau đó app tính mức ăn cho bạn.',
      name: 'Tên hiển thị',
      passwordHint: 'Ít nhất 8 ký tự.',
      submit: 'Đăng ký',
      busy: 'Đang đăng ký…',
      haveAccount: 'Bạn đã có tài khoản? Đăng nhập',
      emailTaken: 'Email này đã có tài khoản. Hãy đăng nhập.',
      refused: 'Chưa tạo được tài khoản. Hãy kiểm tra lại thông tin đã nhập.',
    },
  },
  ja: {
    welcome: {
      logIn: 'ログイン',
      register: '新規登録',
      title: '日本で何を食べても、塩分がすぐわかる。',
      note: 'ベトナム料理も和食も記録して、コンビニで買える食事のおすすめを受け取れます。',
      suggestion: 'ごはん、さば水煮缶、レタス。',
      left: '残り kcal',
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
      intro: '1分ほどで終わります。そのあと、アプリが1日の目安を計算します。',
      name: '表示名',
      passwordHint: '8文字以上で入力してください。',
      submit: '登録する',
      busy: '登録中…',
      haveAccount: 'アカウントをお持ちの方はログイン',
      emailTaken: 'このメールアドレスは登録済みです。ログインしてください。',
      refused: 'アカウントを作成できませんでした。入力内容を確認してください。',
    },
  },
  en: {
    welcome: {
      logIn: 'Log In',
      register: 'Register',
      title: 'Whatever you eat in Japan, know how much salt is in it.',
      note: 'Log Vietnamese and Japanese food, and get ideas for meals from the konbini.',
      suggestion: 'Rice, canned mackerel and lettuce.',
      left: 'kcal left',
    },
    password: 'Password',
    signIn: {
      title: 'Log In',
      submit: 'Log In',
      busy: 'Logging in…',
      forgot: 'Forgot password?',
      or: 'or',
      continueWith: (provider) => `Continue with ${provider}`,
      wrongPassword: 'The email or password is not right.',
      locked: 'Too many wrong tries. Wait about 30 minutes, then try again, or reset your password.',
      providerFailed: (provider) => `Could not sign in with ${provider}. Try again or use your email.`,
    },
    register: {
      title: 'Create account',
      intro: 'It takes about a minute. Then the app works out your daily levels.',
      name: 'Display name',
      passwordHint: 'At least 8 characters.',
      submit: 'Sign Up',
      busy: 'Signing up…',
      haveAccount: 'Already have an account? Log In',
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
