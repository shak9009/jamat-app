import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f4f9f5',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 40,
  },

  heroCard: {
    backgroundColor: '#0e4d29',
    borderRadius: 20,
    padding: 18,
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: '#d4af37',
    shadowColor: '#0a3d1f',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 10,
    elevation: 5,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  heroTitleCol: {
    flex: 1,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#ffffff',
  },
  heroUrdu: {
    fontSize: 20,
    color: '#ffd76a',
    marginTop: 2,
    textAlign: 'left',
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  statusBadgeSoon: {
    backgroundColor: '#ffd76a',
  },
  statusBadgeLive: {
    backgroundColor: '#22c55e',
  },
  statusBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  heroSubtitle: {
    fontSize: 12.5,
    color: '#d9f2e1',
    marginTop: 10,
    lineHeight: 18,
  },

  comingSoonBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#fffbeb',
    borderColor: '#f59e0b',
    borderWidth: 1,
    borderRadius: 14,
    padding: 13,
    marginBottom: 14,
  },
  comingSoonTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400e',
  },
  comingSoonText: {
    fontSize: 12,
    color: '#78350f',
    marginTop: 2,
    lineHeight: 17,
  },
  comingSoonUrdu: {
    fontSize: 14,
    color: '#92400e',
    marginTop: 4,
    textAlign: 'right',
  },

  card: {
    backgroundColor: '#ffffff',
    borderRadius: 18,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#e2eee6',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardDisabled: {
    opacity: 0.88,
    backgroundColor: '#f9fbfa',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0e4d29',
  },
  sectionSubUrdu: {
    fontSize: 14,
    color: '#4b6355',
    marginTop: -6,
    marginBottom: 10,
    textAlign: 'right',
  },

  fieldGroup: {
    marginBottom: 12,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#22332a',
  },
  labelUrdu: {
    fontSize: 13,
    color: '#526a5c',
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f5f9f6',
    borderWidth: 1,
    borderColor: '#d0e2d6',
    borderRadius: 12,
    paddingHorizontal: 12,
    minHeight: 46,
    gap: 8,
  },
  inputWrapDisabled: {
    backgroundColor: '#eef2f0',
    borderColor: '#d7dfda',
  },
  input: {
    flex: 1,
    fontSize: 14.5,
    color: '#1b2a22',
    paddingVertical: 10,
  },
  inputDisabledText: {
    color: '#6b7d72',
  },

  // Door No. and Area combined side-by-side row
  doorAreaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  doorCol: {
    flex: 0.36,
  },
  areaCol: {
    flex: 0.64,
  },
  subLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#5c7265',
    marginBottom: 4,
    textTransform: 'uppercase',
  },

  submitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0e4d29',
    borderRadius: 13,
    paddingVertical: 14,
    marginTop: 6,
  },
  submitBtnDisabled: {
    backgroundColor: '#94a39a',
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },

  // Master Admin controls
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f1f7f3',
    borderRadius: 13,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#d2e4d8',
  },
  toggleTextCol: {
    flex: 1,
    marginRight: 10,
  },
  toggleTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#163525',
  },
  toggleDesc: {
    fontSize: 11.5,
    color: '#4e6658',
    marginTop: 2,
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  statBox: {
    flex: 1,
    backgroundColor: '#f4f9f5',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#ddeae1',
  },
  statVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0e4d29',
  },
  statLbl: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#5b7064',
    marginTop: 2,
    textTransform: 'uppercase',
  },

  exportRow: {
    flexDirection: 'row',
    gap: 10,
  },
  exportBtnExcel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#1b6b3c',
    borderRadius: 12,
    paddingVertical: 12,
  },
  exportBtnPdf: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#b91c1c',
    borderRadius: 12,
    paddingVertical: 12,
  },
  exportBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },

  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f4f9f5',
    borderWidth: 1,
    borderColor: '#d0e2d6',
    borderRadius: 11,
    paddingHorizontal: 10,
    marginBottom: 12,
    gap: 7,
    minHeight: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: '#1b2a22',
    paddingVertical: 8,
  },

  setupNotice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#eef6ff',
    borderWidth: 1,
    borderColor: '#bfdbfe',
    borderRadius: 12,
    padding: 11,
    marginBottom: 12,
  },
  setupNoticeText: {
    flex: 1,
    fontSize: 11.5,
    color: '#1e3a8a',
    lineHeight: 16,
  },

  emptyBox: {
    alignItems: 'center',
    paddingVertical: 22,
    gap: 6,
  },
  emptyText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#6b7f72',
    textAlign: 'center',
  },

  recordCard: {
    backgroundColor: '#f9fcfa',
    borderRadius: 13,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#e0ebe4',
  },
  recordTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 6,
  },
  recordName: {
    flex: 1,
    fontSize: 14.5,
    fontWeight: '800',
    color: '#132a1d',
  },
  recordStatusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  recordStatusText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  recordLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  recordLineText: {
    flex: 1,
    fontSize: 12.5,
    color: '#3c5246',
  },
  recordActionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#e6efe9',
  },
  miniActionBtn: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 8,
  },
  miniActionText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#ffffff',
  },
});

export default styles;
