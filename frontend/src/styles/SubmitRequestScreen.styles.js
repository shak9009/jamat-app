import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16, backgroundColor: '#f4f9f5' },
  title: { fontSize: 20, fontWeight: '800', marginBottom: 20, color: '#1b6b3c', textAlign: 'center' },
  formContainer: { width: '100%', backgroundColor: '#fff', padding: 20, borderRadius: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  label: { fontSize: 14, fontWeight: '600', color: '#1b6b3c', marginBottom: 10 },
  textInput: { borderWidth: 1, borderColor: '#ccc', borderRadius: 8, padding: 12, fontSize: 15, backgroundColor: '#fafafa', textAlignVertical: 'top', marginBottom: 20 },
  uploadButton: { padding: 12, backgroundColor: '#fff', borderWidth: 1, borderColor: '#1b6b3c', borderRadius: 8, alignItems: 'center', marginBottom: 16, borderStyle: 'dashed' },
  uploadButtonText: { color: '#1b6b3c', fontWeight: '600' },
  previewImage: { width: '100%', height: 200, borderRadius: 8, marginBottom: 16, resizeMode: 'cover' },
  submitButton: { backgroundColor: '#1b6b3c', padding: 16, borderRadius: 8, alignItems: 'center', marginTop: 10 },
  buttonText: { color: '#fff', fontWeight: 'bold', fontSize: 16 },
});

export default styles;
