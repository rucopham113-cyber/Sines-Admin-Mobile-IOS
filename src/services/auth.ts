import type { User } from '@supabase/supabase-js';
import { getSupabaseClient, getAppUserFromSupabase, upsertUserToSupabase, UserRole } from './supabase';

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  display_name?: string | null;
  avatar_url?: string | null;
  avatar_frame_url?: string | null;
  profile_bg_url?: string | null;
  bio?: string | null;
  role: UserRole;
  coin_balance: number;
  gem_balance: number;
  total_spent_coins: number;
  total_deposited_coins: number;
  total_spent_gems?: number;
  is_banned?: boolean;
  ban_reason?: string | null;
}

export const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,32}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function getUserInitials(user: AuthUser): string {
  const name = (user.display_name || user.username || user.email || 'S').trim();
  if (!name) return 'S';
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

function mapSessionUserToFallbackAuthUser(user: User): AuthUser {
  const meta = (user.user_metadata || {}) as Record<string, unknown>;
  const email = (user.email || '').trim();
  const fallbackUsername = email ? email.split('@')[0] : 'user';
  const username =
    typeof meta.username === 'string' && meta.username.trim().length > 0
      ? meta.username.trim()
      : fallbackUsername;
  const displayName =
    typeof meta.display_name === 'string' && meta.display_name.trim().length > 0
      ? meta.display_name.trim()
      : username;
  const avatarUrl =
    typeof meta.avatar_url === 'string' && meta.avatar_url.trim().length > 0
      ? meta.avatar_url.trim()
      : null;

  return {
    id: user.id,
    email,
    username,
    display_name: displayName,
    avatar_url: avatarUrl,
    avatar_frame_url: null,
    profile_bg_url: null,
    bio: null,
    role: 'user',
    coin_balance: 0,
    gem_balance: 0,
    total_spent_coins: 0,
    total_deposited_coins: 0,
    total_spent_gems: 0,
  };
}

async function resolveProfileForSessionUser(user: User): Promise<AuthUser> {
  const fallback = mapSessionUserToFallbackAuthUser(user);
  const profile = await getAppUserFromSupabase(user.id);
  if (profile) {
    return {
      id: profile.id,
      email: profile.email || fallback.email,
      username: profile.username || fallback.username,
      display_name: profile.display_name || profile.username || fallback.display_name,
      avatar_url: profile.avatar_url || null,
      avatar_frame_url: profile.avatar_frame_url || null,
      profile_bg_url: profile.profile_bg_url || null,
      bio: profile.bio || '',
      role: profile.role === 'admin' ? 'admin' : 'user',
      coin_balance: typeof profile.coin_balance === 'number' ? profile.coin_balance : 0,
      gem_balance: typeof profile.gem_balance === 'number' ? profile.gem_balance : 0,
      total_spent_coins: typeof profile.total_spent_coins === 'number' ? profile.total_spent_coins : 0,
      total_deposited_coins: typeof profile.total_deposited_coins === 'number' ? profile.total_deposited_coins : 0,
      total_spent_gems: typeof profile.total_spent_gems === 'number' ? profile.total_spent_gems : 0,
      is_banned: Boolean(profile.is_banned),
      ban_reason: profile.ban_reason ?? null,
    };
  }
  return fallback;
}

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'Email/Username hoặc mật khẩu không chính xác.';
  }
  if (lower.includes('user is banned') || lower.includes('user_banned')) {
    return 'Tài khoản của bạn đã bị khóa.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email chưa được xác nhận. Vui lòng kiểm tra hộp thư của bạn.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak_password')) {
    return 'Mật khẩu phải có ít nhất 6 ký tự.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.';
  }
  if (lower.includes('unable to validate email address') || lower.includes('invalid email')) {
    return 'Địa chỉ email không hợp lệ.';
  }
  return message;
}

export async function getCurrentAuthUser(): Promise<AuthUser | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data, error } = await client.auth.getSession();
    if (error || !data.session?.user) return null;
    const resolved = await resolveProfileForSessionUser(data.session.user);
    if (resolved.is_banned) {
      await client.auth.signOut().catch(() => { });
      return null;
    }
    return resolved;
  } catch {
    return null;
  }
}

export function onAuthStateChange(callback: (user: AuthUser | null) => void): () => void {
  const client = getSupabaseClient();
  if (!client) return () => { };

  const { data } = client.auth.onAuthStateChange((_event, session) => {
    if (!session?.user) {
      callback(null);
      return;
    }

    // Defer profile resolution & ban check outside Supabase auth lock callback
    window.setTimeout(() => {
      resolveProfileForSessionUser(session.user)
        .then(async (resolved) => {
          if (resolved.is_banned) {
            await client.auth.signOut().catch(() => { });
            callback(null);
            return;
          }
          callback(resolved);
        })
        .catch(() => { });
    }, 0);
  });

  return () => {
    data.subscription.unsubscribe();
  };
}

