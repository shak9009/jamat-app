import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f9f5' },
  scrollContent: { padding: 20, paddingBottom: 40 },
  
  formContainer: { backgroundColor: '#fff', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 3, marginBottom: 25 },
  title: { fontSize: 24, fontWeight: '800', marginBottom: 20, color: '#1b6b3c', textAlign: 'center' },
  inputWrapper: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 12, paddingHorizontal: 15, marginBottom: 15, backgroundColor: '#fafafa' },
  input: { height: 52, fontSize: 16, color: '#333' },
  button: { backgroundColor: '#1b6b3c', borderRadius: 12, height: 52, justifyContent: 'center', alignItems: 'center', marginTop: 5, shadowColor: '#1b6b3c', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 6, elevation: 4 },
  buttonDisabled: { opacity: 0.7 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: 'bold', letterSpacing: 0.5 },

  // Registered Admins Grid
  sectionContainer: { marginTop: 10 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15, paddingHorizontal: 5 },
  dropdownHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#e0f0e3', paddingVertical: 12, borderRadius: 10, paddingLeft: 10, paddingRight: 15 },
  sectionIcon: { fontSize: 22, marginRight: 10 },
  sectionTitle: { fontSize: 20, fontWeight: '800', color: '#222' },
  
  adminsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  adminProfileCard: { width: '48%', backgroundColor: '#fff', borderRadius: 14, padding: 16, alignItems: 'center', marginBottom: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2, borderWidth: 1, borderColor: '#f0f0f0' },
  adminAvatar: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#e0f0e3', justifyContent: 'center', alignItems: 'center', marginBottom: 12, borderWidth: 3, borderColor: '#fff', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  adminAvatarText: { fontSize: 26, fontWeight: '900', color: '#1b6b3c' },
  adminName: { fontSize: 15, fontWeight: '700', color: '#222', textAlign: 'center', marginBottom: 2 },
  adminMasjidName: { fontSize: 11, fontWeight: '600', color: '#1b6b3c', textAlign: 'center', marginBottom: 4, backgroundColor: '#eef6f0', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
  adminPhone: { fontSize: 12, color: '#666', textAlign: 'center', marginBottom: 6, fontWeight: '500' },
  adminDate: { fontSize: 11, color: '#aaa', textAlign: 'center', marginBottom: 15 },
  
  actionRow: { flexDirection: 'row', justifyContent: 'space-around', width: '100%', borderTopWidth: 1, borderTopColor: '#f0f0f0', paddingTop: 12 },
  actionBtnEdit: { backgroundColor: '#e0f0e3', padding: 8, borderRadius: 8 },
  actionBtnDelete: { backgroundColor: '#ffe5e5', padding: 8, borderRadius: 8 },
  actionIcon: { fontSize: 16 },
  
  emptyText: { color: '#888', fontSize: 14, fontStyle: 'italic', padding: 10, textAlign: 'center', width: '100%' },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: '#fff', width: '100%', borderRadius: 16, padding: 25, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 10 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: '#333', marginBottom: 20, textAlign: 'center' },
  label: { fontSize: 13, fontWeight: '600', color: '#555', marginBottom: 5, marginLeft: 5 },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 15 },
  modalBtnCancel: { width: '48%', paddingVertical: 14, borderRadius: 10, backgroundColor: '#f0f0f0', alignItems: 'center' },
  modalBtnCancelText: { color: '#555', fontWeight: 'bold' },
  modalBtnSave: { width: '48%', paddingVertical: 14, borderRadius: 10, backgroundColor: '#1b6b3c', alignItems: 'center' },
  modalBtnSaveText: { color: '#fff', fontWeight: 'bold' },

  // Avatar Picker Styles
  avatarPicker: { alignSelf: 'center', marginBottom: 20, width: 100, height: 100, borderRadius: 50, backgroundColor: '#f0f0f0', overflow: 'hidden', borderWidth: 2, borderColor: '#1b6b3c', justifyContent: 'center', alignItems: 'center' },
  avatarImage: { width: '100%', height: '100%' },
  avatarPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  avatarIcon: { fontSize: 30, marginBottom: 5 },
  avatarText: { fontSize: 12, color: '#666', fontWeight: '600' },
  
  avatarImageSmall: { width: '100%', height: '100%', borderRadius: 30 },
  
  avatarPickerModal: { alignSelf: 'center', marginBottom: 15, width: 90, height: 90, borderRadius: 45, backgroundColor: '#f0f0f0', overflow: 'hidden', borderWidth: 2, borderColor: '#1b6b3c', justifyContent: 'center', alignItems: 'center' },
  avatarImageModal: { width: '100%', height: '100%' },
  avatarPlaceholderModal: { justifyContent: 'center', alignItems: 'center' },

  masjidSelector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 12, paddingHorizontal: 15, height: 52, backgroundColor: '#fafafa', marginBottom: 15 },
  masjidSelectorText: { fontSize: 16, color: '#333' },
  masjidSelectorIcon: { fontSize: 12, color: '#666' },
  masjidOption: { paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  masjidOptionText: { fontSize: 16, color: '#333' }
});

export default styles;
