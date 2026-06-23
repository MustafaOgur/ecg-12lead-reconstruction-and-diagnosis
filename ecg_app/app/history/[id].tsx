import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { deleteDoc, doc, getDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator, Alert,
  ScrollView, StyleSheet, Text,
  TouchableOpacity, View
} from 'react-native';
import DiseaseInfoModal from '../../components/DiseaseInfoModal';
import ECGChart from '../../components/ECGChart';
import { useTheme } from '../../context/ThemeContext';
import { db } from '../../services/firebase';

const LABEL_INFO: Record<string, { label: string; color: string; desc: string }> = {
  NORM: { label: 'Normal',               color: '#10b981', desc: 'Normal EKG' },
  MI  : { label: 'Miyokard Enfarktüsü', color: '#ef4444', desc: 'Kalp krizi riski' },
  STTC: { label: 'ST/T Değişikliği',    color: '#f59e0b', desc: 'ST/T segment değişikliği' },
  CD  : { label: 'İletim Bozukluğu',    color: '#a78bfa', desc: 'Kardiyak iletim sorunu' },
  HYP : { label: 'Hipertrofi',          color: '#3b82f6', desc: 'Kalp kası büyümesi' },
};

const MODE_LABEL: Record<string, string> = {
  predict    : 'Tam Analiz',
  reconstruct: 'Sinyal Tamamlama',
  classify   : 'Tanı',
};

const LABEL_ORDER = ['NORM', 'MI', 'STTC', 'CD', 'HYP'];

