import React, { useState, useEffect } from 'react';
import { View, Text, FlatList, ActivityIndicator, TouchableOpacity, Alert, Image, Modal } from 'react-native';
import styles from '../../styles/ManageRequestsScreen.styles';
import { supabase } from '../../config/supabaseClient';

import { API_URL } from '../../config/apiConfig';
import { parseRequestDetails } from '../../utils/requestFormatters';

export default function ManageRequestsScreen() {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('pending'); // 'pending', 'resolved', or 'rejected'
  const [selectedImage, setSelectedImage] = useState(null);

  useEffect(() => {
    fetchRequests();
  }, [tab]);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('user_requests')
        .select('*, users(*)')
        .eq('status', tab)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const fetchedRequests = data.map(d => ({
         ...d,
         users: Array.isArray(d.users) ? d.users[0] : d.users
      }));

      setRequests(fetchedRequests);
    } catch (err) {
      console.error(err);
      Alert.alert('Error', 'Failed to fetch requests');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateStatus = async (item, newStatus) => {
    try {
      const { error } = await supabase.from('user_requests').update({ status: newStatus }).eq('id', item.id);
      if (error) throw error;

      if (newStatus === 'resolved' && item.user_id) {
        // Only promote to admin if this was an Admin Request application
        const msg = item.message || '';
        const isAdminRequest = msg.includes('Admin Request') || msg.includes('masjidId');

        if (isAdminRequest) {
          let assignedMasjidId = null;
          try {
            const jsonStart = msg.indexOf('{');
            const jsonEnd = msg.lastIndexOf('}');
            if (jsonStart !== -1 && jsonEnd !== -1) {
              const payload = JSON.parse(msg.substring(jsonStart, jsonEnd + 1));
              assignedMasjidId = payload.masjidId || null;
            }
          } catch (_) {}

          const { data: { session } } = await supabase.auth.getSession();
          const token = session?.access_token;
          const response = await fetch(`${API_URL}/api/admin/users/${item.user_id}/make-admin`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ assignedMasjidId })
          });
          
          if (!response.ok) {
            const errData = await response.json();
            throw new Error(errData.error || 'Failed to make user admin');
          }
        }
      }

      fetchRequests();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  };

  const confirmAndReject = (item) => {
    Alert.alert(
      'Reject Request',
      'Are you sure you want to reject this request? The user will see Status: REJECTED.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Reject', style: 'destructive', onPress: () => handleUpdateStatus(item, 'rejected') },
      ]
    );
  };

  const renderItem = ({ item }) => {
    const details = parseRequestDetails(item.message);
    const statusLower = String(item.status || 'pending').toLowerCase();
    const isRejected = statusLower === 'rejected';
    const isResolved = statusLower === 'resolved';
    return (
      <View style={styles.card}>
        <Text style={styles.dateText}>{item.created_at || item.createdAt ? new Date(item.created_at || item.createdAt).toLocaleString() : 'Unknown Date'}</Text>
        <Text style={styles.userText}>From: {item.users?.name || details.payload?.name || 'Unknown'} ({item.users?.phone || details.payload?.phone || 'No Phone'})</Text>
        
        <View style={styles.messageBox}>
          {details.header ? (
            <Text style={styles.detailHeader}>{details.header}</Text>
          ) : null}
          {details.fields.length > 0 ? (
            details.fields.map((field) => (
              <View key={field.key} style={styles.detailRow}>
                <Text style={styles.detailLabel}>{field.label}:</Text>
                <Text style={styles.detailValue}>{field.value}</Text>
              </View>
            ))
          ) : (
            <Text style={styles.messageText}>{details.plainText}</Text>
          )}
        </View>

        {item.image_url && (
          <TouchableOpacity onPress={() => setSelectedImage(item.image_url)}>
            <Image source={{ uri: item.image_url }} style={styles.requestImage} />
          </TouchableOpacity>
        )}

        {tab === 'pending' ? (
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.resolveBtn} onPress={() => handleUpdateStatus(item, 'resolved')}>
              <Text style={styles.btnText}>Mark as Resolved</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.rejectBtn} onPress={() => confirmAndReject(item)}>
              <Text style={styles.btnText}>Reject</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View
            style={
              isRejected
                ? styles.statusBadgeRejected
                : isResolved
                  ? styles.statusBadge
                  : styles.statusBadgePending
            }
          >
            <Text
              style={
                isRejected
                  ? styles.statusTextRejected
                  : isResolved
                    ? styles.statusText
                    : styles.statusTextPending
              }
            >
              Status: {statusLower.toUpperCase()}
            </Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tab, tab === 'pending' && styles.tabActive]} onPress={() => setTab('pending')}>
          <Text style={[styles.tabText, tab === 'pending' && styles.tabTextActive]}>Pending</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'resolved' && styles.tabActive]} onPress={() => setTab('resolved')}>
          <Text style={[styles.tabText, tab === 'resolved' && styles.tabTextActive]}>Resolved</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'rejected' && styles.tabActive]} onPress={() => setTab('rejected')}>
          <Text style={[styles.tabText, tab === 'rejected' && { color: '#b91c1c', fontWeight: 'bold' }]}>Rejected</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#1b6b3c" style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={requests}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          ListEmptyComponent={<Text style={styles.emptyText}>No {tab} requests found.</Text>}
          contentContainerStyle={{ paddingBottom: 20 }}
        />
      )}

      <Modal visible={!!selectedImage} transparent={true} onRequestClose={() => setSelectedImage(null)}>
        <View style={styles.modalBg}>
          <TouchableOpacity style={styles.closeBtn} onPress={() => setSelectedImage(null)}>
            <Text style={{color: 'white', fontSize: 20}}>Close</Text>
          </TouchableOpacity>
          {selectedImage && <Image source={{ uri: selectedImage }} style={styles.fullImage} />}
        </View>
      </Modal>
    </View>
  );
}
