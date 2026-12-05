import { Redirect, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, OtpInput, Screen } from '@/components';
import { describeAuthError } from '@/lib/auth-errors';
import { otpLength } from '@/lib/env';
import { isCompleteOtp, isValidEmail } from '@/lib/validation';
import { useAuth } from '@/providers/auth-provider';
import { spacing } from '@/theme/tokens';

/** Matches Supabase's default minimum interval between emails to one address. */
const RESEND_COOLDOWN_SECONDS = 60;

export default function VerifyScreen() {
  const { email } = useLocalSearchParams<{ email?: string }>();
  const { verifyCode, sendCode } = useAuth();
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!email || !isValidEmail(email)) return <Redirect href="/sign-in" />;

  const verify = async (value: string) => {
    if (!isCompleteOtp(value, otpLength) || verifying) return;
    setVerifying(true);
    setError(null);
    try {
      await verifyCode(email, value);
      // On success the auth state changes and the protected routes take over.
    } catch (cause) {
      setError(describeAuthError(cause));
      setCode('');
    } finally {
      setVerifying(false);
    }
  };

  const resend = async () => {
    setError(null);
    setNotice(null);
    try {
      await sendCode(email);
      setCooldown(RESEND_COOLDOWN_SECONDS);
      setNotice('A new code is on its way.');
    } catch (cause) {
      setError(describeAuthError(cause));
    }
  };

  return (
    <Screen scroll narrow edges={['bottom', 'left', 'right']} contentStyle={styles.content}>
      <View style={styles.intro}>
        <AppText variant="heading">Check your email</AppText>
        <AppText tone="muted">
          We sent a {otpLength}-digit code to <AppText style={styles.email}>{email}</AppText>. It
          expires after a while, so use it soon.
        </AppText>
      </View>

      <OtpInput
        value={code}
        onChangeText={(value) => {
          setCode(value);
          if (error) setError(null);
        }}
        length={otpLength}
        onComplete={verify}
        error={!!error}
        editable={!verifying}
      />

      {error ? (
        <AppText tone="danger" accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {notice ? <AppText tone="success">{notice}</AppText> : null}

      <Button
        title="Verify"
        onPress={() => verify(code)}
        loading={verifying}
        disabled={!isCompleteOtp(code, otpLength)}
      />
      <Button
        title={cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
        variant="ghost"
        onPress={resend}
        disabled={cooldown > 0 || verifying}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.xl },
  intro: { gap: spacing.sm },
  email: { fontWeight: '600' },
});
