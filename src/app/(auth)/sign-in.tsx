import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AppText, Button, Screen, TextField } from '@/components';
import { describeAuthError } from '@/lib/auth-errors';
import { isValidEmail, normalizeEmail } from '@/lib/validation';
import { useAuth } from '@/providers/auth-provider';
import { spacing } from '@/theme/tokens';

export default function SignInScreen() {
  const router = useRouter();
  const { sendCode } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!isValidEmail(email)) {
      setError('Please enter a valid email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const normalized = normalizeEmail(email);
      await sendCode(normalized);
      router.push({ pathname: '/verify', params: { email: normalized } });
    } catch (cause) {
      setError(describeAuthError(cause));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen scroll narrow contentStyle={styles.content}>
      <View style={styles.intro}>
        <AppText variant="title">Sign in</AppText>
        <AppText tone="muted">
          Enter your email and we&apos;ll send you a one-time code. No password needed. New here?
          The same step creates your account.
        </AppText>
      </View>
      <TextField
        label="Email"
        placeholder="you@example.com"
        value={email}
        onChangeText={(text) => {
          setEmail(text);
          if (error) setError(null);
        }}
        error={error}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        inputMode="email"
        returnKeyType="send"
        onSubmitEditing={submit}
        editable={!submitting}
        autoFocus
      />
      <Button title="Send code" onPress={submit} loading={submitting} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { justifyContent: 'center', gap: spacing.xl },
  intro: { gap: spacing.sm },
});
