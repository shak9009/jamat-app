import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f9f5', padding: 20 },
  title: { fontSize: 24, fontWeight: '800', color: '#1b6b3c', marginBottom: 20, marginTop: 10, textAlign: 'center' },
  
  formCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000', shadowOffset: { width:0, height:2 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 3,
    marginBottom: 25
  },
  cardTitle: { fontSize: 18, fontWeight: '800', color: '#222', marginBottom: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', paddingBottom: 10 },
  label: { fontSize: 13, fontWeight: '700', color: '#555', marginBottom: 8 },
  
  imagePicker: {
    height: 120,
    backgroundColor: '#f9f9f9',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    overflow: 'hidden'
  },
  logoImage: { width: '100%', height: '100%', resizeMode: 'contain' },
  placeholderContainer: { alignItems: 'center' },
  placeholderIcon: { fontSize: 32, marginBottom: 5 },
  placeholderText: { color: '#888', fontSize: 13 },
  
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    backgroundColor: '#fafafa',
    borderRadius: 10,
    paddingHorizontal: 15,
    height: 50,
    fontSize: 16,
    color: '#333',
    marginBottom: 25
  },
  
  saveButton: {
    backgroundColor: '#1b6b3c',
    paddingVertical: 15,
    borderRadius: 12,
    alignItems: 'center',
    shadowColor: '#1b6b3c', shadowOffset: { width:0, height:3 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 3,
    marginTop: 10
  },
  disabledBtn: { opacity: 0.7 },
  saveButtonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  logsButton: {
    backgroundColor: '#eef6f9',
    paddingVertical: 18,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#3498db',
    marginBottom: 20
  },
  logsButtonText: { color: '#3498db', fontSize: 16, fontWeight: '800' },

  // Modal Logs
  modalContainer: { flex: 1, backgroundColor: '#f4f9f5' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 40, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee', elevation: 2 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1b6b3c' },
  closeBtn: { padding: 8, backgroundColor: '#f0f0f0', borderRadius: 8 },
  closeText: { color: '#333', fontWeight: 'bold' },
  logCard: { backgroundColor: '#fff', padding: 15, borderRadius: 10, marginBottom: 12, borderLeftWidth: 4, borderLeftColor: '#3498db', elevation: 1 },
  logAction: { fontSize: 15, fontWeight: 'bold', color: '#222', marginBottom: 5 },
  logAdmin: { fontSize: 13, color: '#666', marginBottom: 3 },
  logDate: { fontSize: 12, color: '#999', fontStyle: 'italic' },
  
  // Board Members styles
  boardImagePicker: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#f0f0f0', justifyContent: 'center', alignItems: 'center', alignSelf: 'center', marginBottom: 20, borderWidth: 1, borderColor: '#ddd', overflow: 'hidden' },
  boardAvatar: { width: '100%', height: '100%', resizeMode: 'cover' },
  boardMemberCard: { flexDirection: 'row', backgroundColor: '#fff', padding: 15, borderRadius: 12, marginBottom: 12, alignItems: 'center', elevation: 2, shadowColor: '#000', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4 },
  boardMemberAvatar: { width: 50, height: 50, borderRadius: 25 },
  actionIconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#f1f1f1',
    justifyContent: 'center',
    alignItems: 'center',
  }
});

export default styles;
