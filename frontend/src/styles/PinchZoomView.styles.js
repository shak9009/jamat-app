import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  zoomPill: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(10, 61, 31, 0.9)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    zIndex: 20,
    elevation: 6,
  },
  zoomPillText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
});

export default styles;
