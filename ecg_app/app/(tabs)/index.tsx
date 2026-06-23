import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { auth } from '../../services/firebase';

export default function HomeScreen() {
  const [user, setUser] = useState<any>(null);
  const { colors, theme, toggle } = useTheme();

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return unsub;
  }, []);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={[styles.greeting, { color: colors.text }]}>
            {user ? 'Merhaba 👋' : 'Hoş Geldiniz'}
          </Text>
          <Text style={[styles.email, { color: colors.textSub }]}>
            {user ? user.email : 'Misafir kullanıcı'}
          </Text>
        </View>

        <View style={styles.headerRight}>
          {/* Tema toggle */}
          <TouchableOpacity
            style={[styles.themeBtn, { backgroundColor: colors.card,
                                        borderColor    : colors.border }]}
            onPress={toggle}
          >
            <Ionicons
              name={theme === 'dark' ? 'sunny-outline' : 'moon-outline'}
              size={18}
              color={colors.accent}
            />
          </TouchableOpacity>

          {user
            ? (
              <TouchableOpacity
                style={styles.logoutBtn}
                onPress={() => auth.signOut()}
              >
                <Ionicons name="log-out-outline" size={22} color="#ef4444" />
              </TouchableOpacity>
            )
            : (
              <TouchableOpacity
                style={[styles.loginBtn, { backgroundColor: colors.accent }]}
                onPress={() => router.push('/auth/login')}
              >
                <Text style={[styles.loginBtnText, { color: colors.bg }]}>Giriş Yap</Text>
              </TouchableOpacity>
            )
          }
        </View>
      </View>

      {/* Hero */}
      <View style={styles.hero}>
        <Ionicons name="heart-circle" size={64} color={colors.accent} />
        <Text style={[styles.heroTitle, { color: colors.text }]}>ReconDx</Text>
        <Text style={[styles.heroSub, { color: colors.textSub }]}>Sinyal Tamamlama & Kardiyak Sınıflandırma</Text>
      </View>

      {/* Analiz kartları */}
      <Text style={[styles.sectionTitle, { color: colors.textSub }]}>Mod Seç</Text>

      {[
        { mode: 'predict',     icon: 'flash',  color: colors.accent, title: 'Tam Analiz',       sub: '3-lead  girin, 12-lead + 5 tanı alın' },
        { mode: 'reconstruct', icon: 'pulse',  color: '#a78bfa',     title: 'Sinyal Tamamlama', sub: '3-lead  girin, 12-lead alın' },
        { mode: 'classify',    icon: 'medkit', color: '#10b981',     title: 'Tanı',             sub: '12-lead girin, 5 tanı alın' },
      ].map(item => (
        <TouchableOpacity
          key={item.mode}
          style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
          onPress={() => router.push({ pathname: '/analysis', params: { mode: item.mode } })}
        >
          <Ionicons name={item.icon as any} size={28} color={item.color} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.cardTitle, { color: colors.text }]}>{item.title}</Text>
            <Text style={[styles.cardSub,   { color: colors.textSub }]}>{item.sub}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textSub} />
        </TouchableOpacity>
      ))}

      {/* Uyarı */}
      <View style={[styles.warning, { backgroundColor: '#f59e0b11', borderColor: '#f59e0b33' }]}>
        <Ionicons name="information-circle-outline" size={16} color="#f59e0b" />
        <Text style={styles.warningText}>
          Bu sistem tıbbi tanı aracı değildir. Sonuçlar yalnızca bilgilendirme amaçlıdır.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  header     : { flexDirection: 'row', justifyContent: 'space-between',
                 alignItems: 'center', marginBottom: 32, marginTop: 16 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  greeting   : { fontSize: 20, fontWeight: 'bold' },
  email      : { fontSize: 13, marginTop: 2 },
  themeBtn   : { width: 36, height: 36, borderRadius: 18, borderWidth: 1,
                 alignItems: 'center', justifyContent: 'center' },
  loginBtn   : { borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7 },
  loginBtnText: { fontWeight: 'bold', fontSize: 13 },
  logoutBtn  : { padding: 8 },

  hero       : { alignItems: 'center', marginBottom: 40 },
  heroTitle  : { fontSize: 28, fontWeight: 'bold', marginTop: 12 },
  heroSub    : { fontSize: 15, marginTop: 4 },

  sectionTitle: { fontSize: 12, fontWeight: '600', letterSpacing: 1,
                  textTransform: 'uppercase', marginBottom: 12 },

  card       : {
    flexDirection: 'row', alignItems: 'center', gap: 16,
    borderRadius: 16, borderWidth: 1, padding: 18, marginBottom: 12,
  },
  cardTitle  : { fontSize: 16, fontWeight: '600' },
  cardSub    : { fontSize: 13, marginTop: 3 },

  warning    : {
    flexDirection: 'row', gap: 8, alignItems: 'flex-start',
    borderRadius: 12, borderWidth: 1, padding: 14, marginTop: 24,
  },
  warningText: { flex: 1, fontSize: 12, color: '#f59e0b', lineHeight: 18 },
});