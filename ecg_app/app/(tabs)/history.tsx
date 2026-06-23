import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { onAuthStateChanged } from 'firebase/auth';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View
} from 'react-native';
import { useTheme } from '../../context/ThemeContext';
import { auth, db } from '../../services/firebase';

const LABEL_INFO: Record<string, { label: string; color: string }> = {
  NORM: { label: 'Normal',               color: '#10b981' },
  MI  : { label: 'Miyokard Enfarktüsü', color: '#ef4444' },
  STTC: { label: 'ST/T Değişikliği',    color: '#f59e0b' },
  CD  : { label: 'İletim Bozukluğu',    color: '#a78bfa' },
  HYP : { label: 'Hipertrofi',          color: '#3b82f6' },
};

const MODE_LABEL: Record<string, string> = {
  predict    : 'Tam Analiz',
  reconstruct: 'Sinyal Tamamlama',
  classify   : 'Tanı',
};

export default function HistoryScreen() {
  const [records, setRecords] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [user,    setUser]    = useState(auth.currentUser);
  const { colors } = useTheme();

  // Auth state izle
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      if (!u) setLoading(false);
    });
    return unsub;
  }, []);

  // Ekrana her dönüşte listeyi yenile
  useFocusEffect(
    useCallback(() => {
      if (!user) { setLoading(false); return; }
      setLoading(true);
      fetchHistory();
    }, [user])
  );

  const fetchHistory = async () => {
    try {
      const q    = query(
        collection(db, 'results'),
        where('uid', '==', user!.uid)
      );
      const snap = await getDocs(q);
      const docs = snap.docs
        .map(d => ({ id: d.id, ...(d.data() as any) }))
        .sort((a: any, b: any) =>
          (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)
        );
      setRecords(docs);
    } catch (e) {
      console.log('Firestore erişim hatası:', e);
    } finally {
      setLoading(false);
    }
  };

  // Giriş yapılmamış
  if (!user) return (
    <View style={[styles.centered, { backgroundColor: colors.bg }]}>
      <Ionicons name="time-outline" size={56} color={colors.border} />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>
        Geçmiş için giriş yapın
      </Text>
      <Text style={[styles.emptySub, { color: colors.textSub }]}>
        Analizlerinizi kaydetmek ve geçmişi görmek için hesabınıza giriş yapın.
      </Text>
      <TouchableOpacity
        style={[styles.actionBtn, { backgroundColor: colors.accent }]}
        onPress={() => router.push('/auth/login')}
      >
        <Text style={[styles.actionBtnText, { color: colors.bg }]}>Giriş Yap</Text>
      </TouchableOpacity>
    </View>
  );

  // Yükleniyor
  if (loading) return (
    <View style={[styles.centered, { backgroundColor: colors.bg }]}>
      <ActivityIndicator size="large" color={colors.accent} />
    </View>
  );

  // Kayıt yok
  if (records.length === 0) return (
    <View style={[styles.centered, { backgroundColor: colors.bg }]}>
      <Ionicons name="document-outline" size={56} color={colors.border} />
      <Text style={[styles.emptyTitle, { color: colors.text }]}>Henüz analiz yok</Text>
      <Text style={[styles.emptySub, { color: colors.textSub }]}>
        İlk analizinizi yapın ve sonuçları buradan takip edin.
      </Text>
      <TouchableOpacity
        style={[styles.actionBtn, { borderWidth: 1, borderColor: colors.accent }]}
        onPress={() => router.replace('/(tabs)')}
      >
        <Text style={[styles.actionBtnText, { color: colors.accent }]}>Analiz Yap</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
    >
      <Text style={[styles.title, { color: colors.text }]}>Geçmiş Analizler</Text>
      <Text style={[styles.sub,   { color: colors.textSub }]}>{records.length} kayıt</Text>

      {records.map((rec) => {
        const detectedKeys = Object.keys(rec.detected ?? {});
        const date = rec.createdAt?.toDate?.()?.toLocaleDateString('tr-TR', {
          day: '2-digit', month: 'long', year: 'numeric',
          hour: '2-digit', minute: '2-digit',
        }) ?? '—';

        return (
          <TouchableOpacity
            key={rec.id}
            style={[styles.card, {
              backgroundColor: colors.card,
              borderColor    : colors.border,
            }]}
            onPress={() => router.push(`/history/${rec.id}`)}
          >
            {/* Üst satır: mod + tarih */}
            <View style={styles.cardHeader}>
              <View style={[styles.modeBadge, { backgroundColor: colors.accent + '22' }]}>
                <Text style={[styles.modeText, { color: colors.accent }]}>
                  {MODE_LABEL[rec.mode] ?? rec.mode}
                </Text>
              </View>
              <Text style={[styles.dateText, { color: colors.textSub }]}>{date}</Text>
            </View>

            {/* Hasta */}
            <Text style={[styles.patientText, { color: colors.textSub }]}>
              {rec.age} yaş  •  {rec.sex === 0 ? 'Erkek' : 'Kadın'}
            </Text>

            {/* Etiketler */}
            <View style={styles.tagsRow}>
              {rec.mode === 'reconstruct' ? (
                <View style={{ width: '100%' }}>
                  <View style={styles.leadFlow}>
                    {['I', 'II', 'V3'].map(l => (
                      <View key={l} style={[styles.leadPill, {
                        backgroundColor: '#a78bfa22',
                        borderColor    : '#a78bfa55',
                      }]}>
                        <Text style={[styles.leadPillText, { color: '#a78bfa' }]}>{l}</Text>
                      </View>
                    ))}
                    <Ionicons name="arrow-forward" size={14} color="#64748b" />
                    <View style={[styles.leadPill, {
                      backgroundColor: '#00d4ff22',
                      borderColor    : '#00d4ff55',
                      flexDirection  : 'row',
                      alignItems     : 'center',
                    }]}>
                      <Ionicons name="pulse" size={11} color="#00d4ff" />
                      <Text style={[styles.leadPillText, { color: '#00d4ff', marginLeft: 3 }]}>
                        12 lead
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.reconNote, { color: colors.textSub }]}>
                    Tanı yapılmadı — yalnızca sinyal tamamlama
                  </Text>
                </View>
              ) : detectedKeys.length > 0 ? (
                detectedKeys.map(k => (
                  <View key={k} style={[styles.tag, {
                    backgroundColor: (LABEL_INFO[k]?.color ?? '#64748b') + '22',
                    borderColor    : (LABEL_INFO[k]?.color ?? '#64748b') + '55',
                  }]}>
                    <Text style={[styles.tagText, { color: LABEL_INFO[k]?.color ?? '#64748b' }]}>
                      {LABEL_INFO[k]?.label ?? k}
                    </Text>
                  </View>
                ))
              ) : (
                <View style={[styles.tag, {
                  backgroundColor: '#10b98122',
                  borderColor    : '#10b98155',
                  flexDirection  : 'row',
                  alignItems     : 'center',
                  gap            : 4,
                }]}>
                  <Ionicons name="checkmark-circle" size={13} color="#10b981" />
                  <Text style={[styles.tagText, { color: '#10b981' }]}>Normal</Text>
                </View>
              )}
            </View>

            {/* Detay ok */}
            <View style={[styles.detailRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.detailText, { color: colors.textSub }]}>Detayı gör</Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textSub} />
            </View>

          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered      : { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  emptyTitle    : { fontSize: 18, fontWeight: 'bold', marginTop: 16, textAlign: 'center' },
  emptySub      : { fontSize: 14, textAlign: 'center', marginTop: 8, lineHeight: 20 },
  actionBtn     : { borderRadius: 12, paddingHorizontal: 24,
                    paddingVertical: 12, marginTop: 24 },
  actionBtnText : { fontWeight: 'bold', fontSize: 15 },
  title         : { fontSize: 24, fontWeight: 'bold', marginTop: 16 },
  sub           : { fontSize: 14, marginBottom: 20, marginTop: 4 },
  card          : { borderRadius: 16, borderWidth: 1, padding: 16, marginBottom: 12 },
  cardHeader    : { flexDirection: 'row', justifyContent: 'space-between',
                    alignItems: 'center', marginBottom: 8 },
  modeBadge     : { borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  modeText      : { fontSize: 12, fontWeight: '600' },
  dateText      : { fontSize: 12 },
  patientText   : { fontSize: 13, marginBottom: 10 },
  tagsRow       : { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  tag           : { borderRadius: 6, borderWidth: 1,
                    paddingHorizontal: 10, paddingVertical: 4 },
  tagText       : { fontSize: 12, fontWeight: '600' },
  detailRow     : { flexDirection: 'row', justifyContent: 'flex-end',
                    alignItems: 'center', gap: 4,
                    borderTopWidth: 1, paddingTop: 10, marginTop: 2 },
  detailText    : { fontSize: 12 },
  leadFlow      : { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  leadPill      : { borderRadius: 5, borderWidth: 1,
                    paddingHorizontal: 8, paddingVertical: 3 },
  leadPillText  : { fontSize: 11, fontWeight: '700' },
  reconNote     : { fontSize: 12, marginTop: 2 },
});