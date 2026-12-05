import React from 'react';
import { View } from 'react-native';
import Svg, {
  Rect,
  Defs,
  LinearGradient,
  Stop,
  Path,
  Circle,
  Text as SvgText,
  G,
} from 'react-native-svg';

/**
 * Ornate Islamic hardcover SVG artwork for each Hadith book card & detail header.
 */
export default function HadithBookCover({ book, width = 76, height = 104 }) {
  const primary = book?.primaryColor || '#0a3d1f';
  const secondary = book?.secondaryColor || '#1b6b3c';
  const accent = book?.accentColor || '#d4af37';
  const gradId = `bookGrad-${book?.id || 'default'}`;

  return (
    <View
      style={{
        width,
        height,
        borderRadius: 10,
        overflow: 'hidden',
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.22,
        shadowRadius: 5,
      }}
    >
      <Svg width={width} height={height} viewBox="0 0 100 136">
        <Defs>
          <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={primary} />
            <Stop offset="100%" stopColor={secondary} />
          </LinearGradient>
        </Defs>

        {/* Leather cover base */}
        <Rect x="0" y="0" width="100" height="136" rx="10" fill={`url(#${gradId})`} />

        {/* Left book spine shadow & gold rib */}
        <Rect x="0" y="0" width="11" height="136" fill="rgba(0,0,0,0.28)" />
        <Rect x="11" y="0" width="1.5" height="136" fill={accent} opacity="0.65" />

        {/* Outer ornate gold border */}
        <Rect
          x="16"
          y="8"
          width="76"
          height="120"
          rx="6"
          fill="none"
          stroke={accent}
          strokeWidth="1.6"
          opacity="0.9"
        />
        <Rect
          x="20"
          y="12"
          width="68"
          height="112"
          rx="4"
          fill="none"
          stroke={accent}
          strokeWidth="0.7"
          opacity="0.55"
        />

        {/* Corner filigree dots */}
        <Circle cx="20" cy="12" r="2.2" fill={accent} />
        <Circle cx="88" cy="12" r="2.2" fill={accent} />
        <Circle cx="20" cy="124" r="2.2" fill={accent} />
        <Circle cx="88" cy="124" r="2.2" fill={accent} />

        {/* Central Islamic arch / medallion */}
        <G>
          <Path
            d="M 54 24 C 70 24, 78 36, 78 52 L 78 78 L 30 78 L 30 52 C 30 36, 38 24, 54 24 Z"
            fill="rgba(255,255,255,0.08)"
            stroke={accent}
            strokeWidth="1.2"
          />
          <SvgText
            x="54"
            y="53"
            fill="#ffffff"
            fontSize="11.5"
            fontWeight="bold"
            textAnchor="middle"
          >
            {book?.arabicTitle || 'الحديث'}
          </SvgText>
          <SvgText
            x="54"
            y="69"
            fill={accent}
            fontSize="6.8"
            fontWeight="bold"
            textAnchor="middle"
          >
            {String(book?.shortName || 'HADITH').toUpperCase()}
          </SvgText>
        </G>

        {/* Bottom reference ribbon */}
        <Rect x="24" y="88" width="60" height="18" rx="4" fill="rgba(0,0,0,0.28)" stroke={accent} strokeWidth="0.6" />
        <SvgText
          x="54"
          y="100"
          fill="#ffffff"
          fontSize="6.5"
          fontWeight="bold"
          textAnchor="middle"
        >
          {book?.allSahih ? 'SAHIH COLLECTION' : book?.hasZaeefGrades ? 'GRADED • ZAEEF SEP.' : 'CLASSICAL HADITH'}
        </SvgText>
      </Svg>
    </View>
  );
}
