import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { colors } from '../../components/ui';
import type { AdviceView } from './types';

type Topic = NonNullable<AdviceView['topic']>;

const drawings: Record<Topic, ReactNode> = {
  // A bowl of noodles.
  salt: <>
    <Path d="M38 22c-5-6 4-9 0-16M54 20c-5-6 4-9 0-16" stroke={colors.adviceNote} strokeWidth={3} opacity={0.7} />
    <Path d="M62 38L98 8M70 40l32-24" stroke={colors.saltText} strokeWidth={4} />
    <Path d="M8 42h84c0 22-14 36-30 38v5H38v-5C22 78 8 64 8 42z" fill={colors.ink} />
    <Path d="M15 48h70c-1 5-3 9-5 13H20c-2-4-4-8-5-13z" fill={colors.salt} />
    <Path d="M26 54c5-4 9 4 14 0s9 4 14 0 9 4 14 0" stroke={colors.ink} strokeWidth={3.5} />
  </>,
  // An egg in a pan.
  saturated_fat: <>
    <Path d="M66 32L97 9" stroke={colors.saltText} strokeWidth={8} />
    <Circle cx={42} cy={51} r={36} fill={colors.ink} />
    <Circle cx={42} cy={51} r={29} fill={colors.control} />
    <Path d="M27 42c4-9 16-12 22-6s13 4 14 13-6 9-9 15-14 8-20 3-14-2-15-11 5-8 8-14z" fill={colors.ink} />
    <Circle cx={42} cy={51} r={8.5} fill={colors.fat} />
  </>,
  // A plate and a fork.
  energy: <>
    <Path d="M8 12v15a8 8 0 0016 0V12M16 12v70" stroke={colors.saltText} strokeWidth={4} />
    <Circle cx={66} cy={48} r={36} fill={colors.ink} />
    <Circle cx={66} cy={48} r={25} stroke={colors.advice} strokeWidth={2.5} />
    <Path d="M49 52h34c0 9-7 14-17 14s-17-5-17-14z" fill={colors.salt} />
    <Path d="M53 47c1-8 7-12 13-12s12 4 13 12z" fill={colors.action} />
  </>,
  // A pair of scales for the bathroom.
  weight: <>
    <Rect x={12} y={14} width={80} height={70} rx={16} fill={colors.ink} />
    <Path d="M30 50a22 22 0 0144 0z" fill={colors.salt} />
    <Path d="M52 50l8-13" stroke={colors.ink} strokeWidth={3.5} />
    <Path d="M30 66h14M60 66h14" stroke={colors.action} strokeWidth={4} />
  </>,
  // A glass of water.
  water: <>
    <Path d="M31 38h42l-4 40a4 4 0 01-4 4H39a4 4 0 01-4-4z" fill={colors.water} />
    <Path d="M26 12h52l-7 68a6 6 0 01-6 5H39a6 6 0 01-6-5z" stroke={colors.ink} strokeWidth={4.5} />
    <Path d="M40 48c5-4 8 4 13 0s8 4 12 0" stroke={colors.ink} strokeWidth={3} />
  </>,
  // A notebook and a pencil.
  habit: <>
    <Rect x={14} y={10} width={58} height={74} rx={9} fill={colors.ink} />
    <Path d="M23 10h5v74h-5a9 9 0 01-9-9V19a9 9 0 019-9z" fill={colors.salt} />
    <Path d="M38 28h24M38 41h24M38 54h14" stroke={colors.action} strokeWidth={4} />
    <Path d="M64 74l30-42" stroke={colors.saltText} strokeWidth={7} />
  </>,
};

/** Follows the topic of the advice. Only a picture, so silent for a screen reader. */
export function AdviceArt({ topic }: { topic: AdviceView['topic'] }) {
  // A newer server may know more topics.
  if (!topic || !drawings[topic]) return null;
  return <View aria-hidden testID={`art-${topic}`}>
    <Svg width={artWidth} height={92} viewBox="0 0 104 92" fill="none" strokeLinecap="round" strokeLinejoin="round">
      {drawings[topic]}
    </Svg>
  </View>;
}

export const artWidth = 104;
