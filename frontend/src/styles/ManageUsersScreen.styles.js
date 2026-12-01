import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f9f5', padding: 16 },
  
  // Search Bar
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: '#e2ece4',
  },
  searchIcon: { marginRight: 10 },
  searchInput: { flex: 1, fontSize: 14, color: '#2c3e50' },

  // Header & Controls Card
  headerCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    borderWidth: 1,
    borderColor: '#e2ece4',
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f5f1',
  },
  statsBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsText: { fontSize: 13, color: '#333', fontWeight: '600' },
  selectedCountBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#eef8f2',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#c6e8d1',
  },
  selectedCountText: { fontSize: 12, fontWeight: '700', color: '#1b6b3c' },

  // Multi-Selection Bar
  selectionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  selectAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  selectAllText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#555',
    marginLeft: 8,
  },
  selectAllTextActive: {
    color: '#1b6b3c',
    fontWeight: '800',
  },
  actionsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1b6b3c',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    elevation: 2,
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  exportBtnText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#e74c3c',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    elevation: 2,
  },
  deleteButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 12,
  },

  // User Card
  card: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    borderLeftWidth: 4,
    borderLeftColor: '#3498db',
    borderWidth: 1,
    borderColor: '#e8f0eb',
  },
  cardSelected: {
    backgroundColor: '#f6fbf8',
    borderLeftColor: '#1b6b3c',
    borderColor: '#cde8d6',
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  checkboxTouch: {
    marginRight: 10,
    padding: 2,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#eaf4fc',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarSelected: {
    backgroundColor: '#e8f5e9',
  },
  avatarText: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#3498db',
  },
  avatarTextSelected: {
    color: '#1b6b3c',
  },
  userInfo: { flex: 1 },
  userName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 2,
  },
  userDate: {
    fontSize: 11,
    color: '#95a5a6',
    fontWeight: '500',
  },

  // Details inside Card
  detailsContainer: {
    backgroundColor: '#f9fbfb',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#f0f5f2',
  },
  detailsContainerSelected: {
    backgroundColor: '#f1f8f4',
    borderColor: '#e0f0e6',
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  detailText: {
    fontSize: 13,
    color: '#34495e',
    marginLeft: 8,
    flex: 1,
    fontWeight: '500',
  },

  emptyContainer: { alignItems: 'center', marginTop: 60 },
  emptyText: { textAlign: 'center', color: '#999', marginTop: 15, fontSize: 15, fontWeight: '500' }
});

export default styles;