export default function HistoryDetailScreen() {
  const { id }               = useLocalSearchParams<{ id: string }>();
  const [record,          setRecord]          = useState<any>(null);
  const [loading,         setLoading]         = useState(true);
  const [deleting,        setDeleting]        = useState(false);
  const [selectedDisease, setSelectedDisease] = useState<string | null>(null);
  const { colors } = useTheme();

  useEffect(() => { fetchRecord(); }, []);

  const fetchRecord = async () => {
    try {
      const snap = await getDoc(doc(db, 'results', id));
      if (snap.exists()) setRecord({ id: snap.id, ...snap.data() });
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleDelete = () => {
    Alert.alert('Kaydı Sil', 'Bu analiz kaydı kalıcı olarak silinecek. Emin misiniz?', [
      { text: 'İptal', style: 'cancel' },
      {
        text: 'Sil', style: 'destructive',
        onPress: async () => {
          setDeleting(true);
          try {
            await deleteDoc(doc(db, 'results', id));
            router.back();
          } catch (e) { console.error(e); setDeleting(false); }
        }
      }
    ]);
  };

  if (loading) return (
    <View style={[styles.centered, { backgroundColor: colors.bg }]}>
      <ActivityIndicator size="large" color={colors.accent} />
    </View>
  );

  if (!record) return (
    <View style={[styles.centered, { backgroundColor: colors.bg }]}>
      <Text style={{ color: colors.text }}>Kayıt bulunamadı.</Text>
    </View>
  );

  const detectedKeys = Object.keys(record.detected ?? {});
  const onlyNormal   = detectedKeys.length === 1 && detectedKeys[0] === 'NORM';

  const date = record.createdAt?.toDate?.()?.toLocaleDateString('tr-TR', {
    day: '2-digit', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  }) ?? '—';

  return (
    <>
      <ScrollView
        style={{ flex: 1, backgroundColor: colors.bg }}
        contentContainerStyle={{ padding: 24, paddingBottom: 48 }}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.back} onPress={() => router.back()}>
            <Ionicons name="arrow-back" size={22} color={colors.text} />
            <Text style={[styles.backText, { color: colors.text }]}>Geçmiş</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete} disabled={deleting}>
            {deleting
              ? <ActivityIndicator size="small" color="#ef4444" />
              : <Ionicons name="trash-outline" size={22} color="#ef4444" />
            }
          </TouchableOpacity>
        </View>

        {/* Mod + tarih */}
        <View style={styles.infoBadge}>
          <Text style={[styles.infoMode, { color: colors.accent }]}>
            {MODE_LABEL[record.mode] ?? record.mode}
          </Text>
          <Text style={[styles.infoDate, { color: colors.textSub }]}>{date}</Text>
        </View>
        <Text style={[styles.infoPatient, { color: colors.textSub }]}>
          {record.age} yaş  •  {record.sex === 0 ? 'Erkek' : 'Kadın'}
        </Text>

        {/* Tespit kutusu */}
        {record.mode !== 'reconstruct' && detectedKeys.length > 0 && (
          <View style={{ marginBottom: 20 }}>
            {onlyNormal ? (
              <View style={[styles.detectedBox, {
                backgroundColor: '#10b98111',
                borderColor    : '#10b98133',
              }]}>
                <Ionicons name="checkmark-circle" size={16} color="#10b981" />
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

        {/* Sınıflandırma sonuçları */}
        {record.mode !== 'reconstruct' && (
          <>
            <Text style={[styles.sectionTitle, { color: colors.textSub }]}>
              Sınıflandırma Sonuçları
            </Text>
            {LABEL_ORDER
              .filter(key => (record.predictions ?? {})[key] !== undefined)
              .map(key => {
                const prob     = (record.predictions ?? {})[key] as number;
                const info     = LABEL_INFO[key];
                const pct      = Math.round(prob * 100);
                const isDetect = key in (record.detected ?? {});
                return (
                  <View key={key} style={[styles.predCard, {
                    backgroundColor: colors.card,
                    borderColor    : isDetect ? info.color + '66' : colors.border,
                  }]}>
                    <View style={styles.predHeader}>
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
        {record.ecg12lead && <ECGChart leads={record.ecg12lead} />}

        {/* Uyarı */}
        <View style={styles.warning}>
          <Ionicons name="information-circle-outline" size={14} color="#f59e0b" />
          <Text style={styles.warningText}>
            Bu sonuçlar yalnızca bilgilendirme amaçlıdır. Kesin tanı için kardiyologa başvurunuz.
          </Text>
        </View>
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
  centered      : { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header        : { flexDirection: 'row', justifyContent: 'space-between',
                    alignItems: 'center', marginTop: 16, marginBottom: 24 },
  back          : { flexDirection: 'row', alignItems: 'center', gap: 8 },
  backText      : { fontSize: 16 },
  deleteBtn     : { padding: 8 },
  infoBadge     : { flexDirection: 'row', justifyContent: 'space-between',
                    alignItems: 'center', marginBottom: 4 },
  infoMode      : { fontWeight: '600', fontSize: 15 },
  infoDate      : { fontSize: 13 },
  infoPatient   : { fontSize: 14, marginBottom: 16 },
  detectedBox   : { flexDirection: 'row', gap: 8, alignItems: 'center',
                    backgroundColor: '#ef444411', borderRadius: 10,
                    borderWidth: 1, borderColor: '#ef444433', padding: 12 },
  detectedText  : { flex: 1, color: '#ef4444', fontWeight: '600', fontSize: 13 },
  detectedLabel : { fontSize: 11, fontWeight: '600', letterSpacing: 1,
                    textTransform: 'uppercase', marginBottom: 8 },
  chipsRow      : { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip          : { flexDirection: 'row', alignItems: 'center', gap: 6,
                    borderWidth: 1, borderRadius: 20,
                    paddingHorizontal: 12, paddingVertical: 8 },
  chipText      : { fontSize: 13, fontWeight: '600' },
  sectionTitle  : { fontSize: 12, fontWeight: '600', textTransform: 'uppercase',
                    letterSpacing: 1, marginBottom: 10, marginTop: 8 },
  predCard      : { borderRadius: 12, borderWidth: 1, padding: 14, marginBottom: 8 },
  predHeader    : { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  predLabel     : { fontSize: 14, fontWeight: '600' },
  predDesc      : { fontSize: 12, marginTop: 1 },
  predPct       : { fontSize: 18, fontWeight: 'bold' },
  barBg         : { height: 5, borderRadius: 3 },
  barFill       : { height: 5, borderRadius: 3 },
  warning       : { flexDirection: 'row', gap: 8, alignItems: 'flex-start',
                    backgroundColor: '#f59e0b11', borderRadius: 10,
                    borderWidth: 1, borderColor: '#f59e0b33',
                    padding: 12, marginTop: 20 },
  warningText   : { flex: 1, fontSize: 11, color: '#f59e0b', lineHeight: 17 },
});