import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import {
  Dimensions, Modal, StyleSheet,
  Text, TouchableOpacity, View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle, useSharedValue, withTiming,
} from 'react-native-reanimated';
import Svg, { Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '../context/ThemeContext';

const SCREEN_W   = Dimensions.get('window').width;
const CHART_W    = SCREEN_W - 48;
const LEAD_ORDER = ['I','II','III','AVR','AVL','AVF','V1','V2','V3','V4','V5','V6'];

// Klinik ölçek: 40px = 1mV
const SCALE_PX_MV = 21;
const STRIP_H     = 130;

function LeadStrip({
  name, data,
  W = CHART_W, h = STRIP_H,
  padL = 36, padR = 8, padT = 10, padB = 8,
  isDark = false,
}: {
  name: string; data: number[];
  W?: number; h?: number;
  padL?: number; padR?: number; padT?: number; padB?: number;
  isDark?: boolean;
}) {
  const GRID_S  = isDark ? 'rgba(255,100,100,0.20)' : '#f5c0c0';
  const GRID_B  = isDark ? 'rgba(255,100,100,0.50)' : '#e88888';
  const SIG_CLR = isDark ? '#ffffff'                 : '#1a1a1a';
  const BG_CLR  = isDark ? '#0d1117'                 : '#fff9f9';
  const LBL_CLR = isDark ? '#94a3b8'                 : '#333333';

  const drawW   = W - padL - padR;
  const drawH   = h - padT - padB;
  const sPx     = drawW / 125;
  const centerY = padT + drawH / 2;  // 0 mV baseline

  const step = Math.max(1, Math.floor(data.length / 500));
  const smp = data.slice(0, 500).filter((_, i) => i % 1 === 0);

  // Sabit ölçek — 0mV merkez, SCALE_PX_MV px = 1mV, clip et
  const pts = smp.map((v, i) => {
    const x = padL + (i / (smp.length - 1)) * drawW;
    const y = Math.max(padT, Math.min(padT + drawH,
      centerY - v * SCALE_PX_MV
    ));
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const hLines = [], vLines = [];
  for (let y = padT; y <= h - padB + 0.1; y += sPx) {
    const big = Math.round((y - padT) / sPx) % 5 === 0;
    hLines.push(<Line key={`h${y.toFixed(1)}`}
      x1={padL} y1={y} x2={W - padR} y2={y}
      stroke={big ? GRID_B : GRID_S}
      strokeWidth={big ? 0.8 : 0.4} />);
  }
  for (let x = padL; x <= W - padR + 0.1; x += sPx) {
    const big = Math.round((x - padL) / sPx) % 5 === 0;
    vLines.push(<Line key={`v${x.toFixed(1)}`}
      x1={x} y1={padT} x2={x} y2={h - padB}
      stroke={big ? GRID_B : GRID_S}
      strokeWidth={big ? 0.8 : 0.4} />);
  }

  return (
    <Svg width={W} height={h}>
      <Rect x={padL} y={padT} width={drawW} height={drawH} fill={BG_CLR} />
      {hLines}
      {vLines}
      {/* 0mV baseline */}
      <Line
        x1={padL} y1={centerY}
        x2={W - padR} y2={centerY}
        stroke={GRID_B} strokeWidth={1} />
      <Path
        d={`M ${pts.join(' L ')}`}
        stroke={SIG_CLR} strokeWidth="1.2" fill="none" />
      <SvgText x="4" y={centerY + 4}
        fill={LBL_CLR} fontSize="11" fontWeight="bold">
        {name}
      </SvgText>
    </Svg>
  );
}

// ── Zoom Modal ────────────────────────────────────────────────────────────────
function ZoomModal({
  visible, onClose, leads, isDark,
}: {
  visible: boolean; onClose: () => void;
  leads: Record<string, number[]>; isDark: boolean;
}) {
  const headerBg  = isDark ? '#111827' : '#ffffff';
  const headerBdr = isDark ? '#1e2d4a' : '#e2e8f0';
  const hintBg    = isDark ? '#0f1525' : '#f8fafc';
  const titleClr  = isDark ? '#ffffff' : '#1a1a1a';
  const iconBg    = isDark ? '#1e2d4a' : '#f1f5f9';
  const iconClr   = isDark ? '#94a3b8' : '#333333';

  const scale      = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const transX     = useSharedValue(0);
  const transY     = useSharedValue(0);
  const savedX     = useSharedValue(0);
  const savedY     = useSharedValue(0);

  const pinch = Gesture.Pinch()
    .onUpdate(e => { scale.value = savedScale.value * e.scale; })
    .onEnd(() => {
      savedScale.value = Math.min(Math.max(scale.value, 1), 5);
      scale.value = withTiming(savedScale.value);
    });

  const pan = Gesture.Pan()
    .onUpdate(e => {
      transX.value = savedX.value + e.translationX;
      transY.value = savedY.value + e.translationY;
    })
    .onEnd(() => {
      savedX.value = transX.value;
      savedY.value = transY.value;
    });

  const composed  = Gesture.Simultaneous(pinch, pan);
  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { scale    : scale.value   },
      { translateX: transX.value },
      { translateY: transY.value },
    ],
  }));

  const resetZoom = () => {
    scale.value = withTiming(1); savedScale.value = 1;
    transX.value = withTiming(0); savedX.value = 0;
    transY.value = withTiming(0); savedY.value = 0;
  };

  return (
    <Modal visible={visible} animationType="slide" statusBarTranslucent>
      <GestureHandlerRootView
        style={{ flex: 1, backgroundColor: isDark ? '#0a0e1a' : '#ffffff' }}
      >
        <View style={[mStyles.header, {
          backgroundColor: headerBg, borderBottomColor: headerBdr,
        }]}>
          <View>
            <Text style={[mStyles.headerTitle, { color: titleClr }]}>12-Lead EKG</Text>
            <Text style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>
              ≈mV · 1 büyük kare = 0.5mV / 0.2s
            </Text>
          </View>
          <View style={mStyles.headerBtns}>
            <TouchableOpacity
              style={[mStyles.iconBtn, { backgroundColor: iconBg }]}
              onPress={resetZoom}
            >
              <Ionicons name="scan-outline" size={20} color={iconClr} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[mStyles.iconBtn, { backgroundColor: iconBg }]}
              onPress={onClose}
            >
              <Ionicons name="close" size={22} color={iconClr} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={[mStyles.hint, { backgroundColor: hintBg }]}>
          <Ionicons name="information-circle-outline" size={13} color="#94a3b8" />
          <Text style={mStyles.hintText}>
            Yakınlaştır: sıkıştır  •  Kaydır: sürükle  •  Sıfırla: ↗ butonu
          </Text>
        </View>

        <GestureDetector gesture={composed}>
          <Animated.ScrollView style={{ flex: 1 }} scrollEnabled={false}>
            <Animated.View style={animStyle}>
              {LEAD_ORDER.map(name =>
                leads[name] ? (
                  <View key={name} style={{ marginBottom: 1 }}>
                    <LeadStrip
                      name={name} data={leads[name]}
                      W={SCREEN_W} h={150}
                      padL={40} padR={8} padT={15} padB={8}
                      isDark={isDark}
                    />
                  </View>
                ) : null
              )}
            </Animated.View>
          </Animated.ScrollView>
        </GestureDetector>
      </GestureHandlerRootView>
    </Modal>
  );
}

