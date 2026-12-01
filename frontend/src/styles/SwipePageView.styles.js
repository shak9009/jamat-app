import { StyleSheet } from 'react-native';

export default StyleSheet.create({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  animatedPage: {
    flex: 1,
  },
  dragCuePill: {
    position: 'absolute',
    top: '45%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(10, 61, 31, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#d4af37',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.22,
    shadowRadius: 5,
    elevation: 6,
  },
  dragCueLeft: {
    left: 14,
  },
  dragCueRight: {
    right: 14,
  },
  dragCueText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
});
