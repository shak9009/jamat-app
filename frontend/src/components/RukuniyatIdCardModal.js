import React, { useMemo } from 'react';
import {
  View,
  Text,
  Image,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { Ionicons } from '@expo/vector-icons';
import { URDU_FONT_FAMILY } from '../constants/fonts';

function formatAadhaarGrouped(raw) {
  const digits = String(raw || '').replace(/\D/g, '').slice(0, 12);
  if (digits.length === 12) {
    return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
  }
  return String(raw || '-');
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

function getStatusColors(status) {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'approved' || s === 'verified') {
    return { bg: '#dcfce7', text: '#166534', border: '#86efac' };
  }
  if (s === 'rejected') {
    return { bg: '#fee2e2', text: '#991b1b', border: '#fca5a5' };
  }
  return { bg: '#fef3c7', text: '#92400e', border: '#fcd34d' };
}

/**
 * Compact palm-sized ("ek baalish") official Rukuniyat Identity Card.
 * Top banner features logo + "SHAHAR JAMAAT-E-AHLE HADEES, KURNOOL • RUKUNIYAT".
 */
export function RukuniyatIdCard({ record, localPhotoUri = null }) {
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
  const badge = getStatusColors(record.status);
  const memberCode = getMemberCode(record);
  const combinedAddr = [record.door_no ? `D.No ${record.door_no}` : '', record.area || '']
    .filter(Boolean)
    .join(', ');
  const payStatus = String(record.payment_status || 'pending').toUpperCase();
  const payAmount = Number(record.payment_amount) || 0;
  const qrPayload = `SJAH-KRNL|${memberCode}|${record.name || ''}|${record.phone || ''}`;

  return (
    <View style={styles.card}>
      {/* Top Organization Header with Logo */}
      <View style={styles.header}>
        <View style={styles.logoFrame}>
          <Image
            source={require('../../assets/JamatLogo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </View>
        <View style={styles.headerTextCol}>
          <Text style={styles.orgTitle}>
            SHAHAR JAMAAT-E-AHLE HADEES
          </Text>
          <Text style={styles.orgSub}>
            KURNOOL • RUKUNIYAT IDENTITY CARD
          </Text>
          <Text style={[styles.orgUrdu, urduStyle]} allowFontScaling={false}>
            شہر جمعیت اہل حدیث کرنول — رکنیت کارڈ
          </Text>
        </View>
      </View>

      {/* Gold Accent Rule */}
      <View style={styles.goldStripe} />

      {/* Main Compact Body */}
      <View style={styles.body}>
        {/* Left: Photo + QR Code */}
        <View style={styles.leftCol}>
          <View style={styles.photoFrame}>
            {photoSrc ? (
              <Image source={{ uri: photoSrc }} style={styles.photo} resizeMode="cover" />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Ionicons name="person" size={40} color="#7c9686" />
                <Text style={styles.noPhotoText}>NO PHOTO</Text>
              </View>
            )}
          </View>
          <View style={styles.qrBox}>
            <QRCode value={qrPayload} size={62} backgroundColor="#ffffff" color="#0c4324" />
          </View>
        </View>

        {/* Right: Member Details */}
        <View style={styles.rightCol}>
          <View style={styles.idTopRow}>
            <Text style={styles.memberIdText}>{memberCode}</Text>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: badge.bg, borderColor: badge.border },
              ]}
            >
              <Text style={[styles.statusBadgeText, { color: badge.text }]}>
                {String(record.status || 'pending').toUpperCase()}
              </Text>
            </View>
          </View>

          <Text style={styles.memberName}>
            {record.name || 'Member'}
          </Text>

          <View style={styles.detailRow}>
            <Text style={styles.detailLbl}>Phone:</Text>
            <Text style={styles.detailVal}>
              {record.phone || '-'}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLbl}>Aadhaar:</Text>
            <Text style={styles.detailVal}>
              {formatAadhaarGrouped(record.aadhaar)}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLbl}>Address:</Text>
            <Text style={styles.detailVal}>
              {combinedAddr || '-'}
            </Text>
          </View>

          <View style={styles.detailRow}>
            <Text style={styles.detailLbl}>Payment:</Text>
            <Text
              style={[
                styles.detailVal,
                {
                  color:
                    payStatus === 'PAID' || payStatus === 'FREE' ? '#15803d' : '#b45309',
                  fontWeight: '800',
                },
              ]}
            >
              {payAmount > 0 ? `${payStatus} (₹${payAmount})` : payStatus}
              {record.payment_ref ? ` • ${record.payment_ref}` : ''}
            </Text>
          </View>

          <View style={styles.dateBox}>
            <Ionicons name="calendar" size={13} color="#0c4324" />
            <Text style={styles.dateText}>
              Registered: {formatDateTime(record.created_at)}
            </Text>
          </View>
        </View>
      </View>

      {/* Footer Band */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>Official Digital Rukuniyat Card • Kurnool, A.P.</Text>
      </View>
    </View>
  );
}

