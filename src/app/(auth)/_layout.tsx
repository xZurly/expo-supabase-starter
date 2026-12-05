import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    <Stack>
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen
        name="verify"
        options={{ title: 'Enter code', headerBackTitle: 'Back', headerShadowVisible: false }}
      />
    </Stack>
  );
}