export async function signInWithEmailOrUsername(
  identifier: string,
  password: string
): Promise<AuthUser> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình kết nối Supabase (.env).');
  }

  const cleanIdentifier = identifier.trim();
  if (!cleanIdentifier) {
    throw new Error('Vui lòng nhập Email hoặc Username.');
  }
  if (!password) {
    throw new Error('Vui lòng nhập mật khẩu.');
  }

  const { data: banCheck } = await client.rpc('check_ban_status_by_identifier', {
    p_identifier: cleanIdentifier,
  });
  if (banCheck && typeof banCheck === 'object' && (banCheck as { is_banned?: boolean }).is_banned) {
    const reason = (banCheck as { ban_reason?: string | null }).ban_reason;
    throw new Error(
      reason
        ? `Tài khoản của bạn đã bị khóa. Lý do: ${reason}`
        : 'Tài khoản của bạn đã bị khóa.'
    );
  }

  let emailToLogin = cleanIdentifier;

  if (!cleanIdentifier.includes('@')) {
    const { data: resolvedEmail, error: rpcError } = await client.rpc('get_email_by_username', {
      p_username: cleanIdentifier,
    });

    if (rpcError) {
      throw new Error(`Không thể tra cứu username: ${rpcError.message}`);
    }
    if (!resolvedEmail || typeof resolvedEmail !== 'string' || !resolvedEmail.trim()) {
      throw new Error('Không tìm thấy tài khoản với username này.');
    }
    emailToLogin = resolvedEmail.trim();
  }

  const { data, error } = await client.auth.signInWithPassword({
    email: emailToLogin,
    password,
  });

  if (error || !data.user) {
    throw new Error(translateAuthError(error?.message || 'Đăng nhập thất bại.'));
  }

  const authUser = await resolveProfileForSessionUser(data.user);
  if (authUser.is_banned) {
    await client.auth.signOut().catch(() => { });
    throw new Error(
      authUser.ban_reason
        ? `Tài khoản của bạn đã bị khóa. Lý do: ${authUser.ban_reason}`
        : 'Tài khoản của bạn đã bị khóa.'
    );
  }
  // Best-effort sync to app_users
  upsertUserToSupabase(authUser).catch(() => { });
  return authUser;
}

export async function signUpWithEmailAndUsername(params: {
  username: string;
  email: string;
  password: string;
}): Promise<{ user: AuthUser | null; needsEmailConfirmation: boolean }> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình kết nối Supabase (.env).');
  }

  const username = params.username.trim();
  const email = params.email.trim().toLowerCase();
  const password = params.password;

  if (!USERNAME_REGEX.test(username)) {
    throw new Error('Username phải dài 3-32 ký tự và chỉ gồm chữ, số, _, ., -.');
  }
  if (!EMAIL_REGEX.test(email)) {
    throw new Error('Địa chỉ email không hợp lệ.');
  }
  if (password.length < 6) {
    throw new Error('Mật khẩu phải có ít nhất 6 ký tự.');
  }

  const { data: isAvailable, error: availError } = await client.rpc('is_username_available', {
    p_username: username,
  });
  if (!availError && isAvailable === false) {
    throw new Error('Username này đã được sử dụng. Vui lòng chọn tên khác.');
  }

  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: {
      data: {
        username,
        display_name: username,
      },
    },
  });

  if (error) {
    throw new Error(translateAuthError(error.message));
  }

  if (data.session && data.user) {
    const authUser = await resolveProfileForSessionUser(data.user);
    await upsertUserToSupabase(authUser).catch(() => false);
    return { user: authUser, needsEmailConfirmation: false };
  }

  return { user: null, needsEmailConfirmation: Boolean(data.user) };
}

export async function verifySignUpOtp(email: string, token: string): Promise<AuthUser> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình kết nối Supabase (.env).');
  }

  const cleanEmail = email.trim().toLowerCase();
  const cleanToken = token.trim();
  if (!/^\d{6}$/.test(cleanToken)) {
    throw new Error('Vui lòng nhập đủ 6 chữ số mã OTP.');
  }

  const { data, error } = await client.auth.verifyOtp({
    email: cleanEmail,
    token: cleanToken,
    type: 'signup',
  });

  if (error || !data.user) {
    const lower = (error?.message || '').toLowerCase();
    if (lower.includes('expired') || lower.includes('invalid') || lower.includes('token')) {
      throw new Error('Mã OTP không chính xác hoặc đã hết hạn.');
    }
    throw new Error(translateAuthError(error?.message || 'Xác thực OTP thất bại.'));
  }

  const authUser = await resolveProfileForSessionUser(data.user);
  await upsertUserToSupabase(authUser).catch(() => false);
  return authUser;
}

export async function resendSignUpOtp(email: string): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình kết nối Supabase (.env).');
  }

  const cleanEmail = email.trim().toLowerCase();
  const { error } = await client.auth.resend({
    type: 'signup',
    email: cleanEmail,
  });

  if (error) {
    throw new Error(translateAuthError(error.message));
  }
}

export async function changePasswordInSupabase(
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Chưa cấu hình kết nối Supabase (.env).');
  }
  if (!currentPassword) {
    throw new Error('Vui lòng nhập mật khẩu hiện tại.');
  }
  if (!newPassword || newPassword.length < 6) {
    throw new Error('Mật khẩu mới phải có ít nhất 6 ký tự.');
  }
  if (currentPassword === newPassword) {
    throw new Error('Mật khẩu mới phải khác mật khẩu hiện tại.');
  }

  const { data: userData, error: userErr } = await client.auth.getUser();
  const email = userData.user?.email;
  if (userErr || !email) {
    throw new Error('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.');
  }

  const { error: verifyErr } = await client.auth.signInWithPassword({
    email,
    password: currentPassword,
  });
  if (verifyErr) {
    throw new Error('Mật khẩu hiện tại không chính xác.');
  }

  const { error: updateErr } = await client.auth.updateUser({
    password: newPassword,
  });
  if (updateErr) {
    throw new Error(translateAuthError(updateErr.message));
  }
}

export async function signOut(): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;
  await client.auth.signOut();
}