/**
 * Tap-to-open Identity Card Modal (used by Users, Admins & Master Admin).
 */
export default function RukuniyatIdCardModal({
  visible,
  record,
  localPhotoUri = null,
  onClose,
}) {
  return (
    <Modal
      visible={Boolean(visible && record)}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <ScrollView
          contentContainerStyle={styles.modalScroll}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.modalCardWrap}>
            <Text style={styles.modalHeading}>Rukuniyat Identity Card</Text>
            <RukuniyatIdCard record={record} localPhotoUri={localPhotoUri} />
            <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.85}>
              <Ionicons name="close-circle" size={18} color="#ffffff" />
              <Text style={styles.closeBtnText}>Close Card</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 26, 14, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 24,
  },
  modalCardWrap: {
    alignItems: 'center',
    width: '100%',
    maxWidth: 420,
  },
  modalHeading: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#ffd76a',
    marginBottom: 12,
    letterSpacing: 0.4,
  },
  card: {
    width: '100%',
    maxWidth: 404,
    minHeight: 286,
    backgroundColor: '#f9fcf9',
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#d4af37',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
    elevation: 10,
  },
  header: {
    backgroundColor: '#0c4324',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 11,
  },
  logoFrame: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ffffff',
    padding: 4,
    borderWidth: 1.5,
    borderColor: '#ffd76a',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logo: {
    width: 46,
    height: 46,
  },
  headerTextCol: {
    flex: 1,
  },
  orgTitle: {
    fontSize: 13.5,
    fontWeight: '900',
    color: '#ffd76a',
    letterSpacing: 0.35,
    lineHeight: 18,
  },
  orgSub: {
    fontSize: 10.2,
    fontWeight: '800',
    color: '#e5f5eb',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  orgUrdu: {
    fontSize: 14.5,
    color: '#ffffff',
    textAlign: 'left',
    marginTop: 2,
  },
  goldStripe: {
    height: 3.5,
    backgroundColor: '#d4af37',
  },
  body: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    paddingVertical: 16,
    gap: 14,
    backgroundColor: '#ffffff',
  },
  leftCol: {
    width: 98,
    alignItems: 'center',
    gap: 10,
  },
  photoFrame: {
    width: 94,
    height: 116,
    borderRadius: 11,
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
    fontSize: 8.5,
    fontWeight: '800',
    color: '#7c9686',
    marginTop: 3,
  },
  qrBox: {
    padding: 5,
    backgroundColor: '#ffffff',
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#d4e4da',
  },
  rightCol: {
    flex: 1,
    gap: 6,
    justifyContent: 'center',
  },
  idTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 5,
  },
  memberIdText: {
    fontSize: 11.2,
    fontWeight: '800',
    color: '#0c4324',
    letterSpacing: 0.3,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusBadgeText: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  memberName: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#102a1b',
    lineHeight: 22,
    marginTop: 2,
    marginBottom: 3,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
  },
  detailLbl: {
    fontSize: 10.8,
    fontWeight: '800',
    color: '#5a7464',
    width: 56,
    lineHeight: 16,
  },
  detailVal: {
    flex: 1,
    fontSize: 11.4,
    fontWeight: '700',
    color: '#1c2d23',
    lineHeight: 16,
  },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#eef6f0',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 6,
    marginTop: 5,
  },
  dateText: {
    flex: 1,
    fontSize: 10,
    fontWeight: '800',
    color: '#0c4324',
    lineHeight: 14,
  },
  footer: {
    backgroundColor: '#0c4324',
    paddingVertical: 8,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#ffd76a',
    letterSpacing: 0.3,
  },
  closeBtn: {
    marginTop: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0c4324',
    borderWidth: 1,
    borderColor: '#ffd76a',
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  closeBtnText: {
    color: '#ffffff',
    fontSize: 13.5,
    fontWeight: '800',
  },
});
