import React from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { URDU_FONT_FAMILY } from '../constants/fonts';

export default function WordTranslationBanner({
  wordData,
  loading = false,
  arabicFontFamily = 'IndoPak-Nastaleeq',
  onClose,
  onPlayAyah,
  onOpenTafseer,
}) {
  if (!wordData) return null;

  return (
    <View
      style={{
        backgroundColor: '#ffffff',
        borderBottomWidth: 1.5,
        borderBottomColor: '#b9d8c3',
        paddingHorizontal: 12,
        paddingVertical: 9,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      }}
    >
      {/* Top Meta + Actions Row */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          marginBottom: 6,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
          <View
            style={{
              backgroundColor: '#eef6f0',
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 8,
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#0a3d1f' }}>
              {wordData.surahName ? `${wordData.surahName} ` : ''}
              ({wordData.surahNumber}:{wordData.ayahNumber})
            </Text>
          </View>
          {!!wordData.transliteration && (
            <Text style={{ fontSize: 11.5, fontStyle: 'italic', color: '#1b6b3c' }} numberOfLines={1}>
              {wordData.transliteration}
            </Text>
          )}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {onPlayAyah && (
            <TouchableOpacity
              onPress={onPlayAyah}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: '#eef6f0',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
              }}
            >
              <Ionicons name="volume-high-outline" size={13} color="#1b6b3c" />
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#1b6b3c' }}>Play</Text>
            </TouchableOpacity>
          )}
          {onOpenTafseer && (
            <TouchableOpacity
              onPress={onOpenTafseer}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: '#eef6f0',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
              }}
            >
              <Ionicons name="book-outline" size={13} color="#1b6b3c" />
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#1b6b3c' }}>Tafseer</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={onClose}
            style={{
              padding: 4,
              borderRadius: 12,
              backgroundColor: '#f3f4f6',
            }}
          >
            <Ionicons name="close" size={15} color="#374151" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Meaning Box: Arabic Word + English & Urdu Translations */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: '#f6fbf8',
          borderRadius: 12,
          paddingHorizontal: 10,
          paddingVertical: 8,
          borderWidth: 1,
          borderColor: '#dcebe0',
          gap: 10,
        }}
      >
        {/* English & Urdu stacked cleanly on left */}
        <View style={{ flex: 1 }}>
          {loading ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
              <ActivityIndicator size="small" color="#1b6b3c" />
              <Text style={{ fontSize: 12, color: '#4b5563' }}>Loading meaning...</Text>
            </View>
          ) : wordData.offlineUnavailable ? (
            <Text style={{ fontSize: 12, color: '#6b7280' }}>
              Connect once to load word meaning (cached offline after first view).
            </Text>
          ) : (
            <>
              {!!wordData.urdu && (
                <Text
                  style={{
                    fontFamily: URDU_FONT_FAMILY,
                    fontSize: 17,
                    color: '#0a3d1f',
                    textAlign: 'left',
                    includeFontPadding: true,
                  }}
                >
                  {wordData.urdu}
                </Text>
              )}
              {!!wordData.english && (
                <Text
                  style={{
                    fontSize: 13,
                    fontWeight: '700',
                    color: '#1f2937',
                    marginTop: wordData.urdu ? 2 : 0,
                  }}
                >
                  {wordData.english}
                </Text>
              )}
            </>
          )}
        </View>

        {/* Tapped Arabic Word on Right */}
        <Text
          allowFontScaling={false}
          style={{
            fontFamily: arabicFontFamily || 'IndoPak-Nastaleeq',
            fontSize: 24,
            color: '#0a3d1f',
            paddingHorizontal: 4,
            paddingVertical: 2,
            includeFontPadding: true,
          }}
        >
          {wordData.arabic}
        </Text>
      </View>
    </View>
  );
}
