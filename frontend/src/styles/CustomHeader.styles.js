import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: '#fff',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    zIndex: 10,
  },
  bismillahContainer: {
    width: '100%',
    alignItems: 'center',
    paddingVertical: 6,
    backgroundColor: '#fff',
  },
  bismillahText: {
    color: '#1b6b3c',
    fontSize: 20,
    fontWeight: 'bold',
  },
  headerBody: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backButton: {
    marginRight: 10,
    padding: 4,
  },
  headerLogo: {
    width: 45,
    height: 45,
    borderRadius: 22.5,
  },
  headerTextContainer: {
    flex: 1,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#0a3d1f',
    textAlign: 'center',
  },
  headerSubtitle: {
    fontSize: 12,
    color: '#555',
    textAlign: 'center',
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  refreshButton: {
    padding: 7,
    marginRight: 4,
    borderRadius: 20,
    backgroundColor: '#e8f5e9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoutButton: {
    padding: 6,
  },
});

export default styles;
