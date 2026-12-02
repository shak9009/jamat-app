import { StyleSheet, Dimensions } from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f4f9f5' },
  container: { padding: 20, paddingTop: 10, paddingBottom: 40 },

  stickyHeaderWrapper: {
    marginHorizontal: -20,
    marginTop: -10,
    marginBottom: 20,
    zIndex: 100,
  },
  stickyHeader: {
    width: SCREEN_WIDTH,
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 5,
    zIndex: 10
  },
  headerContent: { flexDirection: 'row', alignItems: 'center' },
  greetingAvatar: { width: 50, height: 50, borderRadius: 25, backgroundColor: '#1b6b3c', justifyContent: 'center', alignItems: 'center', marginRight: 15 },
  greetingAvatarText: { fontSize: 22, fontWeight: '800', color: '#fff' },
  greetingText: { flex: 1 },
  headerTitle: { fontSize: 20, fontWeight: '800', color: '#1b6b3c', marginTop: 2 },
  headerSubtitle: { fontSize: 13, color: '#7f8c8d', fontWeight: '500' },
  adminBadgeContainer: { marginLeft: 10 },
  adminBadge: { fontSize: 11, color: '#fff', fontWeight: '700', backgroundColor: '#1b6b3c', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, overflow: 'hidden' },

  sliderWrapper: {
    width: SCREEN_WIDTH - 40,
    backgroundColor: '#fff',
    borderRadius: 24,
    marginTop: 20,
    marginBottom: 20,
    shadowColor: '#1b6b3c',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 15,
    elevation: 8,
    overflow: 'hidden',
  },
  slide: { width: SCREEN_WIDTH - 40, flexDirection: 'row', alignItems: 'center', padding: 20 },
  slideImageWrapper: { width: 70, height: 70, borderRadius: 35, backgroundColor: '#f5f9f6', padding: 5, marginRight: 15, borderWidth: 1, borderColor: '#e0ebd7', elevation: 2 },
  slideImage: { width: '100%', height: '100%', borderRadius: 30 },
  slideTextWrapper: { flex: 1 },
  slideTitle: { color: '#1b6b3c', fontSize: 18, fontWeight: '800' },
  slideSubtitle: { color: '#555', fontSize: 13, marginTop: 4, fontWeight: '500', lineHeight: 18 },
  pagination: { flexDirection: 'row', justifyContent: 'center', paddingBottom: 12 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#e0e0e0', marginHorizontal: 3 },
  activeDot: { backgroundColor: '#1b6b3c', width: 14 },

  sectionHeader: { marginBottom: 15 },
  sectionTitle: { fontSize: 18, fontWeight: '800', color: '#2c3e50' },

  upcomingCard: {
    width: SCREEN_WIDTH - 40,
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 16,
    marginBottom: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 5,
  },
  upcomingHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  iconCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#eef6f0', justifyContent: 'center', alignItems: 'center', marginRight: 10 },
  upcomingTitle: { color: '#2c3e50', fontSize: 16, fontWeight: '800', letterSpacing: 0.5 },

  upcomingDetails: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  upcomingPrayer: { color: '#111', fontSize: 30, fontWeight: '800', letterSpacing: -0.3 },
  upcomingMasjidProminent: { color: '#1b6b3c', fontSize: 16, fontWeight: '700', marginTop: 4 },
  azaanTimeText: { fontSize: 13, color: '#1b6b3c', fontWeight: '600', marginBottom: 2 },
  upcomingTime: { color: '#e67e22', fontSize: 24, fontWeight: '800' },

  upcomingFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#f0f0f0', paddingTop: 12 },
  masjidInfoRow: { flexDirection: 'row', alignItems: 'center', flex: 1, marginRight: 10 },
  upcomingMasjid: { color: '#555', fontSize: 14, fontWeight: '600', marginLeft: 6, flex: 1 },
  routeBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1b6b3c', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20, shadowColor: '#1b6b3c', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 4 },
  routeBtnText: { marginLeft: 5, color: '#fff', fontSize: 13, fontWeight: 'bold' },

  gridContainer: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
  actionCard: { width: '48%', backgroundColor: '#fff', borderRadius: 20, padding: 18, marginBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.05, shadowRadius: 10, elevation: 4 },
  actionIconWrap: { width: 55, height: 55, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginBottom: 15 },
  actionTitle: { fontSize: 16, fontWeight: '700', color: '#333', marginBottom: 6 },
  actionDesc: { fontSize: 13, color: '#888', lineHeight: 18 },

  logoutButton: { backgroundColor: '#111', paddingVertical: 18, borderRadius: 16, alignItems: 'center', marginTop: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 5 },
  logoutText: { color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },
});

export default styles;
