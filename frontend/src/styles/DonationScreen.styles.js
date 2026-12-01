import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, backgroundColor: '#f4f9f5' },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 20, color: '#1b6b3c', textAlign: 'center' },
  
  // Tabs
  tabRow: { flexDirection: 'row', marginBottom: 15, backgroundColor: '#e0f0e3', borderRadius: 10, padding: 4 },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  tabActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOffset: { width:0, height:1 }, shadowOpacity: 0.1, shadowRadius: 2, elevation: 2 },
  tabText: { color: '#666', fontWeight: '600' },
  tabTextActive: { color: '#1b6b3c', fontWeight: 'bold' },
  
  // Admin Card
  adminCard: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 15, shadowColor: '#000', shadowOffset: { width:0, height:2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3 },
  adminTxnText: { fontWeight: '700', color: '#333', fontSize: 14, marginBottom: 4 },
  adminDonorText: { color: '#555', fontSize: 14, marginBottom: 4 },
  adminDateText: { color: '#999', fontSize: 12, marginBottom: 12 },
  adminImage: { width: '100%', height: 200, resizeMode: 'contain', borderRadius: 8, marginBottom: 15, backgroundColor: '#f0f0f0' },
  adminActionArea: { borderTopWidth: 1, borderTopColor: '#eee', paddingTop: 15 },
  amountInput: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, fontSize: 16, marginBottom: 12 },
  adminActionRow: { flexDirection: 'row', justifyContent: 'space-between' },
  adminRejectBtn: { flex: 0.48, backgroundColor: '#d9534f', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  adminVerifyBtn: { flex: 0.48, backgroundColor: '#1b6b3c', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold' },
  verifiedBadge: { backgroundColor: '#e0f0e3', padding: 12, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  verifiedText: { color: '#1b6b3c', fontWeight: 'bold', fontSize: 15 },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 40 },

  // User Styles (unchanged mostly)
  subtitle: { fontSize: 16, fontWeight: '600', color: '#1b6b3c', marginBottom: 15 },
  qrContainer: { alignItems: 'center', backgroundColor: '#fff', padding: 20, borderRadius: 12, width: '100%', marginBottom: 24, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  qrCode: { width: 200, height: 200, marginBottom: 10, resizeMode: 'contain' },
  bankContainer: { width: '100%', backgroundColor: '#fff', padding: 20, borderRadius: 12, marginBottom: 24, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  label: { fontSize: 14, color: '#666', fontWeight: '500', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#e0e0e0', backgroundColor: '#fafafa', borderRadius: 8, paddingHorizontal: 12, height: 45, fontSize: 15, color: '#333', marginBottom: 15 },
  value: { fontSize: 14, color: '#222', fontWeight: '600' },
  formContainer: { width: '100%', backgroundColor: '#fff', padding: 20, borderRadius: 12, marginBottom: 10, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  uploadButton: { padding: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#1b6b3c', borderRadius: 8, alignItems: 'center', marginBottom: 16, borderStyle: 'dashed' },
  uploadButtonText: { color: '#1b6b3c', fontWeight: '600' },
  previewImage: { width: '100%', height: 150, borderRadius: 8, marginBottom: 16, resizeMode: 'cover' },
  button: { backgroundColor: '#1b6b3c', padding: 14, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  payButton: { backgroundColor: '#1b6b3c', padding: 16, borderRadius: 8, alignItems: 'center' },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
  receiptContainer: { flex: 1, backgroundColor: '#f0f4f2', justifyContent: 'center', padding: 20 },
  receiptCard: { backgroundColor: '#fff', borderRadius: 16, padding: 24, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 10, elevation: 5 },
  checkIcon: { width: 60, height: 60, borderRadius: 30, backgroundColor: '#16a34a', justifyContent: 'center', alignItems: 'center', marginBottom: 16 },
  receiptTitle: { fontSize: 22, fontWeight: 'bold', color: '#111', marginBottom: 8 },
  receiptDesc: { fontSize: 14, color: '#666', textAlign: 'center', marginBottom: 24 },
  receiptDetails: { width: '100%', backgroundColor: '#f9fafb', borderRadius: 12, padding: 16, marginBottom: 24 },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#eee' },
  receiptLabel: { color: '#666', fontSize: 14 },
  receiptValue: { color: '#111', fontSize: 14, fontWeight: '600' },
});

export default styles;
