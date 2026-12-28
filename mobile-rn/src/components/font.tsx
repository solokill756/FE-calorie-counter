import { BeVietnamPro_400Regular } from '@expo-google-fonts/be-vietnam-pro/400Regular';
import { BeVietnamPro_500Medium } from '@expo-google-fonts/be-vietnam-pro/500Medium';
import { BeVietnamPro_600SemiBold } from '@expo-google-fonts/be-vietnam-pro/600SemiBold';
import { BeVietnamPro_700Bold } from '@expo-google-fonts/be-vietnam-pro/700Bold';
import { createContext, useContext } from 'react';
import { PixelRatio, StyleSheet, type StyleProp, type TextStyle } from 'react-native';

export const fontFiles = { BeVietnamPro_400Regular, BeVietnamPro_500Medium, BeVietnamPro_600SemiBold, BeVietnamPro_700Bold };

/**
 * Whether texts use the font of the app. Off, they use the font of the phone: in Japanese, which the font does not have,
 * and when it could not be loaded.
 */
export const AppFont = createContext(false);

function familyOf(weight: TextStyle['fontWeight']): keyof typeof fontFiles {
  const number = weight === 'bold' ? 700 : Number(weight);
  if (number >= 700) return 'BeVietnamPro_700Bold';
  if (number >= 600) return 'BeVietnamPro_600SemiBold';
  return number >= 500 ? 'BeVietnamPro_500Medium' : 'BeVietnamPro_400Regular';
}

/** Turns the weight into the file made for it, and drops it: it would thicken the letters again on Android. */
function withFamily({ fontWeight, ...style }: TextStyle): TextStyle {
  return { ...style, fontFamily: familyOf(fontWeight) };
}

/** For what is not drawn with `Text`: the titles of headers and the labels of tabs. */
export function useFont() {
  const appFont = useContext(AppFont);
  return (style: Pick<TextStyle, 'fontSize' | 'fontWeight'>): Pick<TextStyle, 'fontSize' | 'fontWeight' | 'fontFamily'> =>
    (appFont ? withFamily(style) : style);
}

// Of the font, for a size of 1: from the baseline up and down, and up to the highest mark (Ỗ).
const ascent = 1;
const descent = 0.265;
const highestMark = 1.16;

/**
 * A phone cuts off what stands out above the box of a text. This makes the box higher and leaves the text where it is.
 * Not so in a row with `alignItems: 'baseline'`: a phone does not count the padding there, and the text slips down.
 * Use 'center' or 'flex-end' in such a row.
 */
function roomForMarks({ fontSize = 14, lineHeight, marginTop, marginVertical, margin, paddingTop, paddingVertical, padding }: TextStyle) {
  const above = lineHeight === undefined ? ascent * fontSize : ascent * fontSize + (lineHeight - (ascent + descent) * fontSize) / 2;
  const missing = Math.ceil((highestMark * fontSize - above) * PixelRatio.getFontScale());
  const outside = marginTop ?? marginVertical ?? margin ?? 0;
  const inside = paddingTop ?? paddingVertical ?? padding ?? 0;
  if (missing <= 0 || typeof outside !== 'number' || typeof inside !== 'number') return undefined;
  return { marginTop: outside - missing, paddingTop: inside + missing };
}

/** `inside` another text, what is not set comes from around it. */
export function textFont(appFont: boolean, inside: boolean, style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  if (!appFont) return style;
  const flat = StyleSheet.flatten(style) ?? {};
  if (flat.fontFamily) return flat;
  if (inside) return flat.fontWeight === undefined ? flat : withFamily(flat);
  return { ...withFamily(flat), ...roomForMarks(flat) };
}

export function inputFont(appFont: boolean, style: StyleProp<TextStyle>): StyleProp<TextStyle> {
  return appFont ? withFamily(StyleSheet.flatten(style) ?? {}) : style;
}
