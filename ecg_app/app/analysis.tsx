import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Animated,
  Dimensions, ScrollView, StyleSheet,
  Text, TextInput, TouchableOpacity, View,
} from 'react-native';
import Svg, { Line, Path, Rect } from 'react-native-svg';
import SAMPLE_ECGS from '../assets/sample_ecgs.json';
import { ENDPOINTS } from '../constants/api';
import { useTheme } from '../context/ThemeContext';

const SCREEN_W         = Dimensions.get('window').width;
const CHART_W          = SCREEN_W - 48;
const PAD_L            = 36;
const PAD_R            = 8;
const PAD_T            = 10;
const PAD_B            = 8;
const SUPERCLASSES     = ['NORM', 'MI', 'STTC', 'CD', 'HYP'];
const LEADS_3          = ['I', 'II', 'V3'];
const LEADS_12         = ['I','II','III','AVR','AVL','AVF','V1','V2','V3','V4','V5','V6'];
const RECORD_DURATION  = 8000;
const TICK_MS          = 50;
const SAMPLES_PER_TICK = Math.floor(1000 / (RECORD_DURATION / TICK_MS));

type Stage = 'input' | 'connecting' | 'recording' | 'analyzing';

const MODE_INFO = {
  predict    : {
    title  : 'Tam Analiz',
    color  : '#00d4ff',
    sub    : '3-lead gir, 12-lead tamamla + tanı al',
    btnText: 'Analiz Et',
  },
  reconstruct: {
    title  : 'Sinyal Tamamlama',
    color  : '#a78bfa',
    sub    : '3-lead gir, 12-lead sinyal oluştur',
    btnText: 'Tamamla ve Görüntüle',
  },
  classify   : {
    title  : 'Tanı',
    color  : '#10b981',
    sub    : '12-lead sinyal ile 5 sınıf tanı',
    btnText: 'Tanı Al',
  },
};

const ANALYZE_STEPS: Record<string, string[]> = {
  predict    : ['Sinyal ön işleme', 'ReconNet (3→12 lead)', 'HybridClassifier'],
  reconstruct: ['Sinyal ön işleme', 'ReconNet (3→12 lead)'],
  classify   : ['Sinyal ön işleme', 'HybridClassifier'],
};

