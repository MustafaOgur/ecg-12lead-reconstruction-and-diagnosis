import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useTheme } from '../../context/ThemeContext';

export default function TabLayout() {
  const { colors } = useTheme();
  return (
    <Tabs
      screenOptions={{
        headerShown          : false,
        tabBarStyle          : { backgroundColor: colors.tabBar,
                                 borderTopColor : colors.border },
        tabBarActiveTintColor  : colors.accent,
        tabBarInactiveTintColor: colors.textSub,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title     : 'Ana Sayfa',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="history"
        options={{
          title     : 'Geçmiş',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="time-outline" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}