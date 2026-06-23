import { Ionicons } from '@expo/vector-icons';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import DISEASE_INFO from '../assets/diseaseInfo.json';
import { useTheme } from '../context/ThemeContext';

const LABEL_COLORS: Record<string, string> = {
  NORM: '#10b981',
  MI  : '#ef4444',
  STTC: '#f59e0b',
  CD  : '#a78bfa',
  HYP : '#3b82f6',
};

interface Props {
  diseaseKey: string | null;
  onClose   : () => void;
}

export default function DiseaseInfoModal({ diseaseKey, onClose }: Props) {
  const { colors } = useTheme();
  if (!diseaseKey) return null;

  const info  = (DISEASE_INFO as any)[diseaseKey];
  if (!info) return null;

  const color = LABEL_COLORS[diseaseKey] ?? '#64748b';

  return (
    <Modal visible={!!diseaseKey} animationType="slide" transparent statusBarTranslucent>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: colors.bg }]}>

          {/* Handle */}
          <View style={[styles.handle, { backgroundColor: colors.border }]} />

          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color }]}>{info.title}</Text>
              <Text style={[styles.subtitle, { color: colors.textSub }]}>
                {info.subtitle}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={22} color={colors.textSub} />
            </TouchableOpacity>
          </View>

          {/* Sections */}
          <ScrollView
            style={styles.content}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ paddingBottom: 40 }}
          >
            {info.sections.map((section: any, i: number) => (
              <View key={i} style={[styles.section, {
                backgroundColor: colors.card,
                borderColor    : colors.border,
              }]}>
                <View style={styles.sectionHeadRow}>
                  <View style={[styles.dot, { backgroundColor: color }]} />
                  <Text style={[styles.sectionHeading, { color }]}>
                    {section.heading}
                  </Text>
                </View>
                <Text style={[styles.sectionContent, { color: colors.text }]}>
                  {section.content}
                </Text>
              </View>
            ))}

            {/* Uyarı */}
            <View style={[styles.disclaimer, {
              backgroundColor: '#f59e0b11',
              borderColor    : '#f59e0b33',
            }]}>
              <Ionicons name="information-circle-outline" size={14} color="#f59e0b" />
              <Text style={styles.disclaimerText}>
                Bu bilgiler yalnızca genel bilgilendirme amaçlıdır.
                Kesin tanı ve tedavi için kardiyologa başvurunuz.
              </Text>
            </View>
          </ScrollView>

        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay        : { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
                     justifyContent: 'flex-end' },
  sheet          : { borderTopLeftRadius: 24, borderTopRightRadius: 24,
                     maxHeight: '85%', paddingTop: 12 },
  handle         : { width: 40, height: 4, borderRadius: 2,
                     alignSelf: 'center', marginBottom: 16 },
  header         : { flexDirection: 'row', alignItems: 'flex-start',
                     paddingHorizontal: 20, paddingBottom: 16,
                     borderBottomWidth: 1, gap: 12 },
  title          : { fontSize: 20, fontWeight: 'bold' },
  subtitle       : { fontSize: 13, marginTop: 4, lineHeight: 18 },
  closeBtn       : { padding: 4, marginTop: 2 },
  content        : { padding: 16 },
  section        : { borderRadius: 14, borderWidth: 1,
                     padding: 16, marginBottom: 10 },
  sectionHeadRow : { flexDirection: 'row', alignItems: 'center',
                     gap: 8, marginBottom: 8 },
  dot            : { width: 8, height: 8, borderRadius: 4 },
  sectionHeading : { fontSize: 14, fontWeight: '700' },
  sectionContent : { fontSize: 14, lineHeight: 22 },
  disclaimer     : { flexDirection: 'row', gap: 8, alignItems: 'flex-start',
                     borderRadius: 12, borderWidth: 1, padding: 12, marginTop: 4 },
  disclaimerText : { flex: 1, fontSize: 11, color: '#f59e0b', lineHeight: 17 },
});