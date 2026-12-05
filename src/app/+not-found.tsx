import { Link } from 'expo-router';

import { AppText, Screen } from '@/components';

export default function NotFoundScreen() {
  return (
    <Screen narrow contentStyle={{ justifyContent: 'center', alignItems: 'center' }}>
      <AppText variant="title">Page not found</AppText>
      <AppText tone="muted" align="center">
        This screen doesn&apos;t exist.
      </AppText>
      <Link href="/">
        <AppText tone="primary">Go to the home screen</AppText>
      </Link>
    </Screen>
  );
}
