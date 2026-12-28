import type { LabelLanguage } from '../labels/language';

type AccountCopy = {
  more: {
    guest: string;
    openProfile: string;
    destinations: { '/profile?section=goal': string; '/nutrition': string; '/water': string };
    signOut: string;
    deleteAccount: string;
    deleting: string;
    signingOut: string;
    deleteTitle: string;
    deleteBody: string;
    cancel: string;
    continue: string;
    finalTitle: string;
    finalBody: string;
    finalDelete: string;
    deleteFailed: string;
    /** No answer came back. */
    deleteUnknown: string;
  };
  recover: {
    forgotTitle: string;
    resetTitle: string;
    forgotHeading: string;
    resetHeading: string;
    forgotIntro: string;
    resetIntro: string;
    email: string;
    send: string;
    sending: string;
    haveCode: string;
    sent: string;
    code: string;
    password: string;
    showPassword: string;
    hidePassword: string;
    setPassword: string;
    settingPassword: string;
    badCode: string;
    oncePerMinute: string;
    invalidEmail: string;
    sendAgain: string;
    otherEmail: string;
  };
};

export const accountCopy: Record<LabelLanguage, AccountCopy> = {
  vi: {
    more: {
      guest: 'Khách',
      openProfile: 'Mở hồ sơ',
      destinations: { '/profile?section=goal': 'Mục tiêu', '/nutrition': 'Dinh dưỡng', '/water': 'Nước' },
      signOut: 'Đăng xuất',
      deleteAccount: 'Xoá tài khoản',
      deleting: 'Đang xoá tài khoản…',
      signingOut: 'Đang đăng xuất…',
      deleteTitle: 'Xoá tài khoản của bạn?',
      deleteBody: 'Nhật ký, cân nặng, hồ sơ sức khoẻ và ảnh của bạn sẽ bị xoá. Không thể khôi phục.\n\n'
        + 'Nếu việc xoá ảnh gặp lỗi, một số ảnh có thể còn lại trên máy chủ. '
        + 'Món ăn và bài tập bạn tạo mà người khác đã dùng vẫn còn, không còn gắn với bạn.',
      cancel: 'Huỷ',
      continue: 'Tiếp tục',
      finalTitle: 'Xoá vĩnh viễn?',
      finalBody: 'Đây là bước cuối. Không thể khôi phục.',
      finalDelete: 'Xoá vĩnh viễn',
      deleteFailed: 'Chưa xoá được tài khoản. Hãy thử lại.',
      deleteUnknown: 'Mất kết nối, chưa rõ tài khoản đã xoá hay chưa. Hãy thử lại.',
    },
    recover: {
      forgotTitle: 'Quên mật khẩu',
      resetTitle: 'Đặt lại mật khẩu',
      forgotHeading: 'Đặt lại mật khẩu',
      resetHeading: 'Tạo mật khẩu mới',
      forgotIntro: 'Nhập email của tài khoản để nhận mã đặt lại.',
      resetIntro: 'Nhập mã đặt lại và chọn mật khẩu mới (ít nhất 8 ký tự).',
      email: 'Địa chỉ email',
      send: 'Gửi mã',
      sending: 'Đang gửi…',
      haveCode: 'Tôi đã có mã',
      sent: 'Nếu email này có tài khoản, bạn sẽ nhận được mã trong vài phút',
      code: 'Mã đặt lại',
      password: 'Mật khẩu mới',
      showPassword: 'Hiện mật khẩu',
      hidePassword: 'Ẩn mật khẩu',
      setPassword: 'Đặt mật khẩu mới',
      settingPassword: 'Đang đặt mật khẩu…',
      badCode: 'Mã không đúng hoặc đã hết hạn.',
      oncePerMinute: 'Mỗi phút chỉ xin được một mã mới. Nếu bạn vừa xin, mã nhận gần nhất vẫn dùng được.',
      invalidEmail: 'Địa chỉ email chưa đúng định dạng.',
      sendAgain: 'Gửi lại mã',
      otherEmail: 'Dùng email khác',
    },
  },
  ja: {
    more: {
      guest: 'ゲスト',
      openProfile: 'プロフィールを開く',
      destinations: { '/profile?section=goal': '目標', '/nutrition': '栄養', '/water': '水分' },
      signOut: 'ログアウト',
      deleteAccount: 'アカウントを削除',
      deleting: 'アカウントを削除しています…',
      signingOut: 'ログアウトしています…',
      deleteTitle: 'アカウントを削除しますか？',
      deleteBody: '食事などの記録、体重、健康情報、写真が削除されます。元に戻せません。\n\n'
        + '写真の削除に失敗した場合、一部の写真がサーバーに残ることがあります。'
        + 'あなたが作成し、ほかの人が使った食品と運動は、あなたとの関連付けを解除したうえで残ります。',
      cancel: 'キャンセル',
      continue: '続ける',
      finalTitle: '完全に削除しますか？',
      finalBody: 'これが最後の確認です。元に戻せません。',
      finalDelete: '完全に削除',
      deleteFailed: 'アカウントを削除できませんでした。もう一度お試しください。',
      deleteUnknown: '通信が切れたため、アカウントを削除できたか確認できません。もう一度お試しください。',
    },
    recover: {
      forgotTitle: 'パスワードを忘れた場合',
      resetTitle: 'パスワードの再設定',
      forgotHeading: 'パスワードを再設定',
      resetHeading: '新しいパスワードを作成',
      forgotIntro: 'アカウントのメールアドレスを入力すると、再設定コードを受け取れます。',
      resetIntro: '再設定コードと新しいパスワード（8文字以上）を入力してください。',
      email: 'メールアドレス',
      send: 'コードを送信',
      sending: '送信中…',
      haveCode: 'コードをお持ちの方',
      sent: 'このメールアドレスのアカウントがある場合は、数分以内にコードが届きます',
      code: '再設定コード',
      password: '新しいパスワード',
      showPassword: 'パスワードを表示',
      hidePassword: 'パスワードを隠す',
      setPassword: 'パスワードを設定',
      settingPassword: '設定中…',
      badCode: 'コードが正しくないか、有効期限が切れています。',
      oncePerMinute: '新しいコードの発行は1分に1回までです。直前にリクエストした場合は、最後に届いたコードをそのまま使えます。',
      invalidEmail: 'メールアドレスの形式が正しくありません。',
      sendAgain: 'コードを再送信',
      otherEmail: '別のメールアドレスを使う',
    },
  },
  en: {
    more: {
      guest: 'Guest',
      openProfile: 'Open profile',
      destinations: { '/profile?section=goal': 'Goal', '/nutrition': 'Nutrition', '/water': 'Water' },
      signOut: 'Sign out',
      deleteAccount: 'Delete account',
      deleting: 'Deleting your account…',
      signingOut: 'Signing out…',
      deleteTitle: 'Delete your account?',
      deleteBody: 'Your diary, weight entries, health profile and photos will be deleted. This cannot be undone.\n\n'
        + 'If removing a photo fails, some photos may remain on the server. '
        + 'Foods and exercises you created that other people have used stay, no longer linked to you.',
      cancel: 'Cancel',
      continue: 'Continue',
      finalTitle: 'Delete permanently?',
      finalBody: 'This is the last step. It cannot be undone.',
      finalDelete: 'Delete permanently',
      deleteFailed: 'Your account could not be deleted. Please try again.',
      deleteUnknown: 'The connection was lost, so your account may already be deleted. Please try again.',
    },
    recover: {
      forgotTitle: 'Forgot password',
      resetTitle: 'Reset password',
      forgotHeading: 'Reset your password',
      resetHeading: 'Create a new password',
      forgotIntro: 'Enter the email of your account to get a reset code.',
      resetIntro: 'Enter your reset code and a new password (at least 8 characters).',
      email: 'Email address',
      send: 'Send code',
      sending: 'Sending…',
      haveCode: 'I already have a code',
      sent: 'If this email has an account, you will get a code in a few minutes',
      code: 'Reset code',
      password: 'New password',
      showPassword: 'Show password',
      hidePassword: 'Hide password',
      setPassword: 'Set new password',
      settingPassword: 'Setting password…',
      badCode: 'The code is wrong or has expired.',
      oncePerMinute: 'A new code can be asked once a minute. If you asked just now, the last code you received still works.',
      invalidEmail: 'This email address is not valid.',
      sendAgain: 'Send a new code',
      otherEmail: 'Use another email',
    },
  },
};
