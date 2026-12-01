import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, Alert, ActivityIndicator, Image } from 'react-native';
import styles from '../../styles/ManageUlamasScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'base64-arraybuffer';
import Toast from 'react-native-toast-message';
import { API_URL as BASE_API_URL } from '../../config/apiConfig';

export default function ManageUlamasScreen({ navigation }) {
  const { role } = useAuth();
  const [ulamas, setUlamas] = useState([]);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState('');
  const [imageUri, setImageUri] = useState(null);
  const [imageBase64, setImageBase64] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showAddBayanModal, setShowAddBayanModal] = useState(false);
  const [selectedUlamaId, setSelectedUlamaId] = useState(null);
  const [bayanTitle, setBayanTitle] = useState('');
  const [bayanLink, setBayanLink] = useState('');
  const [isSubmittingBayan, setIsSubmittingBayan] = useState(false);

  const API_URL = `${BASE_API_URL}/api/admin`;

  useEffect(() => {
    fetchUlamas();
  }, []);

  const fetchUlamas = async () => {
    try {
      const { data: ulamasList, error: ulamasError } = await supabase
        .from('ulamas')
        .select('*')
        .order('created_at', { ascending: false });

      if (ulamasError) throw ulamasError;

      const { data: bayansList, error: bayansError } = await supabase
        .from('bayans')
        .select('*')
        .order('created_at', { ascending: false });

      if (bayansError) throw bayansError;

      const ulamasWithBayans = ulamasList.map(ulama => ({
        ...ulama,
        bayans: bayansList.filter(bayan => bayan.ulama_id === ulama.id)
      }));

      setUlamas(ulamasWithBayans);
    } catch (error) {
      console.error('Error fetching ulamas:', error);
      Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to load Ulamas.' });
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
      base64: true,
    });

    if (!result.canceled) {
      setImageUri(result.assets[0].uri);
      setImageBase64(result.assets[0].base64);
    }
  };

  const handleAddUlama = async () => {
    if (!name.trim()) {
      Toast.show({ type: 'error', text1: 'Validation Error', text2: 'Please enter the Ulama\'s name.' });
      return;
    }

    setIsSubmitting(true);
    let publicUrl = null;

    try {
      if (imageBase64) {
        try {
          const { uploadImageToSupabase } = await import('../../services/imageUploadService');
          const { url } = await uploadImageToSupabase({
            base64Image: imageBase64,
            bucket: 'images',
            folder: 'ulamas',
          });
          publicUrl = url;
        } catch (uploadErr) {
          console.error('Image upload error:', uploadErr);
          throw new Error('Image upload failed. Please try again.');
        }
      }

      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      
      const response = await fetch(`${API_URL}/ulamas`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ name: name.trim(), imageUrl: publicUrl })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to add Ulama');
      }

      Toast.show({ type: 'success', text1: 'Success', text2: 'Ulama added successfully.' });
      setName('');
      setImageUri(null);
      setImageBase64(null);
      fetchUlamas();
    } catch (error) {
      console.error('Add Ulama Error:', error);
      Toast.show({ type: 'error', text1: 'Error', text2: error.message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteUlama = async (id) => {
    Alert.alert('Delete Ulama', 'Are you sure? This will also delete all their Bayans.', [
      { text: 'Cancel', style: 'cancel' },
      { 
        text: 'Delete', 
        style: 'destructive',
        onPress: async () => {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token || '';
            const response = await fetch(`${API_URL}/ulamas/${id}`, {
              method: 'DELETE',
              headers: {
                'Authorization': `Bearer ${token}`
              }
            });

            if (!response.ok) throw new Error('Failed to delete Ulama');

            Toast.show({ type: 'success', text1: 'Deleted', text2: 'Ulama removed successfully.' });
            fetchUlamas();
          } catch (error) {
            Toast.show({ type: 'error', text1: 'Error', text2: error.message });
          }
        }
      }
    ]);
  };

  const handleAddBayan = async () => {
    if (!bayanLink.trim()) {
      Toast.show({ type: 'error', text1: 'Validation Error', text2: 'Please enter a YouTube link.' });
      return;
    }

    setIsSubmittingBayan(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token || '';
      
      const response = await fetch(`${API_URL}/bayans`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ ulamaId: selectedUlamaId, title: bayanTitle.trim(), youtubeLink: bayanLink.trim() })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Failed to add Bayan');
      }

      Toast.show({ type: 'success', text1: 'Success', text2: 'Bayan added successfully.' });
      setShowAddBayanModal(false);
      setBayanTitle('');
      setBayanLink('');
      fetchUlamas();
    } catch (error) {
      Toast.show({ type: 'error', text1: 'Error', text2: error.message });
    } finally {
      setIsSubmittingBayan(false);
    }
  };

  const handleDeleteBayan = async (id) => {
    Alert.alert('Delete Bayan', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { 
        text: 'Delete', 
        style: 'destructive',
        onPress: async () => {
          try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token || '';
            const response = await fetch(`${API_URL}/bayans/${id}`, {
              method: 'DELETE',
              headers: {
                'Authorization': `Bearer ${token}`
              }
            });

            if (!response.ok) throw new Error('Failed to delete Bayan');

            Toast.show({ type: 'success', text1: 'Deleted', text2: 'Bayan removed successfully.' });
            fetchUlamas();
          } catch (error) {
            Toast.show({ type: 'error', text1: 'Error', text2: error.message });
          }
        }
      }
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#1b6b3c" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Manage Ulamas</Text>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.addSection}>
          <Text style={styles.sectionTitle}>Add New Ulama</Text>
          <View style={styles.imagePickerContainer}>
            <TouchableOpacity style={styles.imagePickerBtn} onPress={pickImage}>
              {imageUri ? (
                <Image source={{ uri: imageUri }} style={styles.previewImage} />
              ) : (
                <View style={styles.imagePlaceholder}>
                  <Ionicons name="camera" size={32} color="#aaa" />
                  <Text style={styles.imagePlaceholderText}>Upload Photo</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>
          <TextInput
            style={styles.input}
            placeholder="Ulama's Name"
            value={name}
            onChangeText={setName}
          />
          <TouchableOpacity 
            style={[styles.primaryButton, isSubmitting && { opacity: 0.7 }]} 
            onPress={handleAddUlama}
            disabled={isSubmitting}
          >
            {isSubmitting ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Add Ulama</Text>}
          </TouchableOpacity>
        </View>

        <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Existing Ulamas</Text>
        
        {loading ? (
          <ActivityIndicator size="large" color="#1b6b3c" style={{ marginTop: 30 }} />
        ) : ulamas.length === 0 ? (
          <Text style={styles.emptyText}>No Ulamas found.</Text>
        ) : (
          ulamas.map((ulama) => (
            <View key={ulama.id} style={styles.ulamaCard}>
              <View style={styles.ulamaHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {ulama.image_url ? (
                    <Image source={{ uri: ulama.image_url }} style={styles.ulamaImage} />
                  ) : (
                    <View style={styles.ulamaImagePlaceholder}>
                      <Ionicons name="person" size={24} color="#1b6b3c" />
                    </View>
                  )}
                  <Text style={styles.ulamaName}>{ulama.name}</Text>
                </View>
                <TouchableOpacity onPress={() => handleDeleteUlama(ulama.id)} style={{ padding: 5 }}>
                  <Ionicons name="trash" size={20} color="#e74c3c" />
                </TouchableOpacity>
              </View>

              <View style={styles.bayansSection}>
                <Text style={styles.bayansTitle}>Bayans ({ulama.bayans?.length || 0})</Text>
                {ulama.bayans && ulama.bayans.length > 0 && (
                  <View style={styles.bayanList}>
                    {ulama.bayans.map(bayan => (
                      <View key={bayan.id} style={styles.bayanItem}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.bayanItemTitle}>{bayan.title || 'Bayan'}</Text>
                          <Text style={styles.bayanItemLink} numberOfLines={1}>{bayan.youtube_link}</Text>
                        </View>
                        <TouchableOpacity onPress={() => handleDeleteBayan(bayan.id)} style={{ padding: 5 }}>
                          <Ionicons name="close-circle" size={20} color="#e74c3c" />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}
                <TouchableOpacity 
                  style={styles.addBayanBtn}
                  onPress={() => {
                    setSelectedUlamaId(ulama.id);
                    setShowAddBayanModal(true);
                  }}
                >
                  <Ionicons name="add" size={16} color="#1b6b3c" />
                  <Text style={styles.addBayanBtnText}>Add Bayan</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Add Bayan Modal (Slide-up Overlay) */}
      {showAddBayanModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Add New Bayan</Text>
              <TouchableOpacity onPress={() => setShowAddBayanModal(false)}>
                <Ionicons name="close" size={24} color="#555" />
              </TouchableOpacity>
            </View>
            <TextInput
              style={styles.input}
              placeholder="Bayan Title (Optional)"
              value={bayanTitle}
              onChangeText={setBayanTitle}
            />
            <TextInput
              style={styles.input}
              placeholder="YouTube Link (e.g. https://youtu.be/...)"
              value={bayanLink}
              onChangeText={setBayanLink}
              autoCapitalize="none"
              keyboardType="url"
            />
            <TouchableOpacity 
              style={[styles.primaryButton, isSubmittingBayan && { opacity: 0.7 }]} 
              onPress={handleAddBayan}
              disabled={isSubmittingBayan}
            >
              {isSubmittingBayan ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryButtonText}>Save Bayan</Text>}
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}
