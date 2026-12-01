import React, { useEffect, useState } from 'react';
import { View, FlatList, Text, Image, TouchableOpacity, Modal, TextInput, Alert, ActivityIndicator, Platform } from 'react-native';
import styles from '../../styles/EventsScreen.styles';
import DateTimePicker from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { Ionicons } from '@expo/vector-icons';
import Toast from 'react-native-toast-message';
import { openMasjidLocation } from '../../utils/mapLinking';

export default function EventsScreen() {
  const [events, setEvents] = useState([]);
  const { role, user } = useAuth();
  const isAdmin = role === 'admin' || role === 'master_admin';

  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [currentEvent, setCurrentEvent] = useState({ id: null, title: '', speaker_name: '', description: '', date: new Date(), image_url: '', eventType: 'city', masjid_id: null });
  const [uploading, setUploading] = useState(false);
  const [adminMasjidId, setAdminMasjidId] = useState(null);
  const [masjidsList, setMasjidsList] = useState([]);

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [dateMode, setDateMode] = useState('date');

  useEffect(() => {
    fetchEvents();
    if (role === 'admin') {
      fetchAdminMasjidId();
    } else if (role === 'master_admin') {
      fetchMasjidsList();
    }
  }, []);

  // Image upload using Supabase Storage (replaces ImgBB)
  const uploadImageToSupabase = async (base64String) => {
    try {
      const { uploadImageToSupabase } = await import('../../services/imageUploadService');
      const { url } = await uploadImageToSupabase({
        base64Image: base64String,
        bucket: 'images',
        folder: 'events',
      });
      return url;
    } catch (e) {
      console.error('Image upload failed', e);
      throw new Error('Failed to upload image. Please try again.');
    }
  };

  const fetchMasjidsList = async () => {
    try {
      const { data, error } = await supabase
        .from('masjids')
        .select('*')
        .order('name', { ascending: true });
      if (error) throw error;
      setMasjidsList(data || []);
    } catch (e) {
      console.error(e);
    }
  };

  const fetchAdminMasjidId = async () => {
    try {
      if (user?.assigned_masjid_id) {
        setAdminMasjidId(user.assigned_masjid_id);
        return;
      }
      if (user?.id) {
        const { data: supaUser } = await supabase
          .from('users')
          .select('assigned_masjid_id')
          .eq('id', user.id)
          .single();
        if (supaUser?.assigned_masjid_id) {
          setAdminMasjidId(supaUser.assigned_masjid_id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchEvents = async () => {
    try {
      const { data, error } = await supabase
        .from('events')
        .select('*, masjids(*), users(*)')
        .order('date_time', { ascending: true });

      if (error) throw error;

      const formattedEvents = (data || []).map(d => ({
        ...d,
        masjids: Array.isArray(d.masjids) ? d.masjids[0] : (d.masjids || {}),
        users: Array.isArray(d.users) ? d.users[0] : (d.users || {})
      }));

      setEvents(formattedEvents);
    } catch (error) {
      console.error('Fetch Events Error:', error);
    }
  };

  const onDateChange = (event, selectedDate) => {
    const newDate = selectedDate || currentEvent.date;
    setShowDatePicker(Platform.OS === 'ios');
    setCurrentEvent({ ...currentEvent, date: newDate });
  };

  const showMode = (mode) => {
    setShowDatePicker(true);
    setDateMode(mode);
  };

  const handleImagePickOptions = () => {
    Alert.alert(
      "Select Image",
      "Choose an option",
      [
        { text: "Camera", onPress: takePhoto },
        { text: "Gallery", onPress: pickImageFromGallery },
        { text: "Cancel", style: "cancel" }
      ]
    );
  };

  const processImageResult = async (result) => {
    if (!result.canceled && result.assets[0]?.base64) {
      setUploading(true);
      try {
        Toast.show({ type: 'info', text1: 'Uploading...', text2: 'Uploading event poster' });
        const publicUrl = await uploadImageToSupabase(result.assets[0].base64);
        setCurrentEvent({ ...currentEvent, image_url: publicUrl });
        Toast.show({ type: 'success', text1: 'Uploaded', text2: 'Image uploaded successfully' });
      } catch (err) {
        Toast.show({ type: 'error', text1: 'Upload Error', text2: err.message });
      } finally {
        setUploading(false);
      }
    }
  };

  const pickImageFromGallery = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.5,
      base64: true,
    });
    processImageResult(result);
  };

  const takePhoto = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Toast.show({ type: 'error', text1: 'Permission needed', text2: 'Camera permission is required to take photos' });
      return;
    }
    let result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.5,
      base64: true,
    });
    processImageResult(result);
  };

  const openAddModal = () => {
    setIsEditing(false);
    setCurrentEvent({ id: null, title: '', speaker_name: '', description: '', date: new Date(), image_url: '', eventType: 'city', masjid_id: null });
    setShowModal(true);
  };

  const openEditModal = (event) => {
    setIsEditing(true);
    setCurrentEvent({
      id: event.id,
      title: event.title,
      speaker_name: event.speaker_name || '',
      description: event.description || '',
      date: new Date(event.date_time),
      image_url: event.image_url || '',
      eventType: event.masjid_id ? 'masjid' : 'city',
      masjid_id: event.masjid_id || null
    });
    setShowModal(true);
  };

  const handleSaveEvent = async () => {
    if (!currentEvent.title || !currentEvent.date) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Title and Date are required.' });
      return;
    }

    try {
      const eventData = {
        title: currentEvent.title,
        speaker_name: currentEvent.speaker_name,
        description: currentEvent.description,
        date_time: currentEvent.date.toISOString(),
        image_url: currentEvent.image_url,
        created_by: user.id
      };

      if (role === 'admin') {
        if (currentEvent.eventType === 'masjid' && adminMasjidId) {
          eventData.masjid_id = adminMasjidId;
        } else {
          eventData.masjid_id = null; // City level
        }
      } else if (role === 'master_admin') {
        eventData.masjid_id = null; // Master admin always creates city level
      }

      if (isEditing) {
        const { error } = await supabase
          .from('events')
          .update(eventData)
          .eq('id', currentEvent.id);
        if (error) throw error;
        Toast.show({ type: 'success', text1: 'Success', text2: 'Event updated successfully.' });
      } else {
        const { error } = await supabase
          .from('events')
          .insert([eventData]);
        if (error) throw error;
        Toast.show({ type: 'success', text1: 'Success', text2: 'Event added successfully.' });
      }

      setShowModal(false);
      fetchEvents();
    } catch (err) {
      console.error('Save Event Error:', err);
      Toast.show({ type: 'error', text1: 'Error', text2: err.message });
    }
  };

  const handleDeleteEvent = (id) => {
    Alert.alert('Delete Event', 'Are you sure you want to delete this event?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          try {
            const { error } = await supabase.from('events').delete().eq('id', id);
            if (error) throw error;
            fetchEvents();
          } catch (error) {
            Toast.show({ type: 'error', text1: 'Error', text2: error.message });
          }
        }
      }
    ]);
  };

  return (
    <View style={styles.container}>
      {isAdmin && (
        <TouchableOpacity style={styles.addButton} onPress={openAddModal}>
          <Text style={styles.addButtonText}>+ Add New Event</Text>
        </TouchableOpacity>
      )}

      <FlatList
        data={events}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            {item.image_url ? (
              <Image source={{ uri: item.image_url }} style={styles.image} />
            ) : null}
            <View style={styles.headerRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{item.title}</Text>
                {item.speaker_name ? (
                  <Text style={styles.speakerText}>Speaker: {item.speaker_name}</Text>
                ) : null}
                {item.masjids?.name ? (
                  <View>
                    <Text style={styles.masjidText}>
                      Added by: {item.users?.name || 'Admin'} (Masjid: {item.masjids.name})
                    </Text>
                    <TouchableOpacity
                      style={styles.locationChip}
                      activeOpacity={0.7}
                      onPress={() => openMasjidLocation({ address: item.masjids?.address, masjidName: item.masjids?.name })}
                    >
                      <Ionicons name="location" size={14} color="#1b6b3c" />
                      <Text style={styles.locationChipText}>View Location on Map</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <Text style={[styles.masjidText, { color: '#8e44ad' }]}>
                    Added by: {item.users?.name || 'Master Admin'} (City Committee)
                  </Text>
                )}
                <Text style={styles.date}>{new Date(item.date_time).toLocaleString()}</Text>
              </View>
              {(role === 'master_admin' || (role === 'admin' && item.created_by === user?.id)) && (
                <View style={styles.actionRow}>
                  <TouchableOpacity onPress={() => openEditModal(item)} style={styles.actionBtn}>
                    <Ionicons name="pencil" size={22} color="#3498db" />
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => handleDeleteEvent(item.id)} style={styles.actionBtn}>
                    <Ionicons name="trash" size={22} color="#e74c3c" />
                  </TouchableOpacity>
                </View>
              )}
            </View>
            <Text style={styles.desc}>{item.description}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No upcoming Jamat events.</Text>}
      />

      <Modal visible={showModal} animationType="slide" transparent={true}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>{isEditing ? 'Edit Event' : 'Add New Event'}</Text>

            <TextInput style={styles.input} placeholder="Event Title / Topic Name" value={currentEvent.title} onChangeText={t => setCurrentEvent({ ...currentEvent, title: t })} />
            <TextInput style={styles.input} placeholder="Speaker Name" value={currentEvent.speaker_name} onChangeText={t => setCurrentEvent({ ...currentEvent, speaker_name: t })} />

            {role === 'admin' && (
              <View style={{ marginBottom: 15 }}>
                <Text style={styles.datePickerLabel}>Event Type:</Text>
                <View style={styles.dateButtonsRow}>
                  <TouchableOpacity style={[styles.dateBtn, currentEvent.eventType === 'masjid' && { backgroundColor: '#1b6b3c', borderColor: '#1b6b3c' }]} onPress={() => setCurrentEvent({ ...currentEvent, eventType: 'masjid' })}>
                    <Text style={[styles.dateBtnText, currentEvent.eventType === 'masjid' && { color: '#fff' }]}> Masjid</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[styles.dateBtn, currentEvent.eventType === 'city' && { backgroundColor: '#1b6b3c', borderColor: '#1b6b3c' }]} onPress={() => setCurrentEvent({ ...currentEvent, eventType: 'city' })}>
                    <Text style={[styles.dateBtnText, currentEvent.eventType === 'city' && { color: '#fff' }]}>City Level</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={styles.datePickerContainer}>
              <Text style={styles.datePickerLabel}>Event Date & Time:</Text>
              <View style={styles.dateButtonsRow}>
                <TouchableOpacity style={styles.dateBtn} onPress={() => showMode('date')}>
                  <Text style={styles.dateBtnText}>{currentEvent.date.toLocaleDateString()}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.dateBtn} onPress={() => showMode('time')}>
                  <Text style={styles.dateBtnText}>{currentEvent.date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>
                </TouchableOpacity>
              </View>
              {showDatePicker && (
                <DateTimePicker
                  value={currentEvent.date}
                  mode={dateMode}
                  is24Hour={false}
                  display="default"
                  onChange={onDateChange}
                />
              )}
            </View>

            <TextInput style={[styles.input, { height: 80 }]} placeholder="Description" multiline value={currentEvent.description} onChangeText={t => setCurrentEvent({ ...currentEvent, description: t })} />

            <TouchableOpacity style={styles.imagePickerBtn} onPress={handleImagePickOptions} disabled={uploading}>
              {uploading ? (
                <ActivityIndicator color="#1b6b3c" />
              ) : (
                <Text style={styles.imagePickerText}>
                  {currentEvent.image_url ? 'Image Uploaded ✓ (Tap to change)' : (role === 'master_admin' ? 'Upload Poster (Optional)' : 'Upload Image (Optional)')}
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowModal(false)}>
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveEvent}>
                <Text style={styles.btnText}>{isEditing ? 'Update Event' : 'Save Event'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}
