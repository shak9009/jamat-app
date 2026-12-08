import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { URDU_FONT_FAMILY } from '../constants/fonts';
import { subscribeWordVoiceState } from '../services/wordTranslationService';

export default function WordTranslationBanner({
  wordData,
  loading = false,
  arabicFontFamily = 'IndoPak-Nastaleeq',
  autoVoice = true,
  onToggleAutoVoice,
  onPlayWordVoice,
  onPlayEnglishVoice,
  onPlayRomanVoice,
  onPlayAyah,
  onPlayAyahEnglish,
  onOpenTafseer,
  onClose,
}) {
  const [voiceState, setVoiceState] = useState({ mode: null, playing: false, loading: false });

  useEffect(() => {
    return subscribeWordVoiceState(setVoiceState);
  }, []);

  if (!wordData) return null;

  const isBusyMode = (mode) => voiceState.mode === mode && (voiceState.playing || voiceState.loading);

  return (
    <View
      style={{
        backgroundColor: '#ffffff',
        borderBottomWidth: 1.5,
        borderBottomColor: '#b9d8c3',
        paddingHorizontal: 12,
        paddingVertical: 8,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      }}
    >
      {/* Top Meta + Ayah & Tafseer Actions Row */}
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
            <Text style={{ fontSize: 11, fontWeight: '800', color: '#0a3d1f' }} numberOfLines={1}>
              {wordData.surahName ? `${wordData.surahName} ` : ''}
              ({wordData.surahNumber}:{wordData.ayahNumber})
            </Text>
          </View>
          {!!wordData.transliteration && (
            <TouchableOpacity
              onPress={onPlayRomanVoice}
              disabled={!onPlayRomanVoice}
              activeOpacity={0.75}
              style={{ flexShrink: 1 }}
            >
              <Text style={{ fontSize: 11.5, fontStyle: 'italic', color: '#1b6b3c' }} numberOfLines={1}>
                {wordData.transliteration}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          {onToggleAutoVoice && (
            <TouchableOpacity
              onPress={onToggleAutoVoice}
              style={{
                paddingHorizontal: 6,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: autoVoice ? '#dcfce7' : '#f3f4f6',
                borderWidth: 1,
                borderColor: autoVoice ? '#86efac' : '#e5e7eb',
              }}
              activeOpacity={0.75}
            >
              <Ionicons
                name={autoVoice ? 'volume-high' : 'volume-mute'}
                size={13}
                color={autoVoice ? '#15803d' : '#6b7280'}
              />
            </TouchableOpacity>
          )}

          {onPlayAyah && (
            <TouchableOpacity
              onPress={onPlayAyah}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                backgroundColor: '#1b6b3c',
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="play" size={11} color="#ffffff" />
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#ffffff' }}>Puri Ayat</Text>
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
                paddingHorizontal: 7,
                paddingVertical: 4,
                borderRadius: 8,
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="book-outline" size={12} color="#1b6b3c" />
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#1b6b3c' }}>Read Tafseer</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity
            onPress={onClose}
            style={{
              padding: 4,
              borderRadius: 12,
              backgroundColor: '#f3f4f6',
            }}
            activeOpacity={0.75}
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
          paddingVertical: 7,
          borderWidth: 1,
          borderColor: '#dcebe0',
          gap: 10,
        }}
      >
        <View style={{ flex: 1 }}>
          {loading ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
              <ActivityIndicator size="small" color="#1b6b3c" />
              <Text style={{ fontSize: 12, color: '#4b5563' }}>Loading meaning...</Text>
            </View>
          ) : wordData.offlineUnavailable ? (
            <Text style={{ fontSize: 12, color: '#6b7280' }}>
              Connect once to load word meaning & voice (cached offline after first view).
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

        <TouchableOpacity
          onPress={onPlayWordVoice}
          disabled={!onPlayWordVoice}
          activeOpacity={0.75}
        >
          <Text
            allowFontScaling={false}
            style={{
              fontFamily: arabicFontFamily || 'IndoPak-Nastaleeq',
              fontSize: 24,
              color: '#0a3d1f',
              paddingHorizontal: 6,
              paddingVertical: 5,
              includeFontPadding: true,
            }}
          >
            {wordData.arabic}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Voice Quick-Play Strip: Word Arabic | English Voice | Roman Voice | Ayah English Voice */}
      {!loading && !wordData.offlineUnavailable && (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            marginTop: 6,
            flexWrap: 'wrap',
          }}
        >
          {onPlayWordVoice && (wordData.audioUrl || wordData.arabic) && (
            <TouchableOpacity
              onPress={onPlayWordVoice}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: isBusyMode('word') ? '#1b6b3c' : '#eef6f0',
                borderWidth: 1,
                borderColor: isBusyMode('word') ? '#1b6b3c' : '#cde4d4',
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="volume-high-outline"
                size={12}
                color={isBusyMode('word') ? '#ffffff' : '#1b6b3c'}
              />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: isBusyMode('word') ? '#ffffff' : '#0a3d1f',
                }}
              >
                Lafz Awaz
              </Text>
            </TouchableOpacity>
          )}

          {onPlayEnglishVoice && !!wordData.english && (
            <TouchableOpacity
              onPress={onPlayEnglishVoice}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: isBusyMode('english') ? '#1b6b3c' : '#fefce8',
                borderWidth: 1,
                borderColor: isBusyMode('english') ? '#1b6b3c' : '#fde047',
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="mic-outline"
                size={12}
                color={isBusyMode('english') ? '#ffffff' : '#854d0e'}
              />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: isBusyMode('english') ? '#ffffff' : '#713f12',
                }}
              >
                English Awaz
              </Text>
            </TouchableOpacity>
          )}

          {onPlayRomanVoice && !!wordData.transliteration && (
            <TouchableOpacity
              onPress={onPlayRomanVoice}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: isBusyMode('roman') ? '#1b6b3c' : '#eff6ff',
                borderWidth: 1,
                borderColor: isBusyMode('roman') ? '#1b6b3c' : '#bfdbfe',
              }}
              activeOpacity={0.8}
            >
              <Ionicons
                name="chatbubble-outline"
                size={11}
                color={isBusyMode('roman') ? '#ffffff' : '#1d4ed8'}
              />
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: isBusyMode('roman') ? '#ffffff' : '#1e40af',
                }}
              >
                Roman Awaz
              </Text>
            </TouchableOpacity>
          )}

          {onPlayAyahEnglish && (
            <TouchableOpacity
              onPress={onPlayAyahEnglish}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderRadius: 8,
                backgroundColor: '#f3f4f6',
                borderWidth: 1,
                borderColor: '#d1d5db',
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="headset-outline" size={12} color="#374151" />
              <Text style={{ fontSize: 11, fontWeight: '700', color: '#374151' }}>
                Ayat English
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
}
