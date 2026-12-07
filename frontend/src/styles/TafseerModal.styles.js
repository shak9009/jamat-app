import { StyleSheet } from 'react-native';
import { URDU_FONT_FAMILY } from '../constants/fonts';

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#edf3ee',
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0a3d1f',
  },
  subtitle: {
    fontSize: 12,
    color: '#1b6b3c',
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  langRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    marginBottom: 10,
  },
  langChip: {
    flexGrow: 1,
    minWidth: '30%',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: '#f4f7f4',
    borderWidth: 1,
    borderColor: '#dce5df',
    alignItems: 'center',
  },
  langChipActive: {
    backgroundColor: '#1b6b3c',
    borderColor: '#1b6b3c',
  },
  langChipText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#4b5563',
  },
  langChipTextActive: {
    color: '#ffffff',
  },
  body: {
    marginTop: 2,
  },
  ayahBox: {
    backgroundColor: '#f5faf6',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#dcebe0',
    marginBottom: 12,
  },
  ayahText: {
    fontSize: 21,
    lineHeight: 40,
    color: '#0a3d1f',
    textAlign: 'right',
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    color: '#6b7280',
  },
  errorText: {
    fontSize: 13,
    color: '#6b7280',
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  tafseerBody: {
    fontSize: 14.5,
    lineHeight: 24,
    color: '#1f2937',
  },
  tafseerBodyRTL: {
    fontSize: 16,
    lineHeight: 28,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  tafseerBodyUrdu: {
    fontFamily: URDU_FONT_FAMILY,
    fontWeight: 'normal',
    fontSize: 18,
    lineHeight: 35,
    includeFontPadding: true,
  },
});

export default styles;
