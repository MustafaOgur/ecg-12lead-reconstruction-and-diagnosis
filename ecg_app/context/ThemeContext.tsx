import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useState,
} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';

type Theme = 'dark' | 'light';

interface ThemeColors {
  bg: string;
  bg2: string;
  card: string;
  border: string;
  text: string;
  textSub: string;
  accent: string;
  tabBar: string;
}

const DARK: ThemeColors = {
  bg: '#0a0e1a',
  bg2: '#111827',
  card: '#111827',
  border: '#1e2d4a',
  text: '#ffffff',
  textSub: '#64748b',
  accent: '#00d4ff',
  tabBar: '#0f1525',
};

const LIGHT: ThemeColors = {
  bg: '#f1f5f9',
  bg2: '#ffffff',
  card: '#ffffff',
  border: '#e2e8f0',
  text: '#0f172a',
  textSub: '#64748b',
  accent: '#0284c7',
  tabBar: '#ffffff',
};

interface ThemeCtx {
  theme: Theme;
  colors: ThemeColors;
  toggle: () => void;
}

const ThemeContext = createContext<ThemeCtx>({
  theme: 'dark',
  colors: DARK,
  toggle: () => {},
});

const STORAGE_KEY = '@app_theme';

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>('dark');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadTheme = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem(STORAGE_KEY);

        if (savedTheme === 'dark' || savedTheme === 'light') {
          setTheme(savedTheme);
        }
      } catch (e) {
        console.log('Theme load error:', e);
      } finally {
        setLoading(false);
      }
    };

    loadTheme();
  }, []);

  const toggle = async () => {
    try {
      const newTheme = theme === 'dark' ? 'light' : 'dark';

      setTheme(newTheme);

      await AsyncStorage.setItem(STORAGE_KEY, newTheme);
    } catch (e) {
      console.log('Theme save error:', e);
    }
  };

  if (loading) return null;

  return (
    <ThemeContext.Provider
      value={{
        theme,
        colors: theme === 'dark' ? DARK : LIGHT,
        toggle,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);