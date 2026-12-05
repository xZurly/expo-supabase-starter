import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { useAuth } from '@/providers/auth-provider';
import { DataProvider } from '@/providers/data-provider';
import { useTheme } from '@/providers/theme-provider';

export default function AppLayout() {
  const { user } = useAuth();
  const { colors } = useTheme();

  // The root layout only renders this group for signed-in users.
  if (!user) return null;

  return (
    // `key` gives each account a fresh provider: no state survives an account switch.
    <DataProvider key={user.id} userId={user.id}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
          headerStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
          headerTintColor: colors.text,
        }}>
        <Tabs.Screen
          name="index"
          options={{
            title: 'Tasks',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="checkbox-outline" color={color as string} size={size} />
            ),
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Settings',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="settings-outline" color={color as string} size={size} />
            ),
          }}
        />
      </Tabs>
    </DataProvider>
  );
}
