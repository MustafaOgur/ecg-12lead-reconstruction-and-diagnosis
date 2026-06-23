import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DiseaseInfoModal from '../components/DiseaseInfoModal';
import ECGChart from '../components/ECGChart';
import { useTheme } from '../context/ThemeContext';
import { auth, db } from '../services/firebase';

const LABEL_INFO: Record<string, { label: string; color: string; icon: string; desc: string }> = {
  NORM: { label: 'Normal',               color: '#10b981', icon: 'checkmark-circle', desc: 'Normal EKG' },
  MI  : { label: 'Miyokard Enfarktüsü', color: '#ef4444', icon: 'warning',          desc: 'Kalp krizi riski' },
  STTC: { label: 'ST/T Değişikliği',    color: '#f59e0b', icon: 'alert-circle',     desc: 'ST/T segment değişikliği' },
  CD  : { label: 'İletim Bozukluğu',    color: '#a78bfa', icon: 'git-branch',       desc: 'Kardiyak iletim sorunu' },
  HYP : { label: 'Hipertrofi',          color: '#3b82f6', icon: 'trending-up',      desc: 'Kalp kası büyümesi' },
};

const LABEL_ORDER = ['NORM', 'MI', 'STTC', 'CD', 'HYP'];

export default function ResultScreen() {
  const { mode, data, age, sex } = useLocalSearchParams<{
    mode: string; data: string; age: string; sex: string;
  }>();
  const { colors } = useTheme();
  const [saved,           setSaved]           = useState(false);
  const [saving,          setSaving]          = useState(false);
  const [selectedDisease, setSelectedDisease] = useState<string | null>(null);
  const user = auth.currentUser;

  const parsed      = data ? JSON.parse(data) : {};
  const predictions = parsed.predictions ?? {};
  const recon12     = parsed.reconstructed_12lead ?? null;

  const rawDetected     = parsed.detected ?? {};
  const hasOtherDisease = Object.keys(rawDetected).some(k => k !== 'NORM');
  const detected        = hasOtherDisease
    ? Object.fromEntries(Object.entries(rawDetected).filter(([k]) => k !== 'NORM'))
    : rawDetected;

  const detectedKeys = Object.keys(detected);
  const onlyNormal   = detectedKeys.length === 1 && detectedKeys[0] === 'NORM';

  const handleSave = async () => {
    if (!user) { router.push('/auth/login'); return; }
    setSaving(true);
    try {
      await addDoc(collection(db, 'results'), {
        uid      : user.uid,
        mode, age: Number(age), sex: Number(sex),
        predictions, detected,
        ecg12lead: recon12 ?? null,
        createdAt: serverTimestamp(),
      });
      setSaved(true);
    } catch (e) { console.error(e); }
    finally { setSaving(false); }
  };

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
      >
        {/* Geri */}
        <TouchableOpacity style={styles.back} onPress={() => router.back()}>
          <Ionicons name="arrow-back" size={22} color={colors.text} />
          <Text style={[styles.backText, { color: colors.text }]}>Geri</Text>
        </TouchableOpacity>

        {/* Başlık */}
        <Text style={[styles.title, { color: colors.text }]}>Analiz Sonucu</Text>
        <Text style={[styles.sub,   { color: colors.textSub }]}>
          Yaş: {age}  •  {sex === '0' ? 'Erkek' : 'Kadın'}
        </Text>

        {/* Tespit kutusu */}
        {mode !== 'reconstruct' && detectedKeys.length > 0 && (
          <View style={{ marginBottom: 24 }}>
            {onlyNormal ? (
              <View style={[styles.detectedBox, {
                backgroundColor: '#10b98111',
                borderColor    : '#10b98133',
              }]}>
                <Ionicons name="checkmark-circle" size={18} color="#10b981" />
                <Text style={[styles.detectedText, { color: '#10b981' }]}>
                  Normal EKG — Patoloji tespit edilmedi
                </Text>
              </View>
            ) : (
              <>
                <Text style={[styles.detectedLabel, { color: colors.textSub }]}>
                  TESPİT EDİLEN DURUMLAR
                </Text>
                <View style={styles.chipsRow}>
                  {detectedKeys.map(k => (
                    <TouchableOpacity
                      key={k}
                      onPress={() => setSelectedDisease(k)}
                      style={[styles.chip, {
                        backgroundColor: (LABEL_INFO[k]?.color ?? '#64748b') + '22',
                        borderColor    : (LABEL_INFO[k]?.color ?? '#64748b') + '66',
                      }]}
                    >
                      <Ionicons name="warning" size={13}
                        color={LABEL_INFO[k]?.color ?? '#64748b'} />
                      <Text style={[styles.chipText,
                        { color: LABEL_INFO[k]?.color ?? '#64748b' }]}>
                        {LABEL_INFO[k]?.label ?? k}
                      </Text>
                      <Ionicons name="chevron-forward" size={13}
                        color={LABEL_INFO[k]?.color ?? '#64748b'} />
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}
          </View>
        )}

        {/* Reconstruct bilgi mesajı */}
        {mode === 'reconstruct' && (
          <View style={[styles.reconInfo, {
            backgroundColor: '#a78bfa11',
            borderColor    : '#a78bfa33',
          }]}>
            <Ionicons name="pulse" size={18} color="#a78bfa" />
            <Text style={styles.reconInfoText}>
              3 lead sinyal 12 leade tamamlandı. Tanı yapılmadı.
            </Text>
          </View>
        )}

        {/* Sınıflandırma sonuçları */}
        {mode !== 'reconstruct' && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.textSub }]}>
              Sınıflandırma Sonuçları
            </Text>
            {LABEL_ORDER
              .filter(key => predictions[key] !== undefined)
              .map(key => {
                const prob     = predictions[key] as number;
                const info     = LABEL_INFO[key];
                const pct      = Math.round(prob * 100);
                const isDetect = key in detected;
                return (
                  <View key={key} style={[styles.predCard, {
                    backgroundColor: colors.card,
                    borderColor    : isDetect ? info.color + '66' : colors.border,
                  }]}>
                    <View style={styles.predHeader}>
                      <Ionicons name={info.icon as any} size={20} color={info.color} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.predLabel, { color: colors.text }]}>{info.label}</Text>
                        <Text style={[styles.predDesc,  { color: colors.textSub }]}>{info.desc}</Text>
                      </View>
                      <Text style={[styles.predPct, { color: info.color }]}>{pct}%</Text>
                    </View>
                    <View style={[styles.barBg, { backgroundColor: colors.border }]}>
                      <View style={[styles.barFill,
                        { width: `${pct}%`, backgroundColor: info.color }]} />
                    </View>
                  </View>
                );
              })
            }
          </>
        )}

        {/* EKG grafiği */}
        {recon12 && <ECGChart leads={recon12} />}

        {/* Kaydet */}
        {!saved
          ? (
            <TouchableOpacity
              style={[styles.saveBtn, {
                backgroundColor: colors.accent,
                opacity        : saving ? 0.6 : 1,
              }]}
              onPress={handleSave}
              disabled={saving}
            >
              <Ionicons
                name={user ? 'bookmark' : 'log-in-outline'}
                size={20} color={colors.bg}
              />
              <Text style={[styles.saveBtnText, { color: colors.bg }]}>
                {saving ? 'Kaydediliyor...' : user ? 'Sonucu Kaydet' : 'Kaydetmek için Giriş Yap'}
              </Text>
            </TouchableOpacity>
          )
          : (
            <View style={styles.savedBox}>
              <Ionicons name="checkmark-circle" size={20} color="#10b981" />
              <Text style={[styles.savedText, { color: '#10b981' }]}>Kaydedildi</Text>
            </View>
          )
        }

        {/* Uyarı */}
        <View style={styles.warning}>
          <Ionicons name="information-circle-outline" size={16} color="#f59e0b" />
          <Text style={styles.warningText}>
            Bu sonuçlar yalnızca bilgilendirme amaçlıdır. Kesin tanı için kardiyologa başvurunuz.
          </Text>
        </View>

        {/* Ana sayfaya dön */}
        <TouchableOpacity style={styles.homeBtn} onPress={() => router.replace('/(tabs)')}>
          <Text style={[styles.homeBtnText, { color: colors.textSub }]}>Ana Sayfaya Dön</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Hastalık bilgi modalı */}
      <DiseaseInfoModal
        diseaseKey={selectedDisease}
        onClose={() => setSelectedDisease(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  back          : { flexDirection: 'row', alignItems: 'center', gap: 8,
                    marginTop: 16, marginBottom: 24 },
  backText      : { fontSize: 16 },
  title         : { fontSize: 26, fontWeight: 'bold', marginBottom: 4 },
  sub           : { fontSize: 14, marginBottom: 20 },
  detectedBox   : { flexDirection: 'row', gap: 10, alignItems: 'center',
                    backgroundColor: '#ef444411', borderRadius: 12,
                    borderWidth: 1, borderColor: '#ef444433', padding: 14 },
  detectedText  : { flex: 1, color: '#ef4444', fontWeight: '600', fontSize: 14 },
  detectedLabel : { fontSize: 11, fontWeight: '600', letterSpacing: 1,
                    textTransform: 'uppercase', marginBottom: 8 },
  chipsRow      : { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip          : { flexDirection: 'row', alignItems: 'center', gap: 6,
                    borderWidth: 1, borderRadius: 20,
                    paddingHorizontal: 12, paddingVertical: 8 },
  chipText      : { fontSize: 13, fontWeight: '600' },
  reconInfo     : { flexDirection: 'row', gap: 10, alignItems: 'center',
                    borderRadius: 12, borderWidth: 1,
                    padding: 14, marginBottom: 20 },
  reconInfoText : { flex: 1, color: '#a78bfa', fontSize: 14, fontWeight: '600' },
  sectionTitle  : { fontSize: 13, fontWeight: '600', textTransform: 'uppercase',
                    letterSpacing: 1, marginBottom: 12 },
  predCard      : { borderRadius: 14, borderWidth: 1, padding: 16, marginBottom: 10 },
  predHeader    : { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  predLabel     : { fontSize: 15, fontWeight: '600' },
  predDesc      : { fontSize: 12, marginTop: 1 },
  predPct       : { fontSize: 20, fontWeight: 'bold' },
  barBg         : { height: 6, borderRadius: 3 },
  barFill       : { height: 6, borderRadius: 3 },
  saveBtn       : { flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
                    gap: 10, borderRadius: 14, padding: 16, marginTop: 16 },
  saveBtnText   : { fontWeight: 'bold', fontSize: 16 },
  savedBox      : { flexDirection: 'row', alignItems: 'center',
                    justifyContent: 'center', gap: 8, padding: 16, marginTop: 16 },
  savedText     : { fontWeight: 'bold', fontSize: 16 },
  warning       : { flexDirection: 'row', gap: 8, alignItems: 'flex-start',
                    backgroundColor: '#f59e0b11', borderRadius: 12,
                    borderWidth: 1, borderColor: '#f59e0b33',
                    padding: 14, marginTop: 20 },
  warningText   : { flex: 1, fontSize: 12, color: '#f59e0b', lineHeight: 18 },
  homeBtn       : { alignItems: 'center', padding: 16, marginTop: 8 },
  homeBtnText   : { fontSize: 15 },
});