import React, { useMemo, useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Dimensions,
  Alert,
  Linking,
  AppState,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { URDU_FONT_FAMILY } from '../constants/fonts';
import {
  exportRukuniyatIdCardPdf,
  prepareAndSendRukuniyatPdfOnWhatsApp,
  shareLocalPdfFile,
} from '../services/rukuniyatExportService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

function maskAadhaar(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 12);
  if (digits.length >= 4) {
    return `XXXX XXXX ${digits.slice(-4)}`;
  }
  return 'XXXX XXXX XXXX';
}

function formatDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getMemberCode(record) {
  const raw = String(record?.id || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (raw.length >= 8) return `RKN-${raw.slice(0, 8)}`;
  return `RKN-${String(record?.phone || 'MEMBER').slice(-6)}`;
}

function getStatusColors(isPaid, status) {
  if (isPaid) {
    return { label: 'PAID', bg: '#dcfce7', text: '#166534', border: '#86efac' };
  }
  const s = String(status || 'pending').toLowerCase();
  if (s === 'rejected') {
    return { label: 'REJECTED', bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' };
  }
  return { label: 'PENDING', bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
}

/**
 * Wide Landscape CR-80 Style Official Rukuniyat Identity Card.
 * Built wide and sleek (horizontal 3-zone grid) so names and details stay on clean lines
 * with zero vertical stretching or awkward text clipping.
 */
export function RukuniyatIdCard({ record, localPhotoUri = null, cardWidth = null }) {
  const [liveTime, setLiveTime] = useState(() =>
    new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  useEffect(() => {
    const t = setInterval(() => {
      setLiveTime(
        new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const urduStyle = useMemo(
    () => ({
      fontFamily: URDU_FONT_FAMILY,
      fontWeight: 'normal',
      writingDirection: 'rtl',
      includeFontPadding: true,
    }),
    []
  );

  if (!record) return null;

  const photoSrc = record.photo_url || localPhotoUri || null;
  const payRaw = String(record.payment_status || '').toLowerCase();
  const isPaid = payRaw === 'paid' || payRaw === 'completed';
  const payAmount = Number(record.payment_amount) || 0;
  const badge = getStatusColors(isPaid, record.status);
  const memberCode = getMemberCode(record);
  const combinedAddr = [record.door_no ? `D.No ${record.door_no}` : '', record.area || '']
    .filter(Boolean)
    .join(', ');
  const masjidLabel = String(record.masjid_name || '-').trim() || '-';
  const qrPayload = `SJAH-KRNL|${memberCode}|${record.name || ''}|${record.phone || ''}|${masjidLabel}`;

  // Wide landscape proportion: always wide enough so names & details never wrap awkwardly
  const resolvedWidth = cardWidth || Math.max(410, SCREEN_WIDTH - 24);
  const watermarkLine = `${memberCode} • ${record.phone || ''} • DO NOT COPY • `;

  // Strictly refuse to expose Identity Card content before payment is marked PAID
  if (!isPaid) {
    return (
      <View style={[styles.lockedCardBox, { width: Math.min(resolvedWidth, SCREEN_WIDTH - 32) }]}>
        <Ionicons name="lock-closed" size={28} color="#92400e" />
        <Text style={styles.lockedCardTitle}>Identity Card Locked</Text>
        <Text style={styles.lockedCardText}>
          Opens ONLY after your Masjid Admin marks your offline fee as PAID.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.card, { width: resolvedWidth }]}>
      {/* Live Anti-Fake Security Bar */}
      <View style={styles.liveSecBar}>
        <View style={styles.liveDot} />
        <Text style={styles.liveSecText}>LIVE VERIFIED • {liveTime}</Text>
      </View>

      {/* Top Emerald & Gold Header Ribbon */}
      <View style={styles.header}>
        <View style={styles.logoFrame}>
          <Image
            source={require('../../assets/JamatLogo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
        <View style={styles.headerTextCol}>
          <Text style={styles.orgTitle}>SHAHRI JAMIYAT AHL E HADEES KURNOOL</Text>
          <Text style={[styles.orgUrdu, urduStyle]} allowFontScaling={false}>
            شہری جمعیت اہلِ حدیث کرنول — رکنیت شناختی کارڈ
          </Text>
        </View>
        <View style={styles.cardTypePill}>
          <Text style={styles.cardTypePillText}>RUKUNIYAT</Text>
        </View>
      </View>

      <View style={styles.goldStripe} />

      {/* 3-Zone Wide Landscape Body: Photo | Details Grid | QR Verification */}
      <View style={styles.body}>
        {/* Left: Photo + Approval Pill */}
        <View style={styles.leftCol}>
          <View style={styles.photoFrame}>
            {photoSrc ? (
              <Image source={{ uri: photoSrc }} style={styles.photo} resizeMode="cover" />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Ionicons name="person" size={34} color="#7c9686" />
                <Text style={styles.noPhotoText}>PHOTO</Text>
              </View>
            )}
          </View>
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: badge.bg, borderColor: badge.border },
            ]}
          >
            <Text style={[styles.statusBadgeText, { color: badge.text }]}>
              {badge.label}
            </Text>
          </View>
        </View>

        {/* Center: Clean Horizontal 2-Column Details Grid */}
        <View style={styles.centerCol}>
          <Text style={styles.memberIdText}>{memberCode}</Text>
          <Text style={styles.memberName}>{record.name || 'Member'}</Text>

          <View style={styles.metaFullRow}>
            <Text style={styles.fieldLabel}>MASJID</Text>
            <Text style={[styles.fieldValue, { color: '#0c4324' }]} numberOfLines={1}>
              {masjidLabel}
            </Text>
          </View>

          <View style={styles.metaGridRow}>
            <View style={styles.metaCell}>
              <Text style={styles.fieldLabel}>MOBILE</Text>
              <Text style={styles.fieldValue}>{record.phone || '-'}</Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.fieldLabel}>AADHAAR (MASKED)</Text>
              <Text style={styles.fieldValue}>{maskAadhaar(record.aadhaar)}</Text>
            </View>
          </View>

          <View style={styles.metaFullRow}>
            <Text style={styles.fieldLabel}>DOOR NO. & AREA</Text>
            <Text style={styles.fieldValue}>{combinedAddr || '-'}</Text>
          </View>

          <View style={styles.metaGridRow}>
            <View style={styles.metaCell}>
              <Text style={styles.fieldLabel}>PAYMENT</Text>
              <Text
                style={[
                  styles.fieldValue,
                  { color: isPaid ? '#15803d' : '#b45309' },
                ]}
              >
                {isPaid
                  ? payAmount > 0
                    ? `PAID (₹${payAmount})`
                    : 'PAID'
                  : payAmount > 0
                    ? `PENDING (₹${payAmount})`
                    : 'PENDING'}
              </Text>
            </View>
            <View style={styles.metaCell}>
              <Text style={styles.fieldLabel}>REGISTERED</Text>
              <Text style={styles.fieldValue}>{formatDateTime(record.created_at)}</Text>
            </View>
          </View>
        </View>

        {/* Right: QR Verification */}
        <View style={styles.rightQrCol}>
          <View style={styles.qrBox}>
            <QRCode value={qrPayload} size={58} backgroundColor="#ffffff" color="#0c4324" />
          </View>
          <Text style={styles.qrHint}>SCAN TO</Text>
          <Text style={styles.qrHint}>VERIFY</Text>
        </View>
      </View>

      {/* Slim Official Footer Strip */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Official Digital Rukuniyat Card • Shahri Jamiyat Ahl E Hadees Kurnool, A.P.
        </Text>
      </View>

      {/* Diagonal Anti-Copy Traceable Security Watermark */}
      <View pointerEvents="none" style={styles.watermarkLayer}>
        {[0, 1, 2, 3, 4].map((rowIdx) => (
          <Text key={rowIdx} style={styles.watermarkRow} numberOfLines={1}>
            {watermarkLine.repeat(3)}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * Fullscreen modal displaying the wide landscape Identity Card + Download PDF button.
 */
export default function RukuniyatIdCardModal({
  visible,
  record,
  localPhotoUri = null,
  onClose,
}) {
  const [downloading, setDownloading] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppActive(nextState === 'active');
    });
    return () => sub?.remove?.();
  }, []);

  const modalPayRaw = String(record?.payment_status || '').toLowerCase();
  const isModalPaid = modalPayRaw === 'paid' || modalPayRaw === 'completed';

  const handleDownloadCard = async () => {
    if (!record || downloading) return;
    if (!isModalPaid) {
      Alert.alert(
        'Download Locked',
        'ID Card PDF Download is enabled only after your Masjid Admin marks payment as PAID.'
      );
      return;
    }
    setDownloading(true);
    try {
      const res = await exportRukuniyatIdCardPdf(record, localPhotoUri);
      Toast.show({
        type: 'success',
        text1: 'ID Card Downloaded!',
        text2: res.hasPhoto
          ? `${res.fileName} (Logo, Photo & QR included).`
          : `${res.fileName} (Logo & QR included).`,
      });
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'Download Failed',
        text2: err?.message || 'Could not download ID Card PDF.',
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleWhatsAppCard = async () => {
    if (!record || sendingWa) return;
    if (!isModalPaid) {
      Alert.alert(
        'WhatsApp Locked',
        'ID Card PDF WhatsApp send is enabled only after your Masjid Admin marks payment as PAID.'
      );
      return;
    }
    setSendingWa(true);
    try {
      const res = await prepareAndSendRukuniyatPdfOnWhatsApp(record, localPhotoUri);
      if (res.autoSent) {
        Toast.show({
          type: 'success',
          text1: 'Sent on WhatsApp!',
          text2: `ID Card PDF sent to ${res.displayPhone}.`,
        });
        return;
      }

      const buttons = [
        { text: 'Cancel', style: 'cancel' },
        ...(res.fileUri
          ? [
              {
                text: 'Share PDF File',
                onPress: () => shareLocalPdfFile(res.fileUri).catch(() => {}),
              },
            ]
          : []),
        {
          text: `Open Chat (${res.displayPhone})`,
          onPress: () => {
            Linking.openURL(res.whatsappUrl).catch(() => {
              Alert.alert('WhatsApp Not Found', `Open manually for ${res.displayPhone}`);
            });
          },
        },
      ];
      Alert.alert(
        'Send ID Card on WhatsApp',
        `Ready for registered number ${res.displayPhone}.\n\nTap "Open Chat" to send the direct PDF download link to ${res.displayPhone}, or "Share PDF File" to attach the PDF directly.`,
        buttons
      );
    } catch (err) {
      Toast.show({
        type: 'error',
        text1: 'WhatsApp Failed',
        text2: err?.message || 'Could not prepare WhatsApp PDF.',
      });
    } finally {
      setSendingWa(false);
    }
  };

  return (
    <Modal
      visible={Boolean(visible && record)}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <Text style={styles.modalHeading}>Rukuniyat Identity Card</Text>
        <Text style={styles.modalSubHint}>Swipe left/right if needed on small screens</Text>

        {!appActive ? (
          <View style={styles.privacyShieldBox}>
            <Ionicons name="shield-checkmark" size={34} color="#ffd76a" />
            <Text style={styles.privacyShieldTitle}>Protected Identity Card</Text>
          </View>
        ) : !isModalPaid ? (
          <View style={styles.lockedDownloadBanner}>
            <Ionicons name="lock-closed" size={20} color="#fde68a" />
            <Text style={styles.lockedDownloadBannerText}>
              Identity Card Locked — opens ONLY after Masjid Admin marks payment as PAID.
            </Text>
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalScrollContent}
          >
            <RukuniyatIdCard
              record={record}
              localPhotoUri={localPhotoUri}
              cardWidth={Math.max(430, Math.min(500, SCREEN_WIDTH + 60))}
            />
          </ScrollView>
        )}

        <View style={styles.modalActionsRow}>
          {isModalPaid ? (
            <>
              <TouchableOpacity
                style={styles.downloadBtn}
                onPress={handleDownloadCard}
                disabled={downloading || sendingWa}
                activeOpacity={0.85}
              >
                {downloading ? (
                  <ActivityIndicator size="small" color="#0c4324" />
                ) : (
                  <Ionicons name="download" size={16} color="#0c4324" />
                )}
                <Text style={styles.downloadBtnText}>
                  {downloading ? 'Saving...' : 'Download PDF'}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.waBtn}
                onPress={handleWhatsAppCard}
                disabled={downloading || sendingWa}
                activeOpacity={0.85}
              >
                {sendingWa ? (
                  <ActivityIndicator size="small" color="#ffffff" />
                ) : (
                  <Ionicons name="logo-whatsapp" size={16} color="#ffffff" />
                )}
                <Text style={styles.waBtnText}>
                  {sendingWa ? 'Preparing...' : 'WhatsApp'}
                </Text>
              </TouchableOpacity>
            </>
          ) : null}

          <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.85}>
            <Ionicons name="close-circle" size={16} color="#ffffff" />
            <Text style={styles.closeBtnText}>Close</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 26, 14, 0.84)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 24,
  },
  modalHeading: {
    fontSize: 17,
    fontWeight: '800',
    color: '#ffd76a',
    letterSpacing: 0.4,
  },
  modalSubHint: {
    fontSize: 11,
    color: '#d9f2e1',
    marginTop: 3,
    marginBottom: 14,
  },
  horizontalScrollContent: {
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  modalActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 18,
    paddingHorizontal: 14,
  },
  downloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#ffd76a',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  downloadBtnText: {
    color: '#0c4324',
    fontSize: 12.8,
    fontWeight: '900',
  },
  waBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#16a34a',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  waBtnText: {
    color: '#ffffff',
    fontSize: 12.8,
    fontWeight: '800',
  },
  lockedDownloadBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(180, 83, 9, 0.28)',
    borderWidth: 1,
    borderColor: '#f59e0b',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginTop: 14,
    marginHorizontal: 18,
  },
  lockedDownloadBannerText: {
    flexShrink: 1,
    color: '#fef3c7',
    fontSize: 11.8,
    fontWeight: '700',
    textAlign: 'center',
  },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0c4324',
    borderWidth: 1,
    borderColor: '#ffd76a',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  closeBtnText: {
    color: '#ffffff',
    fontSize: 12.8,
    fontWeight: '800',
  },
  lockedCardBox: {
    backgroundColor: '#fffbeb',
    borderWidth: 1.5,
    borderColor: '#f59e0b',
    borderRadius: 14,
    paddingVertical: 26,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  lockedCardTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: '#92400e',
  },
  lockedCardText: {
    fontSize: 12,
    color: '#78350f',
    textAlign: 'center',
    lineHeight: 17,
  },
  liveSecBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#062614',
    paddingVertical: 3,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#4ade80',
  },
  liveSecText: {
    fontSize: 8.5,
    fontWeight: '900',
    color: '#dcfce7',
    letterSpacing: 0.9,
  },
  watermarkLayer: {
    position: 'absolute',
    top: -10,
    left: -40,
    right: -40,
    bottom: -10,
    justifyContent: 'space-around',
    alignItems: 'center',
    transform: [{ rotate: '-18deg' }],
    opacity: 0.085,
  },
  watermarkRow: {
    fontSize: 11,
    fontWeight: '900',
    color: '#0c4324',
    letterSpacing: 1.2,
  },
  privacyShieldBox: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 40,
    paddingHorizontal: 28,
    borderRadius: 16,
    backgroundColor: '#0c4324',
    borderWidth: 1.5,
    borderColor: '#d4af37',
  },
  privacyShieldTitle: {
    color: '#ffd76a',
    fontSize: 15,
    fontWeight: '900',
  },

  // Wide Landscape CR-80 Card
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#d4af37',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 14,
    elevation: 10,
  },
  header: {
    backgroundColor: '#0c4324',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  logoFrame: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ffffff',
    padding: 3,
    borderWidth: 1.5,
    borderColor: '#ffd76a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    width: 36,
    height: 36,
  },
  headerTextCol: {
    flex: 1,
  },
  orgTitle: {
    fontSize: 12.5,
    fontWeight: '900',
    color: '#ffd76a',
    letterSpacing: 0.3,
  },
  orgUrdu: {
    fontSize: 13,
    color: '#e5f5eb',
    textAlign: 'left',
    marginTop: 1,
  },
  cardTypePill: {
    backgroundColor: '#ffd76a',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cardTypePillText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#0c4324',
    letterSpacing: 0.4,
  },
  goldStripe: {
    height: 3,
    backgroundColor: '#d4af37',
  },
  body: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 12,
    gap: 12,
    backgroundColor: '#ffffff',
  },
  leftCol: {
    width: 78,
    alignItems: 'center',
    gap: 6,
  },
  photoFrame: {
    width: 74,
    height: 90,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#d4af37',
    overflow: 'hidden',
    backgroundColor: '#eef5f0',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  photoPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  noPhotoText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#7c9686',
  },
  statusBadge: {
    width: '100%',
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
  },
  statusBadgeText: {
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  centerCol: {
    flex: 1,
    gap: 5,
  },
  memberIdText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#8f680d',
    letterSpacing: 0.4,
  },
  memberName: {
    fontSize: 15.5,
    fontWeight: '900',
    color: '#0c4324',
    marginTop: -2,
    marginBottom: 2,
  },
  metaGridRow: {
    flexDirection: 'row',
    gap: 10,
  },
  metaCell: {
    flex: 1,
  },
  metaFullRow: {
    width: '100%',
  },
  fieldLabel: {
    fontSize: 7.5,
    fontWeight: '800',
    color: '#6b8274',
    letterSpacing: 0.4,
  },
  fieldValue: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#172b20',
    marginTop: 1,
  },
  rightQrCol: {
    width: 68,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  qrBox: {
    padding: 4,
    backgroundColor: '#ffffff',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#cfe2d6',
  },
  qrHint: {
    fontSize: 7,
    fontWeight: '800',
    color: '#4e6958',
    letterSpacing: 0.4,
  },
  footer: {
    backgroundColor: '#0c4324',
    paddingVertical: 5,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 8.8,
    fontWeight: '700',
    color: '#ffd76a',
    letterSpacing: 0.25,
  },
});
