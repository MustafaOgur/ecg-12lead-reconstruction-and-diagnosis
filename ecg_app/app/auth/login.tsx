import { router } from 'expo-router';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform,
  StyleSheet,
  Text, TextInput, TouchableOpacity,
  View
} from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { auth } from '../../services/firebase';


export default function LoginScreen() {
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');
  const { colors } = useTheme();                             

  const handleLogin = async () => {
    if (!email || !password) { setError('Email ve şifre girin'); return; }
    setLoading(true); setError('');
    try {
      await signInWithEmailAndPassword(auth, email, password);
      router.replace('/(tabs)');
    } catch (e: any) {
      setError('Email veya şifre hatalı');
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
          <Text style={[styles.title, { color: colors.text }]}>   
            ECG Analiz
          </Text>
          <Text style={[styles.sub, { color: colors.textSub }]}>  
            Hesabınıza giriş yapın
          </Text>
        </View>

        <View style={styles.form}>
          <TextInput
            style={[styles.input, {                              
              backgroundColor: colors.card,
              borderColor    : colors.border,
              color          : colors.text,
            }]}
            placeholder="Email"
            placeholderTextColor={colors.textSub}                 
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <TextInput
            style={[styles.input, {                               
              backgroundColor: colors.card,
              borderColor    : colors.border,
              color          : colors.text,
            }]}
            placeholder="Şifre"
            placeholderTextColor={colors.textSub}
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <TouchableOpacity
            style={[styles.btn, { backgroundColor: colors.accent }]}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading
              ? <ActivityIndicator color={colors.bg} />               
              : <Text style={[styles.btnText, { color: colors.bg }]}> 
                  Giriş Yap
                </Text>
            }
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btnOutline, { borderColor: colors.accent }]}
            onPress={() => router.push('/auth/register')}
          >
            <Text style={[styles.btnOutlineText, { color: colors.accent }]}>
              Hesap Oluştur
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.btnGhost}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={[styles.btnGhostText, { color: colors.textSub }]}>
              Misafir Olarak Devam Et →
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
  title        : { fontSize: 36, fontWeight: 'bold', letterSpacing: 1 },
  sub          : { fontSize: 15, marginTop: 8 },
  form         : { gap: 12 },
  input        : { borderWidth: 1, borderRadius: 12, padding: 16, fontSize: 15 },
  error        : { color: '#ef4444', fontSize: 13, textAlign: 'center' },
  btn          : { borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8 },
  btnText      : { fontWeight: 'bold', fontSize: 16 },
  btnOutline   : { borderWidth: 1, borderRadius: 12, padding: 16, alignItems: 'center' },
  btnOutlineText: { fontWeight: '600', fontSize: 16 },
  btnGhost     : { alignItems: 'center', padding: 12 },
  btnGhostText : { fontSize: 14 },
});