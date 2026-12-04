export function configuration(env = process.env) {
  const positive = (name, fallback, maximum = 100000) => {
    const value = Number(env[name] ?? fallback);
    if (!Number.isInteger(value) || value < 1 || value > maximum) throw new Error(`Invalid ${name}`);
    return value;
  };
  const production = env.NODE_ENV === 'production';
  const serviceMode = env.SERVICE_MODE ?? 'live';
  if (!['live','setup'].includes(serviceMode)) throw new Error('SERVICE_MODE must be live or setup');
  const accountsEnabled = serviceMode === 'live' && env.ACCOUNTS_ENABLED !== '0';
  const publicUrl = (env.PUBLIC_URL ?? 'http://localhost:8787').replace(/\/$/, '');
  if (production && serviceMode === 'live') {
    const required = ['PUBLIC_URL', 'OPERATOR_NAME', 'SUPPORT_EMAIL'];
    for (const name of required) {
      if (!env[name] || /example\.(com|org)|CHANGE_ME/.test(env[name])) throw new Error(`Configure ${name} before production startup`);
    }
    if (!publicUrl.startsWith('https://')) throw new Error('PUBLIC_URL must use HTTPS');
  }
  return {
    production, serviceMode, accountsEnabled, publicUrl, port: Number(env.PORT ?? 8787), host: env.HOST ?? '127.0.0.1',
    dbPath: env.DB_PATH ?? './data/claribuddy.sqlite',
    hostingRegion: env.HOSTING_REGION ?? 'AWS ap-southeast-2, Sydney, Australia',
    operator: env.OPERATOR_NAME ?? 'Local development operator',
    supportEmail: env.SUPPORT_EMAIL ?? '',
    allowedOrigins: (env.ALLOWED_ORIGINS ?? publicUrl).split(',').map(s => s.trim()),
    trustProxy: env.TRUST_PROXY === '1',
    readerEnabled: serviceMode==='live'&&env.READER_ENABLED!=='0'&&Boolean(env.ANTHROPIC_API_KEY)&&(!env.ANTHROPIC_API_KEY.startsWith('sk-ant-usr-')||!!env.ANTHROPIC_WORKSPACE_ID),
    readerModel: env.READER_MODEL ?? 'claude-opus-5-5',
    anthropicWorkspaceId: env.ANTHROPIC_WORKSPACE_ID,
    readerDaily: positive('READER_DAILY_LIMIT',10),
    readerGlobalDaily: positive('READER_GLOBAL_DAILY_LIMIT',100),
    readerConcurrency: positive('READER_CONCURRENCY',2,8),
    // scripts/lessons.mjs talks to /api/admin with this token. Shorter than
    // 32 characters, or unset, turns that way in off.
    adminToken: (env.ADMIN_TOKEN ?? '').length >= 32 ? env.ADMIN_TOKEN : '',
    // The teacher's sign-in for the admin screen in the app ("Admin sign-in"
    // under the account form). Both must be set, or admin sign-in is off.
    // Kept here, never in the app, so the password can't be read out of it.
    adminUser: (env.ADMIN_USER ?? '').trim(),
    adminPassword: env.ADMIN_PASSWORD ?? '',
    // New-booking emails, sent through Resend's HTTP API. Off without a key.
    resendKey: env.RESEND_API_KEY ?? '',
    lessonNotifyEmail: env.LESSON_NOTIFY_EMAIL ?? '',
    mailFrom: env.MAIL_FROM ?? 'ClariBuddy <onboarding@resend.dev>',
    // Lesson fees, paid by bank transfer straight to the teacher. Prices are in
    // won. The account is shown to a learner only once their lesson is
    // confirmed. Without all three account fields, no account is shown.
    lessonPay: {
      price30: Number(env.LESSON_PRICE_30) > 0 ? Math.round(Number(env.LESSON_PRICE_30)) : 0,
      price60: Number(env.LESSON_PRICE_60) > 0 ? Math.round(Number(env.LESSON_PRICE_60)) : 0,
      bank: (env.LESSON_BANK ?? '').trim(),
      account: (env.LESSON_ACCOUNT ?? '').trim(),
      holder: (env.LESSON_ACCOUNT_HOLDER ?? '').trim(),
    },
  };
}
