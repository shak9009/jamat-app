import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f9f5' },
  scrollContent: { padding: 20, paddingTop: 30, paddingBottom: 40 },
  
  headerSection: { marginBottom: 20 },
  headerTitle: { fontSize: 24, fontWeight: '800', color: '#1b6b3c' },
  headerSubtitle: { fontSize: 14, color: '#7f8c8d', marginTop: 4 },

  statsContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 15 },
  statCard: { width: '31%', backgroundColor: '#fff', borderRadius: 16, paddingVertical: 20, paddingHorizontal: 10, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 4 },
  statIconWrap: { padding: 12, borderRadius: 14, marginBottom: 10 },
  statIcon: { fontSize: 24 },
  statLabel: { color: '#7f8c8d', fontSize: 11, fontWeight: '700', textTransform: 'uppercase', textAlign: 'center', marginBottom: 6 },
  statValue: { color: '#2c3e50', fontSize: 24, fontWeight: '800' },

  sectionHeader: { marginTop: 15, marginBottom: 15 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#2c3e50' },

  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  actionCard: { width: '48%', backgroundColor: '#fff', borderRadius: 20, padding: 16, marginBottom: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 3 },
  actionIconWrap: { backgroundColor: '#f5f9f6', width: 50, height: 50, borderRadius: 16, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  actionIcon: { fontSize: 24 },
  actionTitle: { fontSize: 15, fontWeight: '700', color: '#333', marginBottom: 4 },
  actionDesc: { fontSize: 12, color: '#888', lineHeight: 16 },
  badge: { position: 'absolute', top: -5, right: -5, backgroundColor: '#e74c3c', width: 24, height: 24, borderRadius: 12, justifyContent: 'center', alignItems: 'center', zIndex: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 2, elevation: 4 },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },

  logoutButton: { backgroundColor: '#111', paddingVertical: 18, borderRadius: 16, alignItems: 'center', marginTop: 15, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 5 },
  logoutText: { color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#f8fdfa', borderTopLeftRadius: 30, borderTopRightRadius: 30, height: '85%', padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 15 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: '#eaeaea', marginBottom: 15 },
  modalTitle: { fontSize: 22, fontWeight: '800', color: '#1b6b3c' },
  closeButton: { backgroundColor: '#f0f0f0', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  closeButtonText: { color: '#333', fontWeight: 'bold', fontSize: 13 },
  modalBody: { flex: 1 },
  emptyInbox: { textAlign: 'center', color: '#888', marginTop: 15, fontSize: 16, fontWeight: '500' },
  
  requestCard: { backgroundColor: '#fff', borderRadius: 20, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.08, shadowRadius: 15, elevation: 6, borderLeftWidth: 6, borderLeftColor: '#e67e22', overflow: 'hidden' },
  requestInfo: { padding: 20, paddingBottom: 15 },
  reqTypeBadge: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#fdf3e5', alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12, marginBottom: 15 },
  requestType: { fontSize: 13, fontWeight: '800', color: '#e67e22' },
  
  reqDataGrid: { marginTop: 5 },
  reqRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  reqLabel: { fontSize: 13, fontWeight: '700', color: '#888', width: 60, marginLeft: 8 },
  reqValue: { fontSize: 14, fontWeight: '600', color: '#333', marginLeft: 8, flex: 1 },
  
  imageContainer: { marginTop: 15, borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#eee' },
  verificationImage: { width: '100%', height: 160, resizeMode: 'cover' },
  
  messageBox: { backgroundColor: '#f9f9f9', padding: 12, borderRadius: 10, marginTop: 10, borderWidth: 1, borderColor: '#f0f0f0' },
  requestMessage: { fontSize: 14, color: '#444', fontStyle: 'italic', lineHeight: 20 },
  requestDate: { fontSize: 12, color: '#aaa', fontWeight: '600', marginTop: 15, alignSelf: 'flex-end' },
  
  requestActionRow: { flexDirection: 'row', padding: 15, backgroundColor: '#fafafa', borderTopWidth: 1, borderTopColor: '#eee' },
  resolveButton: { flex: 1, backgroundColor: '#f0f0f0', paddingVertical: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  resolveButtonText: { color: '#555', fontWeight: 'bold', fontSize: 14 },

  replyModalContent: { position: 'absolute', bottom: 0, width: '100%', backgroundColor: '#fff', padding: 24, borderTopLeftRadius: 30, borderTopRightRadius: 30, elevation: 20, shadowColor: '#000', shadowOpacity: 0.2, shadowOffset: {width: 0, height: -10} },
  originalMessageWrapper: { backgroundColor: '#f9f9f9', padding: 15, borderRadius: 12, marginBottom: 20, marginTop: 15 },
  originalMessageLabel: { fontSize: 12, fontWeight: '700', color: '#888', marginBottom: 4 },
  originalMessageText: { fontSize: 14, color: '#333', fontStyle: 'italic' },
  replyInput: { backgroundColor: '#f4f6f8', borderWidth: 1, borderColor: '#eaeaea', borderRadius: 16, padding: 16, height: 120, fontSize: 15, marginBottom: 20, color: '#333' },
  modalButtons: { flexDirection: 'row', justifyContent: 'space-between' },
  cancelBtn: { backgroundColor: '#f0f0f0', paddingVertical: 14, borderRadius: 12, flex: 0.3, alignItems: 'center' },
  saveBtn: { backgroundColor: '#1b6b3c', paddingVertical: 14, borderRadius: 12, flex: 0.32, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  
  boardMemberCard: { flexDirection: 'row', backgroundColor: '#fff', padding: 15, borderRadius: 12, marginBottom: 12, alignItems: 'center', elevation: 2, shadowColor: '#000', shadowOpacity: 0.1, shadowOffset: { width: 0, height: 2 }, shadowRadius: 4, borderWidth: 1, borderColor: '#eee' },
  boardMemberAvatar: { width: 50, height: 50, borderRadius: 25 },
  whatsappBtn: { flexDirection: 'row', backgroundColor: '#25D366', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, alignItems: 'center' },

  downloadBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', backgroundColor: '#1b6b3c', paddingVertical: 14, borderRadius: 14, marginBottom: 20, gap: 10, shadowColor: '#1b6b3c', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 8, elevation: 5 },
  downloadBtnText: { color: '#fff', fontSize: 15, fontWeight: '700', marginLeft: 8 },
});

export default styles;
