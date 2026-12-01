import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f9f5' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 20, paddingTop: 50, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee' },
  backButton: { marginRight: 15 },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#1b6b3c' },
  content: { padding: 20, paddingBottom: 40 },
  
  addSection: { backgroundColor: '#fff', padding: 20, borderRadius: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 3, marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: '#333', marginBottom: 15 },
  
  imagePickerContainer: { alignItems: 'center', marginBottom: 15 },
  imagePickerBtn: { width: 100, height: 100, borderRadius: 50, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' },
  previewImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  imagePlaceholder: { alignItems: 'center' },
  imagePlaceholderText: { fontSize: 12, color: '#aaa', marginTop: 5 },
  
  input: { backgroundColor: '#f9f9f9', borderWidth: 1, borderColor: '#eee', borderRadius: 12, padding: 15, fontSize: 16, marginBottom: 15, color: '#333' },
  
  primaryButton: { backgroundColor: '#1b6b3c', padding: 15, borderRadius: 12, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  emptyText: { textAlign: 'center', color: '#888', marginTop: 20, fontStyle: 'italic' },
  
  ulamaCard: { backgroundColor: '#fff', borderRadius: 16, padding: 15, marginBottom: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 3 },
  ulamaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  ulamaImage: { width: 50, height: 50, borderRadius: 25, marginRight: 15 },
  ulamaImagePlaceholder: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#eef6f0', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  ulamaName: { fontSize: 18, fontWeight: '700', color: '#333' },
  
  bayansSection: { },
  bayansTitle: { fontSize: 14, fontWeight: '600', color: '#666', marginBottom: 10 },
  bayanList: { marginBottom: 10 },
  bayanItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#f9f9f9', padding: 10, borderRadius: 8, marginBottom: 8 },
  bayanItemTitle: { fontSize: 14, fontWeight: '600', color: '#333' },
  bayanItemLink: { fontSize: 12, color: '#888', marginTop: 2 },
  
  addBayanBtn: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', paddingVertical: 5, paddingHorizontal: 10, backgroundColor: '#eef6f0', borderRadius: 8 },
  addBayanBtnText: { color: '#1b6b3c', fontWeight: '600', fontSize: 13, marginLeft: 5 },

  modalOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#fff', padding: 20, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 40 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '700', color: '#333' },
});

export default styles;
