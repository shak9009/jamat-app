import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f9f5', padding: 16 },
  tabRow: { flexDirection: 'row', marginBottom: 15, backgroundColor: '#e0f0e3', borderRadius: 10, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: '#fff', elevation: 2 },
  tabText: { color: '#666', fontWeight: '600' },
  tabTextActive: { color: '#1b6b3c', fontWeight: 'bold' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 15, elevation: 3 },
  dateText: { color: '#999', fontSize: 12, marginBottom: 4 },
  userText: { color: '#333', fontWeight: 'bold', marginBottom: 10 },
  messageBox: { backgroundColor: '#f9f9f9', padding: 12, borderRadius: 8, marginBottom: 12, borderWidth: 1, borderColor: '#eee' },
  messageText: { color: '#444', fontSize: 15, lineHeight: 22 },
  detailHeader: { color: '#1b6b3c', fontSize: 15, fontWeight: 'bold', marginBottom: 8 },
  detailRow: { flexDirection: 'row', marginBottom: 4, alignItems: 'flex-start' },
  detailLabel: { color: '#555', fontSize: 14, fontWeight: 'bold', width: 110 },
  detailValue: { color: '#222', fontSize: 14, flex: 1 },
  requestImage: { width: '100%', height: 200, borderRadius: 8, marginBottom: 12, resizeMode: 'cover' },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between' },
  resolveBtn: { backgroundColor: '#1b6b3c', padding: 12, borderRadius: 8, flex: 0.65, alignItems: 'center' },
  rejectBtn: { backgroundColor: '#d9534f', padding: 12, borderRadius: 8, flex: 0.3, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  statusBadge: { backgroundColor: '#e0f0e3', padding: 10, borderRadius: 8, alignItems: 'center' },
  statusText: { color: '#1b6b3c', fontWeight: 'bold' },
  statusBadgeRejected: { backgroundColor: '#fee2e2', borderWidth: 1, borderColor: '#fca5a5', padding: 10, borderRadius: 8, alignItems: 'center' },
  statusTextRejected: { color: '#991b1b', fontWeight: 'bold' },
  statusBadgePending: { backgroundColor: '#fef3c7', borderWidth: 1, borderColor: '#fcd34d', padding: 10, borderRadius: 8, alignItems: 'center' },
  statusTextPending: { color: '#92400e', fontWeight: 'bold' },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 40 },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', justifyContent: 'center', alignItems: 'center' },
  closeBtn: { position: 'absolute', top: 40, right: 20, zIndex: 10, padding: 10 },
  fullImage: { width: '90%', height: '80%', resizeMode: 'contain' }
});

export default styles;
