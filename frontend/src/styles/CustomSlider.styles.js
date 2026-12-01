import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    height: 36,
    justifyContent: 'center',
    width: '100%',
  },
  track: {
    borderRadius: 3,
    width: '100%',
    overflow: 'hidden',
  },
  filledTrack: {
    borderRadius: 3,
  },
  thumb: {
    position: 'absolute',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 2,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
});

export default styles;