// ── Ana bileşen ───────────────────────────────────────────────────────────────
export default function ECGChart({ leads }: { leads: Record<string, number[]> }) {
  const [modal, setModal] = useState(false);
  const { theme, colors } = useTheme();
  const isDark = theme === 'dark';

  const containerBg  = isDark ? '#0d1117' : '#fff9f9';
  const headerBg     = isDark ? '#111827' : '#ffffff';
  const headerBorder = isDark ? '#1e2d4a' : '#e2e8f0';
  const titleColor   = isDark ? '#ffffff' : '#1a1a1a';
  const btnBg        = isDark ? '#1e2d4a' : '#eff6ff';
  const btnText      = isDark ? '#94a3b8' : '#0284c7';

  return (
    <>
      <View style={[styles.container, {
        backgroundColor: containerBg, borderColor: headerBorder,
      }]}>
        <View style={[styles.header, {
          backgroundColor: headerBg, borderBottomColor: headerBorder,
        }]}>
          <View>
            <Text style={[styles.title, { color: titleColor }]}>12-Lead EKG</Text>
            <Text style={[styles.scaleNote, { color: colors.textSub }]}>
              ≈mV · 1 büyük kare = 0.5mV / 0.2s
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.expandBtn, { backgroundColor: btnBg }]}
            onPress={() => setModal(true)}
          >
            <Ionicons name="expand-outline" size={16} color={btnText} />
            <Text style={[styles.expandText, { color: btnText }]}>Yakınlaştır</Text>
          </TouchableOpacity>
        </View>

        {LEAD_ORDER.map(name =>
          leads[name] ? (
            <View key={name} style={{ marginBottom: 1 }}>
              <LeadStrip name={name} data={leads[name]} isDark={isDark} />
            </View>
          ) : null
        )}
      </View>

      <ZoomModal
        visible={modal}
        onClose={() => setModal(false)}
        leads={leads}
        isDark={isDark}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container : { borderRadius: 12, borderWidth: 1,
                overflow: 'hidden', marginTop: 16, marginBottom: 8 },
  header    : { flexDirection: 'row', justifyContent: 'space-between',
                alignItems: 'center', padding: 12, borderBottomWidth: 1 },
  title     : { fontSize: 13, fontWeight: '700' },
  scaleNote : { fontSize: 10, marginTop: 2 },
  expandBtn : { flexDirection: 'row', alignItems: 'center', gap: 4,
                borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 },
  expandText: { fontSize: 12, fontWeight: '600' },
});

const mStyles = StyleSheet.create({
  header     : { flexDirection: 'row', justifyContent: 'space-between',
                 alignItems: 'center', paddingHorizontal: 16,
                 paddingTop: 52, paddingBottom: 12, borderBottomWidth: 1 },
  headerTitle: { fontSize: 16, fontWeight: '700' },
  headerBtns : { flexDirection: 'row', gap: 8 },
  iconBtn    : { width: 36, height: 36, borderRadius: 18,
                 alignItems: 'center', justifyContent: 'center' },
  hint       : { flexDirection: 'row', alignItems: 'center', gap: 6,
                 paddingHorizontal: 16, paddingVertical: 8 },
  hintText   : { fontSize: 11, color: '#94a3b8', flex: 1 },
});