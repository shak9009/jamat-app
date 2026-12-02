import { StyleSheet, Dimensions } from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f8fdfa' },
  container: { flexGrow: 1, alignItems: 'center', paddingBottom: 30, backgroundColor: '#f8fdfa' },

  sliderWrapper: {
    width: SCREEN_WIDTH - 40,
    backgroundColor: '#fff',
    borderRadius: 24,
    marginTop: 20,
    marginBottom: 20,
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 8,
    overflow: 'hidden',
  },
  slide: { width: SCREEN_WIDTH - 40, flexDirection: 'row', alignItems: 'center', padding: 20 },
  slideImageWrapper: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#f5f9f6', padding: 5, marginRight: 15, borderWidth: 1, borderColor: '#e0ebd7', elevation: 2 },
  slideImage: { width: '100%', height: '100%', borderRadius: 30 },
  slideTextWrapper: { flex: 1 },
  slideTitle: { color: '#1b6b3c', fontSize: 16, fontWeight: '800' },
  slideSubtitle: { color: '#555', fontSize: 12.5, marginTop: 4, fontWeight: '500', lineHeight: 18 },
  pagination: { flexDirection: 'row', justifyContent: 'center', paddingBottom: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#e0e0e0', marginHorizontal: 3 },
  activeDot: { backgroundColor: '#1b6b3c', width: 14 },

  upcomingCard: {
    width: SCREEN_WIDTH - 40,
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 16,
    marginBottom: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  upcomingHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  iconCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#eef6f0', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  upcomingTitle: { color: '#2c3e50', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },

  upcomingDetails: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  upcomingPrayer: { color: '#111', fontSize: 30, fontWeight: '800', letterSpacing: -0.3 },
  upcomingMasjidProminent: { color: '#1b6b3c', fontSize: 16, fontWeight: '700', marginTop: 4 },
  azaanTimeText: { fontSize: 13, color: '#1b6b3c', fontWeight: '600', marginBottom: 2 },
  upcomingTime: { color: '#e67e22', fontSize: 24, fontWeight: '800' },

  upcomingFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#f0f0f0', paddingTop: 12 },
  masjidInfoRow: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 },
  upcomingMasjid: { color: '#555', fontSize: 14, fontWeight: '600', marginLeft: 6, flex: 1 },
  routeBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1b6b3c', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, shadowColor: '#1b6b3c', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4 },
  routeBtnText: { marginLeft: 5, color: '#fff', fontSize: 13, fontWeight: 'bold' },

  nextJamaatContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fff5eb', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12, marginTop: 15, borderWidth: 1, borderColor: '#ffe5d0' },
  nextJamaatText: { color: '#d35400', fontSize: 13, fontWeight: '600', marginLeft: 6, flex: 1 },

  gridSectionHeader: { width: SCREEN_WIDTH - 40, alignSelf: 'center', marginBottom: 15, marginTop: 10 },
  gridSectionTitle: { fontSize: 18, fontWeight: '800', color: '#2c3e50' },

  grid: { width: SCREEN_WIDTH - 20, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  card: { width: (SCREEN_WIDTH - 60) / 3, backgroundColor: '#fff', borderRadius: 20, padding: 15, alignItems: 'center', margin: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  cardIconWrapper: { width: 56, height: 56, borderRadius: 20, justifyContent: 'center', alignItems: 'center', marginBottom: 10 },
  cardText: { fontSize: 14, fontWeight: '700', color: '#333', textAlign: 'center' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { width: SCREEN_WIDTH - 40, backgroundColor: '#fff', borderRadius: 24, padding: 24, elevation: 10, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 15 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#1b6b3c' },
  modalDesc: { color: '#666', fontSize: 14, marginBottom: 20, lineHeight: 20 },
  textInput: { borderWidth: 1, borderColor: '#eaeaea', borderRadius: 16, padding: 16, height: 140, backgroundColor: '#fafafa', marginBottom: 24, fontSize: 15, color: '#333' },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between' },
  cancelBtn: { backgroundColor: '#f0f0f0', paddingVertical: 14, borderRadius: 16, flex: 0.47, alignItems: 'center' },
  cancelBtnText: { color: '#555', fontWeight: 'bold', fontSize: 15 },
  saveBtn: { backgroundColor: '#1b6b3c', paddingVertical: 14, borderRadius: 16, flex: 0.47, alignItems: 'center', shadowColor: '#1b6b3c', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5 },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },

  closeBtn: { backgroundColor: '#f0f0f0', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  emptyInbox: { textAlign: 'center', color: '#888', marginTop: 15, fontSize: 16, fontWeight: '600' },
  myRequestsList: { padding: 20 },
  reqItemCard: { backgroundColor: '#fff', padding: 16, borderRadius: 16, marginBottom: 15, borderWidth: 1, borderColor: '#eee', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  reqItemHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  reqItemDate: { fontSize: 13, color: '#888', fontWeight: '600' },
  reqItemMsg: { fontSize: 15, color: '#333', marginBottom: 15, fontWeight: '500', lineHeight: 22 },
  reqImage: { width: '100%', height: 150, borderRadius: 12, marginBottom: 15 },
  replyBox: { backgroundColor: '#f4f9f5', padding: 12, borderRadius: 10, flexDirection: 'row', alignItems: 'center' },
  replyBoxLabel: { fontSize: 13, color: '#555', marginRight: 5 },
  replyBoxText: { fontSize: 13 }
});

export default styles;
