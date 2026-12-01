import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f4f9f5' },
  card: { backgroundColor: '#fff', borderRadius: 10, padding: 16, marginBottom: 16, shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 5, elevation: 3, borderLeftWidth: 4, borderLeftColor: '#1b6b3c' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  actionRow: { flexDirection: 'row', gap: 10 },
  actionBtn: { padding: 5 },
  actionIcon: { fontSize: 18 },
  title: { fontWeight: 'bold', fontSize: 18, color: '#222' },
  speakerText: { fontSize: 14, color: '#e67e22', fontWeight: '600', marginTop: 2 },
  masjidText: { fontSize: 13, color: '#3498db', fontWeight: '500', marginTop: 2 },
  locationChip: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: '#eef6f0', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, marginTop: 6 },
  locationChipText: { fontSize: 12, color: '#1b6b3c', fontWeight: '700', marginLeft: 4 },
  date: { color: '#1b6b3c', marginTop: 4, fontSize: 13, fontWeight: '600' },
  desc: { color: '#555', marginTop: 8, lineHeight: 20 },
  empty: { textAlign: 'center', color: '#999', marginVertical: 40 },
  image: { width: '100%', height: 180, borderRadius: 8, marginBottom: 12 },
  addButton: { backgroundColor: '#1b6b3c', padding: 14, borderRadius: 8, alignItems: 'center', marginBottom: 15 },
  addButtonText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modalContent: { backgroundColor: '#fff', padding: 20, borderRadius: 15, elevation: 5 },
  modalTitle: { fontSize: 20, fontWeight: 'bold', color: '#1b6b3c', marginBottom: 15 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 12, marginBottom: 12, backgroundColor: '#fafafa' },
  datePickerContainer: { marginBottom: 12 },
  datePickerLabel: { fontSize: 14, color: '#555', marginBottom: 5, fontWeight: '500' },
  dateButtonsRow: { flexDirection: 'row', gap: 10 },
  dateBtn: { flex: 1, padding: 12, borderWidth: 1, borderColor: '#ddd', borderRadius: 8, backgroundColor: '#fafafa', alignItems: 'center' },
  dateBtnText: { color: '#333', fontSize: 14 },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 10 },
  cancelBtn: { backgroundColor: '#888', padding: 12, borderRadius: 8, flex: 0.48, alignItems: 'center' },
  saveBtn: { backgroundColor: '#1b6b3c', padding: 12, borderRadius: 8, flex: 0.48, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  imagePickerBtn: { backgroundColor: '#e0f0e3', padding: 14, borderRadius: 8, alignItems: 'center', marginBottom: 15, borderWidth: 1, borderColor: '#1b6b3c', borderStyle: 'dashed' },
  imagePickerText: { color: '#1b6b3c', fontWeight: 'bold', fontSize: 14 }
});

export default styles;
