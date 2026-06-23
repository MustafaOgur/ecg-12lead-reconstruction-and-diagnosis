import { router } from 'expo-router';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform,
  StyleSheet,
  Text, TextInput, TouchableOpacity,
  View
} from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { auth } from '../../services/firebase';

export default function RegisterScreen() {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const { colors } = useTheme();

  const handleRegister = async () => {
    if (!email || !password || !confirm) { setError('Tüm alanları doldurun'); return; }
    if (password !== confirm) { setError('Şifreler eşleşmiyor'); return; }
    if (password.length < 6)  { setError('Şifre en az 6 karakter olmalı'); return; }
    setLoading(true); setError('');
    try {
      await createUserWithEmailAndPassword(auth, email, password);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError('Bu email zaten kullanımda');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.inner}>
        <View style={styles.header}>
          <Text style={[styles.title, { color: colors.text }]}>Kayıt Ol</Text>
          <Text style={[styles.sub, { color: colors.textSub }]}>Yeni hesap oluşturun</Text>
        </View>

        <View style={styles.form}>
          {['Email', 'Şifre', 'Şifre Tekrar'].map((ph, i) => (
            <TextInput
              key={ph}
              style={[styles.input, {
                backgroundColor: colors.card,
                borderColor    : colors.border,
                color          : colors.text,
              }]}
              placeholder={ph}
              placeholderTextColor={colors.textSub}
              value={[email, password, confirm][i]}
              onChangeText={[setEmail, setPassword, setConfirm][i]}
              autoCapitalize="none"
              keyboardType={i === 0 ? 'email-address' : 'default'}
              secureTextEntry={i > 0}
            />
          ))}

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.btn, { backgroundColor: colors.accent }]}
            onPress={handleRegister}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={colors.bg} />
              : <Text style={[styles.btnText, { color: colors.bg }]}>Kayıt Ol</Text>
            }
          </TouchableOpacity>

          <TouchableOpacity style={styles.btnGhost} onPress={() => router.back()}>
            <Text style={[styles.btnGhostText, { color: colors.textSub }]}>
              ← Giriş ekranına dön
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  inner        : { flex: 1, justifyContent: 'center', padding: 28 },
  header       : { alignItems: 'center', marginBottom: 48 },
  title        : { fontSize: 36, fontWeight: 'bold' },
  sub          : { fontSize: 15, marginTop: 8 },
  form         : { gap: 12 },
  input        : { borderWidth: 1, borderRadius: 12, padding: 16, fontSize: 15 },
  error        : { color: '#ef4444', fontSize: 13, textAlign: 'center' },
  btn          : { borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  btnText      : { fontWeight: 'bold', fontSize: 16 },
  btnGhost     : { alignItems: 'center', padding: 12 },
  btnGhostText : { fontSize: 14 },
});