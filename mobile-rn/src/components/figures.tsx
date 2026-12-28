import { useState, type PropsWithChildren, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { spoken as inWords } from '../features/diary/today-copy';
import { useLabelLanguage } from '../features/labels/language';
import { colors, Text } from './ui';
import { uiCopy } from './ui-copy';

/** How much of `max` is reached: nothing when either is unknown, and never more than all of it. */
function share(value: number | undefined, max: number | undefined) {
  return value && max && value > 0 && max > 0 ? Math.min(1, value / max) : 0;
}

/** Only a picture: the figure has to stand beside it, and that it is over a limit too. */
export function Bar({ value, max, color }: { value?: number; max?: number; color: string }) {
  const filled = share(value, max);
  return <View aria-hidden style={styles.track}>
    {filled > 0 && <View testID="bar-fill" style={[styles.fill, { width: `${filled * 100}%`, backgroundColor: color }]} />}
  </View>;
}

/** The same as a circle, around what stands in its middle. */
export function Ring({ value, max, color, size, children }: {
  value?: number; max?: number; color: string; size: number; children: ReactNode;
}) {
  const stroke = size < 200 ? 12 : size < 240 ? 14 : 16;
  const radius = (size - stroke) / 2;
  const around = 2 * Math.PI * radius;
  const filled = share(value, max);
  const circle = { cx: size / 2, cy: size / 2, r: radius, fill: 'none', strokeWidth: stroke };
  return <View style={[styles.ring, { width: size, height: size, padding: stroke + 6 }]}>
    <View aria-hidden style={StyleSheet.absoluteFill}>
      <Svg width={size} height={size}>
        <Circle {...circle} stroke={colors.track} />
        {filled > 0 && <Circle {...circle} testID="ring-fill" stroke={color} strokeLinecap="round"
          strokeDasharray={[filled * around, around]} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      </Svg>
    </View>
    {children}
  </View>;
}

/** Holds tiles: two in a row, below each other when the text of the phone is large. */
export function TileRow({ children }: PropsWithChildren) {
  return <View style={styles.tiles}>{children}</View>;
}

const tiles = {
  plain: { backgroundColor: colors.surface, note: colors.muted },
  salt: { backgroundColor: colors.saltTile, note: colors.ink },
  advice: { backgroundColor: colors.advice, note: colors.adviceNote },
};

/** Has to lie in a `TileRow`, which puts two beside each other. Its width is worked out for that. */
export function FigureTile({ label, value, note, tone = 'plain' }: {
  label: string; value: string; note?: string; tone?: 'plain' | 'salt' | 'advice';
}) {
  const { language } = useLabelLanguage();
  const { fontScale } = useWindowDimensions();
  return <View accessible accessibilityLabel={inWords(language, [label, value, note].filter(Boolean).join(', '))}
    style={[styles.tile, { flexBasis: 135 * fontScale, backgroundColor: tiles[tone].backgroundColor }]}>
    <Text style={styles.tileLabel}>{label}</Text>
    <Text style={styles.tileValue}>{value}</Text>
    {note && <Text style={[styles.tileNote, { color: tiles[tone].note }]}>{note}</Text>}
  </View>;
}

const barHeight = 150;

/** About how wide a text is, for a letter size of 1. A little too much is right: figures must not touch. */
function widthOf(text: string) {
  return [...text].reduce((sum, letter) => sum + (/[.,:]/.test(letter) ? 0.33 : /\d/.test(letter) ? 0.68
    : letter > '\u2e7f' ? 1 : 0.74), 0);
}

export type ChartDay = {
  /** Under the bar, as short as can be. */
  label: string;
  /** The name of the day for a screen reader. */
  spoken: string;
  value: number | null;
};

/** Lies on a card. Where the figures would touch each other, on a narrow phone or in large text, the bars lie down. */
export function BarChart({ days, limit, limitLabel, format, over }: {
  days: ChartDay[]; limit?: number; limitLabel?: string; format(value: number): string; over: 'salt' | 'none';
}) {
  const { language } = useLabelLanguage();
  const { width: phone, fontScale } = useWindowDimensions();
  // Until it is measured: a card in a screen.
  const [width, setWidth] = useState(phone - 68);

  const top = Math.max(...days.map(({ value }) => value ?? 0), (limit ?? 0) * 1.1) || 1;
  const rows = days.map(({ label, spoken, value }) => {
    const isOver = value !== null && limit !== undefined && value > limit;
    return { label, spoken, value, isOver, marked: isOver && over === 'salt', text: value === null ? '—' : format(value) };
  });
  const widestText = Math.max(...rows.map(({ text }) => widthOf(text)), 0);
  const widestLabel = Math.max(...rows.map(({ label }) => widthOf(label)), 0);
  const size = Math.min(12, (width / days.length - 2) / (Math.max(widestText, widestLabel) * fontScale));

  const words = [
    ...rows.map(({ spoken, text, isOver }) => `${spoken}: ${text}${isOver ? ', ' + uiCopy[language].over : ''}`), limitLabel,
  ].filter(Boolean).join('. ');
  const line = limit !== undefined && limit > 0 ? limit / top : undefined;
  const figureStyle = (marked: boolean) => [styles.figure, marked && styles.marked];
  const barColor = (marked: boolean) => ({ backgroundColor: marked ? colors.salt : colors.action });

  return <View accessible accessibilityRole="image" accessibilityLabel={inWords(language, words)} style={styles.chart}
    onLayout={({ nativeEvent: { layout } }) => setWidth(layout.width)}>
    {limitLabel && <Text style={styles.limitLabel}>{limitLabel}</Text>}
    {size >= 11 ? <>
      <View style={{ minHeight: barHeight + 6 + 16 * fontScale }}>
        <View style={[StyleSheet.absoluteFill, styles.columns]}>
          {rows.map(({ value, marked }, index) => <View key={index} style={styles.column}>
            {value !== null && <View testID="day-bar" style={[styles.standing, { height: value / top * barHeight }, barColor(marked)]} />}
          </View>)}
        </View>
        {line !== undefined && <View testID="limit-line" style={[styles.across, { bottom: line * barHeight }]}>
          <Svg width="100%" height={1}><Line x1="0" y1={0.5} x2="100%" y2={0.5} {...dashes} /></Svg>
        </View>}
        <View style={[StyleSheet.absoluteFill, styles.columns]}>
          {rows.map(({ value, text, marked }, index) => <View key={index}
            style={[styles.column, { paddingBottom: (value ?? 0) / top * barHeight + 6 }]}>
            <Text numberOfLines={1} style={[figureStyle(marked), { fontSize: size }]}>{text}</Text>
          </View>)}
        </View>
      </View>
      <View style={styles.columns}>
        {rows.map(({ label }, index) => <View key={index} style={styles.column}>
          <Text numberOfLines={1} style={[styles.day, { fontSize: size }]}>{label}</Text>
        </View>)}
      </View>
    </> : <View>
      {rows.map(({ label, value, text, marked }, index) => <View key={index} style={styles.row}>
        <Text style={[styles.day, { minWidth: widestLabel * 12 * fontScale }]}>{label}</Text>
        <View style={styles.lane}>
          {value !== null && <View testID="day-bar" style={[styles.lying, { width: `${value / top * 100}%` }, barColor(marked)]} />}
          {line !== undefined && <View testID="limit-line" style={[styles.down, { left: `${line * 100}%` }]}>
            <Svg width={1} height="100%"><Line x1={0.5} y1="0" x2={0.5} y2="100%" {...dashes} /></Svg>
          </View>}
        </View>
        <Text style={[figureStyle(marked), styles.beside, { minWidth: widestText * 12 * fontScale }]}>{text}</Text>
      </View>)}
    </View>}
  </View>;
}

const dashes = { stroke: colors.muted, strokeWidth: 1, strokeDasharray: [4, 3] };

const styles = StyleSheet.create({
  track: { height: 6, borderRadius: 3, backgroundColor: colors.track, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 3 },
  ring: { alignItems: 'center', justifyContent: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', borderRadius: 24, paddingVertical: 16, paddingHorizontal: 18, gap: 2 },
  // Not in the colour of salt: on its tile that is too weak for small letters.
  tileLabel: { color: colors.ink, fontSize: 14, lineHeight: 20 },
  tileValue: { fontSize: 30, lineHeight: 38, fontWeight: '600', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  tileNote: { fontSize: 13, lineHeight: 19 },
  chart: { gap: 8 },
  limitLabel: { fontSize: 13, lineHeight: 19, color: colors.muted, textAlign: 'right' },
  columns: { flexDirection: 'row' },
  column: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  standing: { width: 16, borderRadius: 8 },
  across: { position: 'absolute', left: 0, right: 0 },
  // The background keeps the dashed line out of the figure.
  figure: { fontSize: 12, lineHeight: 16, color: colors.muted, backgroundColor: colors.surface, fontVariant: ['tabular-nums'] },
  marked: { color: colors.saltText, fontWeight: '600' },
  day: { fontSize: 12, lineHeight: 18, color: colors.muted },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  lane: { flex: 1, alignSelf: 'stretch', minHeight: 24, justifyContent: 'center' },
  lying: { height: 12, borderRadius: 6 },
  down: { position: 'absolute', top: 0, bottom: 0 },
  beside: { textAlign: 'right' },
});
