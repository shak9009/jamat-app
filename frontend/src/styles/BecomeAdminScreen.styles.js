import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, backgroundColor: '#f4f9f5' },
  title: { fontSize: 24, fontWeight: '900', color: '#1b6b3c', textAlign: 'center' },
  subtitle: { fontSize: 14, color: '#555', textAlign: 'center', marginBottom: 20, marginTop: 5, paddingHorizontal: 10 },
  formContainer: { width: '100%', backgroundColor: '#fff', padding: 20, borderRadius: 16, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 3 },
  label: { fontSize: 13, fontWeight: '700', color: '#333', marginBottom: 6, textTransform: 'uppercase' },
  textInput: { borderWidth: 1, borderColor: '#eaeaea', borderRadius: 10, padding: 14, fontSize: 15, backgroundColor: '#fafafa', marginBottom: 16 },
  masjidSelector: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderWidth: 1, borderColor: '#eaeaea', borderRadius: 10, padding: 14, backgroundColor: '#fafafa', marginBottom: 8 },
  masjidSelectedText: { fontSize: 15, color: '#222' },
  masjidPlaceholderText: { fontSize: 15, color: '#999' },
  masjidAddressText: { fontSize: 12, color: '#666', marginBottom: 16, marginLeft: 5 },
  uploadButton: { padding: 16, backgroundColor: '#eef6f0', borderWidth: 1, borderColor: '#c5e3d0', borderRadius: 10, alignItems: 'center', marginBottom: 16 },
  uploadButtonText: { color: '#1b6b3c', fontWeight: '800' },
  previewImage: { width: '100%', height: 200, borderRadius: 12, marginBottom: 16, resizeMode: 'cover' },
  submitButton: { backgroundColor: '#1b6b3c', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 10, shadowColor: '#1b6b3c', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  
  // Modal styles
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, height: '70%', padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15, borderBottomWidth: 1, borderBottomColor: '#eee', paddingBottom: 15 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#222' },
  closeBtn: { padding: 5 },
  masjidItem: { paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  masjidItemName: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  masjidItemAddress: { fontSize: 13, color: '#777', marginTop: 3 },
  emptyText: { textAlign: 'center', marginTop: 30, color: '#999', fontSize: 15 },
});

export default styles;
