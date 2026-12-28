import { StyleSheet, type StyleProp, type TextStyle } from 'react-native';
import { colors, Text } from '../../components/ui';
import { parseLocalDate } from '../../lib/local-date';
import { useTodayKey } from '../../lib/use-today';
import { useLabelLanguage } from '../labels/language';
import { todayCopy } from './today-copy';

/** The name of a day that is not today, for forms that save to it. Undefined for today. */
export function useOtherDay(date: string) {
  const today = useTodayKey();
  const { language } = useLabelLanguage();
  const day = parseLocalDate(date);
  return day && date !== today ? todayCopy[language].day(day) : undefined;
}

export function OtherDay({ date, style }: { date: string; style?: StyleProp<TextStyle> }) {
  const day = useOtherDay(date);
  return day ? <Text style={[styles.day, style]}>{day}</Text> : null;
}

const styles = StyleSheet.create({
  day: { color: colors.muted, fontSize: 14, lineHeight: 20, fontWeight: '600', textAlign: 'center' },
});
