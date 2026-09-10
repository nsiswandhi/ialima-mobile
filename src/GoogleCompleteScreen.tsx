import React, { useState } from 'react';
import {
  Pressable, StatusBar,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import { API_BASE } from './config';
import { colors, fonts } from './theme';
import Header from './Header';
import KeyboardAwareScroll from './KeyboardAwareScroll';
import { trackFormResult, recordError } from './analytics';

const ANGKATAN_MIN = 1940;
const ANGKATAN_MAX = 2050;

type Props = {
  email: string;
  name: string;
  idToken: string;
  onSuccess: (token: string, user: any) => void;
  onBackToLogin: () => void;
};

// Shown after google-login returns `needs_registration` — a brand-new Google
// account with no matching WP user. Collects the two fields signup() needs
// beyond what Google already verified (email/name): phone (becomes
// user_login, per the account contract) and angkatan.
export default function GoogleCompleteScreen({ email, name, idToken, onSuccess, onBackToLogin }: Props) {
  const [phone, setPhone] = useState('');
  const [angkatan, setAngkatan] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState(false);

  function setAngkatanField(value: string) {
    setAngkatan(value.replace(/[^0-9]/g, '').slice(0, 4));
  }

  async function handleComplete() {
    setError(null);

    if (!phone.trim()) {
      setError('Phone is required.');
      return;
    }
    const angkatanNum = Number(angkatan.trim());
    if (!/^\d{4}$/.test(angkatan.trim()) || angkatanNum < ANGKATAN_MIN || angkatanNum > ANGKATAN_MAX) {
      setError(`Angkatan must be a 4-digit year between ${ANGKATAN_MIN} and ${ANGKATAN_MAX}.`);
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/google-complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          id_token: idToken,
          phone: phone.trim(),
          angkatan: angkatan.trim(),
        }).toString(),
      });
      const data = await res.json();

      if (res.ok) {
        trackFormResult('google_complete', true);
        onSuccess(data.token, data.user);
        return;
      }

      // The account was created successfully even though this response is a
      // non-2xx — google_complete() applies the same role-approval gate every
      // login does, which fires on a just-created user with no role yet.
      // Show it as a success state, not a retryable error.
      if (data?.code === 'not_approved') {
        trackFormResult('google_complete', true);
        setPendingApproval(true);
        return;
      }

      throw new Error(data?.message || 'Could not complete sign up');
    } catch (e: any) {
      setError(e.message);
      trackFormResult('google_complete', false, e.message);
      recordError(e, { form: 'google_complete' });
    } finally {
      setLoading(false);
    }
  }

  if (pendingApproval) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="light-content" />
        <Header title="Sign Up" onBack={onBackToLogin} />
        <View style={styles.successBox}>
          <Text style={styles.title}>Almost there</Text>
          <Text style={styles.successText}>
            Your account is created. An admin needs to approve it before you can sign in —
            we’ll let you know once that happens.
          </Text>
          <Pressable style={styles.button} onPress={onBackToLogin}>
            <Text style={styles.buttonText}>Back to Sign In</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <Header title="Sign Up" onBack={onBackToLogin} />
      <KeyboardAwareScroll contentContainerStyle={styles.scroll}>
        <View style={styles.card}>
          <Text style={styles.intro}>
            Signed in with Google as {name ? `${name} · ` : ''}{email}. Just a couple more details
            to finish setting up your account.
          </Text>

          <View style={styles.fieldRow}>
            <Text style={styles.label}>
              PHONE <Text style={styles.req}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              value={phone}
              onChangeText={setPhone}
              placeholder="+62xxxxxxxxx"
              placeholderTextColor={colors.muted}
              keyboardType="phone-pad"
            />
          </View>

          <View style={styles.fieldRow}>
            <Text style={styles.label}>
              ANGKATAN <Text style={styles.req}>*</Text>
            </Text>
            <TextInput
              style={styles.input}
              value={angkatan}
              onChangeText={setAngkatanField}
              placeholder={`Tahun kelulusan (${ANGKATAN_MIN}–${ANGKATAN_MAX})`}
              placeholderTextColor={colors.muted}
              keyboardType="number-pad"
              maxLength={4}
            />
          </View>

          {!!error && <Text style={styles.error}>{error}</Text>}

          <Pressable
            style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
            onPress={handleComplete}
            disabled={loading}
          >
            <Text style={styles.buttonText}>{loading ? 'Finishing up…' : 'FINISH SIGN UP'}</Text>
          </Pressable>
        </View>

        <Pressable onPress={onBackToLogin} style={styles.linkRow}>
          <Text style={styles.link}>Back to Sign In</Text>
        </Pressable>
      </KeyboardAwareScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 24, paddingTop: 40, paddingBottom: 48, maxWidth: 460, width: '100%', alignSelf: 'center' },

  title: { fontFamily: fonts.heading, fontSize: 30, color: colors.primary, textAlign: 'center', marginBottom: 20 },

  card: {
    backgroundColor: colors.bgAlt, borderRadius: 16, padding: 18,
  },
  intro: { fontFamily: fonts.body, fontSize: 14, color: colors.text, lineHeight: 20, marginBottom: 18 },
  fieldRow: { marginBottom: 14 },
  label: { fontFamily: fonts.bodySemi, fontSize: 11, letterSpacing: 0.5, color: colors.primary, marginBottom: 6 },
  req: { color: colors.accent },
  input: {
    backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, fontFamily: fonts.body, color: colors.heading,
  },

  error: { color: colors.danger, fontFamily: fonts.bodyMedium, textAlign: 'center', marginBottom: 10 },

  button: { backgroundColor: colors.accent, borderRadius: 12, paddingVertical: 15, alignItems: 'center', marginTop: 4 },
  buttonPressed: { backgroundColor: colors.accentDark },
  buttonText: { color: colors.white, fontFamily: fonts.headingSemi, fontSize: 16, letterSpacing: 0.5 },

  linkRow: { alignItems: 'center', marginTop: 20 },
  link: { color: colors.primary, fontFamily: fonts.bodyMedium, fontSize: 14 },

  successBox: { flex: 1, justifyContent: 'center', padding: 28, maxWidth: 420, width: '100%', alignSelf: 'center' },
  successText: { fontFamily: fonts.body, fontSize: 15, color: colors.text, textAlign: 'center', lineHeight: 22, marginBottom: 24 },
});