// ── Canlı EKG şeridi ──────────────────────────────────────────────────────
function LiveStrip({
  name, data, progress, isDark, stripH = 80,
}: {
  name: string; data: number[];
  progress: number; isDark: boolean;
  stripH?: number;
}) {
  const drawW   = CHART_W - PAD_L - PAD_R;
  const drawH   = stripH - PAD_T - PAD_B;
  const visible = data.slice(0, progress);

  const GRID_S  = isDark ? 'rgba(255,100,100,0.15)' : '#f5c0c0';
  const GRID_B  = isDark ? 'rgba(255,100,100,0.40)' : '#e88888';
  const SIG_CLR = isDark ? '#ffffff' : '#1a1a1a';
  const BG_CLR  = isDark ? '#0d1117' : '#fff9f9';
  const sPx     = drawW / 250;

  if (visible.length < 2) return (
    <Svg width={CHART_W} height={stripH}>
      <Rect x={PAD_L} y={PAD_T} width={drawW} height={drawH} fill={BG_CLR} />
    </Svg>
  );

  const min   = Math.min(...data);
  const max   = Math.max(...data);
  const range = max - min || 1;
  const pts   = visible.map((v, i) => {
    const x = PAD_L + (i / 999) * drawW;
    const y = PAD_T + (1 - (v - min) / range) * drawH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const hLines = [], vLines = [];
  for (let y = PAD_T; y <= stripH - PAD_B; y += sPx) {
    const big = Math.round((y - PAD_T) / sPx) % 5 === 0;
    hLines.push(<Line key={`h${y.toFixed(0)}`}
      x1={PAD_L} y1={y} x2={CHART_W - PAD_R} y2={y}
      stroke={big ? GRID_B : GRID_S}
      strokeWidth={big ? 0.8 : 0.4} />);
  }
  for (let x = PAD_L; x <= CHART_W - PAD_R; x += sPx) {
    const big = Math.round((x - PAD_L) / sPx) % 5 === 0;
    vLines.push(<Line key={`v${x.toFixed(0)}`}
      x1={x} y1={PAD_T} x2={x} y2={stripH - PAD_B}
      stroke={big ? GRID_B : GRID_S}
      strokeWidth={big ? 0.8 : 0.4} />);
  }

  return (
    <View style={{ marginBottom: 2 }}>
      <Svg width={CHART_W} height={stripH}>
        <Rect x={PAD_L} y={PAD_T} width={drawW} height={drawH} fill={BG_CLR} />
        {hLines}{vLines}
        <Path d={`M ${pts.join(' L ')}`}
          stroke={SIG_CLR} strokeWidth="1.2" fill="none" />
      </Svg>
      <Text style={[styles.leadLabel, { color: isDark ? '#94a3b8' : '#555' }]}>
        {name}
      </Text>
    </View>
  );
}

// ── Ana ekran ─────────────────────────────────────────────────────────────
export default function AnalysisScreen() {
  const { mode }          = useLocalSearchParams<{ mode: string }>();
  const info              = MODE_INFO[mode as keyof typeof MODE_INFO] ?? MODE_INFO.predict;
  const { colors, theme } = useTheme();
  const isDark            = theme === 'dark';
  const is12LeadMode      = mode === 'classify';

  const [age,               setAge]               = useState('');
  const [sex,               setSex]               = useState<0 | 1 | null>(null);
  const [selectedLabel,     setSelectedLabel]      = useState('NORM');
  const [selectedSampleIdx, setSelectedSampleIdx]  = useState(0);
  const [stage,             setStage]              = useState<Stage>('input');
  const [progress,          setProgress]           = useState(0);
  const [signalData,        setSignalData]         = useState<number[][]>(Array(12).fill([]));
  const [heartRate,         setHeartRate]          = useState(72);

  const intervalRef = useRef<any>(null);
  const pulseAnim   = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    setSelectedSampleIdx(0);
    const samples  = (SAMPLE_ECGS as any).samples;
    const matching = samples.filter((s: any) => s.label === selectedLabel);
    if (!matching[0]) return;
    setAge(String(Math.round(matching[0].age)));
    setSex(matching[0].sex as 0 | 1);
  }, [selectedLabel]);

  useEffect(() => {
    const samples  = (SAMPLE_ECGS as any).samples;
    const matching = samples.filter((s: any) => s.label === selectedLabel);
    if (!matching[selectedSampleIdx]) return;
    const pick = matching[selectedSampleIdx];
    setAge(String(Math.round(pick.age)));
    setSex(pick.sex as 0 | 1);
  }, [selectedSampleIdx]);

  useEffect(() => {
    if (stage !== 'recording') return;
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.3, duration: 200, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1.0, duration: 400, useNativeDriver: true }),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, [stage]);

  const startRecording = () => {
    if (!age || isNaN(Number(age))) {
      Alert.alert('Hata', 'Geçerli bir yaş girin'); return;
    }
    if (sex === null) {
      Alert.alert('Hata', 'Cinsiyet seçin'); return;
    }

    const samples  = (SAMPLE_ECGS as any).samples;
    const matching = samples.filter((s: any) => s.label === selectedLabel);
    const pick     = matching[selectedSampleIdx] ?? matching[0];

    // Tanı modunda 12-lead, diğerlerinde 3-lead göster
    const sig = is12LeadMode
      ? (pick?.ecg_12lead ?? Array(12).fill([]))
      : (pick?.ecg_3lead  ?? [[], [], []]);

    setSignalData(sig);
    setStage('connecting');

    setTimeout(() => {
      setStage('recording');
      setProgress(0);
      setHeartRate(55 + Math.floor(Math.random() * 50));

      let current = 0;
      intervalRef.current = setInterval(() => {
        current += SAMPLES_PER_TICK;
        setProgress(Math.min(current, 1000));
        if (current >= 1000) {
          clearInterval(intervalRef.current);
          setStage('analyzing');
          sendToAPI(sig);
        }
      }, TICK_MS);
    }, 1500);
  };

  const sendToAPI = async (sig: number[][]) => {
    try {
      const samples  = (SAMPLE_ECGS as any).samples;
      const matching = samples.filter((s: any) => s.label === selectedLabel);
      const pick     = matching[selectedSampleIdx] ?? matching[0];
      const url      = ENDPOINTS[mode as keyof typeof ENDPOINTS] ?? ENDPOINTS.predict;

      const signal = is12LeadMode ? pick.ecg_12lead : pick.ecg_3lead;
      const body   = is12LeadMode
        ? { ecg_12lead: signal, age: Number(age), sex, input_hz: 100 }
        : { ecg_3lead : signal, age: Number(age), sex, input_hz: 100 };

      const res = await fetch(url, {
        method : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body   : JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Sunucu hatası: ${res.status}`);
      const data = await res.json();

      router.push({
        pathname: '/result',
        params  : { mode, data: JSON.stringify(data),
                    age: String(age), sex: String(sex) },
      });
    } catch (e: any) {
      setStage('input');
      Alert.alert('Bağlantı Hatası',
        'API\'ye ulaşılamadı. Docker çalışıyor mu?\n' + e.message);
    }
  };

  useEffect(() => {
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, []);

  // ── Bağlanıyor ────────────────────────────────────────────────────────
  if (stage === 'connecting') {
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={info.color} />
        <Text style={[styles.stageTitle, { color: colors.text, marginTop: 24 }]}>
          Cihaza Bağlanıyor
        </Text>
        <Text style={[styles.stageSub, { color: colors.textSub }]}>
          {mode === 'classify'
            ? '12-lead EKG cihazı bağlanıyor...'
            : 'Giyilebilir EKG cihazı aranıyor...'
          }
        </Text>
      </View>
    );
  }

  // ── Analiz ediliyor ───────────────────────────────────────────────────
  if (stage === 'analyzing') {
    const steps = ANALYZE_STEPS[mode] ?? ANALYZE_STEPS.predict;
    return (
      <View style={[styles.centered, { backgroundColor: colors.bg }]}>
        <ActivityIndicator size="large" color={info.color} />
        <Text style={[styles.stageTitle, { color: colors.text, marginTop: 24 }]}>
          Yapay Zeka Analiz Ediyor
        </Text>
        <Text style={[styles.stageSub, { color: colors.textSub }]}>
          EKG sinyali modele gönderildi...
        </Text>
        <View style={[styles.aiCard, {
          backgroundColor: colors.card, borderColor: colors.border,
        }]}>
          {steps.map((step, i) => (
            <View key={i} style={styles.aiStep}>
              <Ionicons name="checkmark-circle" size={16} color={info.color} />
              <Text style={[styles.aiStepText, { color: colors.textSub }]}>{step}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }

  // ── Kayıt ekranı ──────────────────────────────────────────────────────
  if (stage === 'recording') {
    const pct        = Math.round((progress / 1000) * 100);
    const leadNames  = is12LeadMode ? LEADS_12 : LEADS_3;
    const stripH     = is12LeadMode ? 52 : 80;

    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>
        <View style={styles.recHeader}>
          <View style={styles.recLeft}>
            <Animated.View style={{ transform: [{ scale: pulseAnim }] }}>
              <Ionicons name="heart" size={22} color="#ef4444" />
            </Animated.View>
            <Text style={[styles.hrText, { color: colors.text }]}>{heartRate}</Text>
            <Text style={[styles.hrUnit, { color: colors.textSub }]}>bpm</Text>
          </View>
          <View style={styles.recRight}>
            <View style={styles.recDot} />
            <Text style={[styles.recLabel, { color: '#ef4444' }]}>KAYIT</Text>
          </View>
        </View>

        <View style={[styles.chartArea, {
          backgroundColor: isDark ? '#0a0e1a' : '#fff9f9',
          borderColor    : colors.border,
          overflow       : 'hidden',
        }]}>
          <ScrollView
            scrollEnabled={is12LeadMode}
            showsVerticalScrollIndicator={false}
          >
            {leadNames.map((name, i) => (
              <LiveStrip
                key={name} name={name}
                data={signalData[i] ?? []}
                progress={progress}
                isDark={isDark}
                stripH={stripH}
              />
            ))}
          </ScrollView>
        </View>

        <View style={styles.progressArea}>
          <View style={[styles.progressBg, { backgroundColor: colors.border }]}>
            <View style={[styles.progressFill, {
              width: `${pct}%`, backgroundColor: info.color,
            }]} />
          </View>
          <Text style={[styles.progressText, { color: colors.textSub }]}>
            {pct}% · {(progress / 100).toFixed(1)}s / 10s
          </Text>
        </View>
      </View>
    );
  }

  // ── Input ekranı ──────────────────────────────────────────────────────
  const allSamples = (SAMPLE_ECGS as any).samples;
  const matching   = allSamples.filter((s: any) => s.label === selectedLabel);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 24, paddingBottom: 40 }}
    >
      <TouchableOpacity style={styles.back} onPress={() => router.back()}>
        <Ionicons name="arrow-back" size={22} color={colors.text} />
        <Text style={[styles.backText, { color: colors.text }]}>Geri</Text>
      </TouchableOpacity>

      <View style={[styles.modeBadge, {
        backgroundColor: colors.card, borderColor: info.color + '44',
      }]}>
        <Text style={[styles.modeTitle, { color: info.color }]}>{info.title}</Text>
        <Text style={[styles.modeSub, { color: colors.textSub }]}>{info.sub}</Text>
      </View>

      {/* Demo sinyal seçici */}
      <Text style={[styles.label, { color: colors.textSub }]}>Demo Sinyal</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        style={{ marginBottom: 12 }}>
        {SUPERCLASSES.map(lbl => (
          <TouchableOpacity
            key={lbl}
            onPress={() => setSelectedLabel(lbl)}
            style={{
              marginRight: 8, paddingHorizontal: 16, paddingVertical: 8,
              borderRadius: 20, borderWidth: 1,
              borderColor    : selectedLabel === lbl ? info.color : colors.border,
              backgroundColor: selectedLabel === lbl ? info.color + '22' : colors.card,
            }}
          >
            <Text style={{
              fontSize: 13, fontWeight: '600',
              color: selectedLabel === lbl ? info.color : colors.textSub,
            }}>
              {lbl}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Sample seçici */}
      <View style={styles.sampleRow}>
        {matching.map((s: any, i: number) => (
          <TouchableOpacity
            key={s.id}
            onPress={() => setSelectedSampleIdx(i)}
            style={[styles.sampleBtn, {
              backgroundColor: selectedSampleIdx === i
                ? info.color + '22' : colors.card,
              borderColor: selectedSampleIdx === i ? info.color : colors.border,
            }]}
          >
            <Text style={[styles.sampleNum, {
              color: selectedSampleIdx === i ? info.color : colors.textSub,
            }]}>#{i + 1}</Text>
            <Text style={[styles.sampleAge, {
              color: selectedSampleIdx === i ? info.color : colors.textSub,
            }]}>
              {Math.round(s.age)}y · {s.sex === 0 ? 'E' : 'K'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Yaş */}
      <Text style={[styles.label, { color: colors.textSub }]}>Yaş</Text>
      <TextInput
        style={[styles.input, {
          backgroundColor: colors.card,
          borderColor    : colors.border,
          color          : colors.text,
        }]}
        placeholder="Örn: 54"
        placeholderTextColor={colors.textSub}
        value={age}
        onChangeText={setAge}
        keyboardType="numeric"
        maxLength={3}
      />
      <Text style={[styles.autoNote, { color: colors.textSub }]}>
        * Seçilen örnekten otomatik dolduruldu
      </Text>

      {/* Cinsiyet */}
      <Text style={[styles.label, { color: colors.textSub }]}>Cinsiyet</Text>
      <View style={styles.sexRow}>
        {([0, 1] as const).map(val => (
          <TouchableOpacity
            key={val}
            style={[styles.sexBtn, {
              backgroundColor: sex === val ? info.color   : colors.card,
              borderColor    : sex === val ? info.color   : colors.border,
            }]}
            onPress={() => setSex(val)}
          >
            <Ionicons
              name={val === 0 ? 'male' : 'female'}
              size={20}
              color={sex === val ? colors.bg : colors.textSub}
            />
            <Text style={[styles.sexText, {
              color: sex === val ? colors.bg : colors.textSub,
            }]}>
              {val === 0 ? 'Erkek' : 'Kadın'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Kayıt butonu */}
      <TouchableOpacity
        style={[styles.btn, { backgroundColor: info.color }]}
        onPress={startRecording}
      >
        <Ionicons name="radio-button-on" size={20} color={colors.bg} />
        <Text style={[styles.btnText, { color: colors.bg }]}>{info.btnText}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container      : { flex: 1 },
  centered       : { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  back           : { flexDirection: 'row', alignItems: 'center', gap: 8,
                     marginTop: 16, marginBottom: 24 },
  backText       : { fontSize: 16 },
  modeBadge      : { borderWidth: 1, borderRadius: 16, padding: 20, marginBottom: 32 },
  modeTitle      : { fontSize: 22, fontWeight: 'bold' },
  modeSub        : { fontSize: 13, marginTop: 4 },
  label          : { fontSize: 12, fontWeight: '600', marginBottom: 8,
                     textTransform: 'uppercase', letterSpacing: 1 },
  input          : { borderWidth: 1, borderRadius: 12, padding: 16,
                     fontSize: 16, marginBottom: 6 },
  autoNote       : { fontSize: 11, marginBottom: 20, marginLeft: 4, fontStyle: 'italic' },
  sexRow         : { flexDirection: 'row', gap: 12, marginBottom: 24 },
  sexBtn         : { flex: 1, flexDirection: 'row', alignItems: 'center',
                     justifyContent: 'center', gap: 8, borderWidth: 1,
                     borderRadius: 12, padding: 16 },
  sexText        : { fontWeight: '600', fontSize: 15 },
  sampleRow      : { flexDirection: 'row', gap: 8, marginBottom: 24 },
  sampleBtn      : { flex: 1, borderWidth: 1, borderRadius: 10,
                     padding: 10, alignItems: 'center' },
  sampleNum      : { fontSize: 13, fontWeight: '700' },
  sampleAge      : { fontSize: 11, marginTop: 2 },
  btn            : { flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
                     gap: 10, borderRadius: 16, padding: 18 },
  btnText        : { fontWeight: 'bold', fontSize: 17 },
  stageTitle     : { fontSize: 22, fontWeight: 'bold', textAlign: 'center' },
  stageSub       : { fontSize: 14, textAlign: 'center', marginTop: 8 },
  aiCard         : { borderWidth: 1, borderRadius: 16, padding: 20,
                     gap: 12, marginTop: 32, width: '100%' },
  aiStep         : { flexDirection: 'row', alignItems: 'center', gap: 10 },
  aiStepText     : { fontSize: 14 },
  recHeader      : { flexDirection: 'row', justifyContent: 'space-between',
                     alignItems: 'center', padding: 16, paddingTop: 52 },
  recLeft        : { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hrText         : { fontSize: 28, fontWeight: 'bold' },
  hrUnit         : { fontSize: 14, marginTop: 4 },
  recRight       : { flexDirection: 'row', alignItems: 'center', gap: 6 },
  recDot         : { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ef4444' },
  recLabel       : { fontSize: 13, fontWeight: '700', letterSpacing: 1 },
  chartArea      : { marginHorizontal: 24, borderRadius: 16, borderWidth: 1,
                     padding: 12, paddingBottom: 8, maxHeight: 520 },
  leadLabel      : { position: 'absolute', left: 4, top: 10,
                     fontSize: 11, fontWeight: 'bold' },
  progressArea   : { padding: 24 },
  progressBg     : { height: 6, borderRadius: 3, marginBottom: 8 },
  progressFill   : { height: 6, borderRadius: 3 },
  progressText   : { fontSize: 13, textAlign: 'center' },
});