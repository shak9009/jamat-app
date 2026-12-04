import { StyleSheet, Platform } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f4f1' },
  adminHeaderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e8f5e9',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#c8e6c9',
    gap: 10,
  },
  adminHeaderText: { fontSize: 15, fontWeight: '700', color: '#0a3d1f' },
  adminSubText: { fontSize: 12, color: '#555' },
  chatBackground: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  listContent: { padding: 14, paddingBottom: 20 },
  emptyContainer: { alignItems: 'center', marginTop: 80, paddingHorizontal: 32 },
  emptyTitle: { fontSize: 18, fontWeight: 'bold', color: '#0a3d1f', marginTop: 14 },
  emptySubtitle: { fontSize: 13, color: '#666', textAlign: 'center', marginTop: 8, lineHeight: 18 },

  messageWrapper: { marginBottom: 10, flexDirection: 'row' },
  messageWrapperRight: { justifyContent: 'flex-end' },
  messageWrapperLeft: { justifyContent: 'flex-start' },

  messageBubble: {
    maxWidth: '82%',
    padding: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
  },
  messageBubbleRight: { backgroundColor: '#dcf8c6', borderBottomRightRadius: 4 },
  messageBubbleLeft: { backgroundColor: '#ffffff', borderBottomLeftRadius: 4 },

  senderLabel: { fontSize: 11, fontWeight: '700', marginBottom: 2 },
  senderLabelRight: { color: '#075e54', alignSelf: 'flex-end' },
  senderLabelLeft: { color: '#1b6b3c' },

  messageText: { fontSize: 15, lineHeight: 20, marginBottom: 2 },
  messageTextRight: { color: '#111' },
  messageTextLeft: { color: '#111' },

  timeRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', marginTop: 2 },
  timeText: { fontSize: 10 },
  timeTextRight: { color: '#667781' },
  timeTextLeft: { color: '#667781' },
  receiptWrap: { flexDirection: 'row', alignItems: 'center' },
  seenLabel: { fontSize: 10, fontWeight: '700', color: '#0284c7', marginLeft: 3 },

  messageImage: { width: 220, height: 220, borderRadius: 10, marginBottom: 6, resizeMode: 'cover' },

  previewContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e0ebd7',
    padding: 10,
    paddingHorizontal: 16,
  },
  previewThumbnail: { width: 56, height: 56, borderRadius: 8, borderWidth: 2, borderColor: '#fff' },
  removeImageBtn: {
    marginLeft: 12,
    backgroundColor: '#e74c3c',
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },

  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    paddingHorizontal: 12,
    backgroundColor: '#ffffff',
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    paddingBottom: Platform.OS === 'ios' ? 24 : 8,
  },
  iconButton: { padding: 6, marginRight: 6 },
  textInput: {
    flex: 1,
    backgroundColor: '#f5f5f5',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 8,
    fontSize: 15,
    maxHeight: 100,
    color: '#333',
  },
  sendButton: {
    backgroundColor: '#1b6b3c',
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
  },
  sendButtonDisabled: {
    backgroundColor: '#a3c2b0',
  },
});

export default styles;
