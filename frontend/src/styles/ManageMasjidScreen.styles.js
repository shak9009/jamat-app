import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f9f5' },
  
  addButton: { backgroundColor: '#1b6b3c', margin: 20, paddingVertical: 16, borderRadius: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', elevation: 8, shadowColor: '#1b6b3c', shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },
  addButtonText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },
  
  gridContainer: { paddingHorizontal: 15, paddingBottom: 30 },
  gridRow: { justifyContent: 'space-between', marginBottom: 15 },
  
  masjidCard: { width: '48%', backgroundColor: '#fff', borderRadius: 20, overflow: 'hidden', elevation: 4, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, position: 'relative' },
  cardImage: { width: '100%', height: 140, resizeMode: 'cover' },
  cardImagePlaceholder: { width: '100%', height: 140, backgroundColor: '#e9f2eb', justifyContent: 'center', alignItems: 'center' },
  cardOverlay: { position: 'absolute', top: 0, left: 0, right: 0, height: 140, backgroundColor: 'rgba(0,0,0,0.2)' },
  cardContent: { padding: 15, backgroundColor: '#fff' },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#111', marginBottom: 4 },
  cardAddress: { fontSize: 12, color: '#777', fontWeight: '500', lineHeight: 16 },
  editIconBtn: { position: 'absolute', top: 10, right: 10, width: 32, height: 32, borderRadius: 16, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4, elevation: 4, zIndex: 2 },
  deleteIconBtn: { position: 'absolute', top: 10, right: 48, width: 32, height: 32, borderRadius: 16, backgroundColor: '#fee', justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 4, elevation: 4, zIndex: 2 },
  
  emptyText: { textAlign: 'center', marginTop: 40, color: '#888', fontSize: 16, fontWeight: '600' },

  // Modal Styles
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 40, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee', elevation: 2 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#1b6b3c' },
  closeBtn: { backgroundColor: '#f0f0f0', width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
  
  formContainer: { padding: 20 },
  formSection: { backgroundColor: '#fff', padding: 20, borderRadius: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#1b6b3c', marginBottom: 15, borderBottomWidth: 1, borderBottomColor: '#eee', paddingBottom: 10 },
  
  label: { fontSize: 13, fontWeight: '700', color: '#555', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.5 },
  input: { backgroundColor: '#f9f9f9', borderWidth: 1, borderColor: '#eaeaea', borderRadius: 12, paddingHorizontal: 16, height: 54, fontSize: 15, color: '#333', marginBottom: 15 },
  
  imagePickerBtn: { borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: '#eaeaea', backgroundColor: '#f9f9f9', borderStyle: 'dashed' },
  previewImage: { width: '100%', height: 200, resizeMode: 'cover' },
  imagePlaceholderBox: { height: 160, justifyContent: 'center', alignItems: 'center' },
  cameraIconWrap: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#eef6f0', justifyContent: 'center', alignItems: 'center' },
  
  timingHeader: { flexDirection: 'row', paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: '#eee', marginBottom: 15 },
  timingHeaderCol: { flex: 1, fontWeight: '800', color: '#888', textAlign: 'center', fontSize: 12, textTransform: 'uppercase' },
  timingRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  prayerLabel: { flex: 1.2, fontSize: 15, fontWeight: '700', color: '#333' },
  timeInputTouch: { flex: 1, backgroundColor: '#f9f9f9', borderWidth: 1, borderColor: '#eaeaea', borderRadius: 10, height: 44, marginHorizontal: 5, justifyContent: 'center', alignItems: 'center' },
  timeText: { fontSize: 14, color: '#111', fontWeight: '600' },
  addMemberBtn: { paddingVertical: 12, paddingHorizontal: 15, backgroundColor: '#eef6f0', borderRadius: 10, alignSelf: 'flex-start', marginTop: 5 },
  addMemberText: { color: '#1b6b3c', fontWeight: '800', fontSize: 13 },
  memberInputWrapper: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f9f9f9', borderWidth: 1, borderColor: '#eaeaea', borderRadius: 12, padding: 6, marginBottom: 15 },
  memberImagePicker: { width: 42, height: 42, borderRadius: 10, backgroundColor: '#eef6f0', justifyContent: 'center', alignItems: 'center', marginRight: 10, overflow: 'hidden' },
  memberImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  memberInput: { flex: 1, height: 42, fontSize: 15, color: '#333' },
  deleteMemberBtnInline: { padding: 10, justifyContent: 'center', alignItems: 'center' },

  saveBtn: { backgroundColor: '#1b6b3c', marginTop: 10, paddingVertical: 18, borderRadius: 16, alignItems: 'center', shadowColor: '#1b6b3c', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.3, shadowRadius: 10, elevation: 6 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },

  // Admin Banner Styles
  assignedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eef6f0',
    borderColor: '#c3e6cb',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginHorizontal: 15,
    marginTop: 15,
    marginBottom: 10,
  },
  bannerIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    elevation: 1,
  },
  assignedBannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1b6b3c',
    marginBottom: 2,
  },
  assignedBannerSubtitle: {
    fontSize: 12,
    color: '#3d6349',
    lineHeight: 16,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 60,
    paddingHorizontal: 30,
  },
});

export default styles;
