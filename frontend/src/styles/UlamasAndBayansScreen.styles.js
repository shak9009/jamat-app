import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f4f9f5' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 20, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#eee' },
  backButton: { marginRight: 15, padding: 5 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#1b6b3c' },
  
  container: { padding: 15, paddingBottom: 40 },
  
  emptyContainer: { alignItems: 'center', marginTop: 50 },
  emptyText: { color: '#888', marginTop: 15, fontSize: 16, fontStyle: 'italic' },
  
  ulamaCard: { backgroundColor: '#fff', borderRadius: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 4, overflow: 'hidden' },
  ulamaHeader: { flexDirection: 'row', alignItems: 'center', padding: 20, backgroundColor: '#fdfdfd' },
  ulamaImage: { width: 70, height: 70, borderRadius: 35, marginRight: 15, borderWidth: 2, borderColor: '#eef6f0' },
  ulamaImagePlaceholder: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#eef6f0', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  ulamaInfo: { flex: 1, justifyContent: 'center' },
  ulamaName: { fontSize: 18, fontWeight: '800', color: '#2c3e50', marginBottom: 4 },
  bayanCount: { fontSize: 13, color: '#27ae60', fontWeight: '600', backgroundColor: '#eef6f0', alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  
  bayansContainer: { borderTopWidth: 1, borderTopColor: '#f5f5f5', backgroundColor: '#fafafa' },
  bayanItem: { flexDirection: 'row', alignItems: 'center', padding: 15 },
  bayanItemBorder: { borderBottomWidth: 1, borderBottomColor: '#f0f0f0' },
  bayanIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fcebea', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  bayanDetails: { flex: 1, marginRight: 10 },
  bayanTitle: { fontSize: 15, fontWeight: '700', color: '#333', marginBottom: 4 },
  bayanWatchText: { fontSize: 12, color: '#e74c3c', fontWeight: '600' }
});

export default styles;
