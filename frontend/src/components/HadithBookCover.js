import React from 'react';
import { View, Image, Text } from 'react-native';

const COVER_ASSETS = {
  bukhari: require('../../assets/hadith_covers/bukhari.jpg'),
  muslim: require('../../assets/hadith_covers/muslim.jpg'),
  abudawud: require('../../assets/hadith_covers/abudawud.jpg'),
  tirmidhi: require('../../assets/hadith_covers/tirmidhi.jpg'),
  nasai: require('../../assets/hadith_covers/nasai.jpg'),
  ibnmajah: require('../../assets/hadith_covers/ibnmajah.jpg'),
  malik: require('../../assets/hadith_covers/malik.jpg'),
  nawawi: require('../../assets/hadith_covers/nawawi.jpg'),
  qudsi: require('../../assets/hadith_covers/qudsi.jpg'),
  dehlawi: require('../../assets/hadith_covers/dehlawi.jpg'),
};

/**
 * Displays the authentic front cover image for each Hadith book collection.
 */
export default function HadithBookCover({ book, width = 76, height = 104, resizeMode = 'cover' }) {
  const source = COVER_ASSETS[book?.id] || null;

  return (
    <View
      style={{
        width,
        height,
        borderRadius: 8,
        overflow: 'hidden',
        backgroundColor: book?.primaryColor || '#0a3d1f',
        borderWidth: 1,
        borderColor: '#d4af37',
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.24,
        shadowRadius: 5,
      }}
    >
      {source ? (
        <Image
          source={source}
          style={{ width: '100%', height: '100%' }}
          resizeMode={resizeMode}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6 }}>
          <Text style={{ color: '#d4af37', fontSize: 12, fontWeight: '800', textAlign: 'center' }}>
            {book?.arabicTitle || book?.shortName || 'Hadith'}
          </Text>
        </View>
      )}
    </View>
  );
}
