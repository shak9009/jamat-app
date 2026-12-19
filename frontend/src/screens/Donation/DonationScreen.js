import React, { useState, useEffect } from 'react';
import { View, Text, Image, ScrollView, TouchableOpacity, Alert, ActivityIndicator, FlatList, TextInput } from 'react-native';
import styles from '../../styles/DonationScreen.styles';
import { supabase } from '../../config/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import QRCode from 'react-native-qrcode-svg';
import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import { Ionicons } from '@expo/vector-icons';
import { URDU_FONT_FAMILY } from '../../constants/fonts';

// Keep Donate implementation preserved; flip to false when ready to re-enable.
export const DONATE_COMING_SOON = true;

export default function DonationScreen() {
  if (DONATE_COMING_SOON) {
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: '#f4f8f5',
          justifyContent: 'center',
          alignItems: 'center',
          paddingHorizontal: 22,
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 380,
            backgroundColor: '#ffffff',
            borderRadius: 22,
            paddingVertical: 30,
            paddingHorizontal: 22,
            alignItems: 'center',
            borderWidth: 1.5,
            borderColor: '#edd79a',
            shadowColor: '#0a3d1f',
            shadowOffset: { width: 0, height: 6 },
            shadowOpacity: 0.1,
            shadowRadius: 12,
            elevation: 4,
          }}
        >
          <View
            style={{
              width: 72,
              height: 72,
              borderRadius: 36,
              backgroundColor: '#fef3c7',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 14,
              borderWidth: 1.5,
              borderColor: '#f59e0b',
            }}
          >
            <Ionicons name="wallet-outline" size={32} color="#b45309" />
          </View>

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 5,
              backgroundColor: '#fef3c7',
              borderColor: '#f59e0b',
              borderWidth: 1,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 5,
              marginBottom: 12,
            }}
          >
            <Ionicons name="time-outline" size={14} color="#92400e" />
            <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#92400e', letterSpacing: 0.5 }}>
              COMING SOON • IN FUTURE
            </Text>
          </View>

          <Text style={{ fontSize: 22, fontWeight: '800', color: '#0e4d29', textAlign: 'center' }}>
            Donate
          </Text>
          <Text
            style={{
              fontFamily: URDU_FONT_FAMILY,
              fontSize: 21,
              color: '#8f680d',
              fontWeight: 'normal',
              writingDirection: 'rtl',
              includeFontPadding: true,
              marginTop: 4,
              textAlign: 'center',
            }}
            allowFontScaling={false}
          >
            عطیات کی سہولت مستقبل میں جلد آرہی ہے
          </Text>
          <Text
            style={{
              fontSize: 13.5,
              color: '#475569',
              textAlign: 'center',
              marginTop: 12,
              lineHeight: 20,
            }}
          >
            Online donations are currently disabled and will be enabled in a future update, InshaAllah.
          </Text>
        </View>
      </View>
    );
  }
  return <DonationScreenActive />;
}

function DonationScreenActive() {
  const { user, role } = useAuth();
  const isAdmin = role === 'master_admin';
  
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // User States
  const [screenshot, setScreenshot] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);

  // Admin States
  const [donations, setDonations] = useState([]);
  const [adminTab, setAdminTab] = useState('pending'); // 'pending', 'verified', 'settings'
  const [donationSettings, setDonationSettings] = useState({ upi_id: '', bank_name: '', account_no: '', ifsc: '', qr_url: '' });
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    fetchSettings();
    if (isAdmin) fetchDonations();
  }, [isAdmin, adminTab]);

  // Image upload using Supabase Storage (replaces ImgBB)
  const uploadImageToSupabase = async (base64String) => {
    try {
      const { uploadImageToSupabase } = await import('../../services/imageUploadService');
      const { url } = await uploadImageToSupabase({
        base64Image: base64String,
        bucket: 'images',
        folder: 'donations',
      });
      return url;
    } catch (e) {
      console.error('Image upload failed', e);
      throw new Error('Failed to upload image. Please try again.');
    }
  };

  const fetchSettings = async () => {
    try {
      const { data, error } = await supabase
        .from('app_settings')
        .select('*')
        .eq('id', 'donation_details')
        .single();

      if (data && data.value) {
        setSettings(data.value);
        if (isAdmin) setDonationSettings(data.value || { upi_id: '', bank_name: '', account_no: '', ifsc: '', qr_url: '' });
      }
    } catch (err) {
      console.error('Error fetching donation settings:', err);
    } finally {
      if (!isAdmin) setLoading(false);
    }
  };

  const fetchDonations = async () => {
    setLoading(true);
    try {
      let queryBuilder = supabase
        .from('donations')
        .select('*, users(*)')
        .order('created_at', { ascending: false });

      if (adminTab === 'pending') {
        queryBuilder = queryBuilder.eq('status', 'pending');
      } else if (adminTab === 'verified') {
        queryBuilder = queryBuilder.eq('status', 'verified');
      }

      const { data, error } = await queryBuilder;
      if (error) throw error;

      const fetched = (data || []).map(d => ({
        ...d,
        users: Array.isArray(d.users) ? d.users[0] : (d.users || {})
      }));
      setDonations(fetched);
    } catch (err) {
      console.error('Error fetching donations:', err);
    } finally {
      setLoading(false);
    }
  };

  // --- Admin Methods ---
  const handleVerifyDonation = async (donationId, amountStr) => {
    const amount = parseFloat(amountStr) || 0;
    if (amount <= 0) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Please enter a valid amount to verify this donation.' });
      return;
    }

    try {
      const { error } = await supabase
        .from('donations')
        .update({ status: 'verified', amount })
        .eq('id', donationId);

      if (error) throw error;
      
      Toast.show({ type: 'success', text1: 'Success', text2: 'Donation verified successfully.' });
      fetchDonations();
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Error', text2: err.message });
    }
  };

  const handleRejectDonation = async (donationId) => {
    Alert.alert('Reject Donation', 'Are you sure you want to reject this donation record?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Reject', style: 'destructive', onPress: async () => {
        try {
          const { error } = await supabase
            .from('donations')
            .update({ status: 'rejected' })
            .eq('id', donationId);

          if (error) throw error;
          fetchDonations();
        } catch (err) {
          Toast.show({ type: 'error', text1: 'Error', text2: err.message });
        }
      }}
    ]);
  };

  const handleSaveDonationSettings = async () => {
    setSavingSettings(true);
    try {
      const { error } = await supabase
        .from('app_settings')
        .upsert({
          id: 'donation_details',
          value: donationSettings,
          updated_at: new Date().toISOString()
        });

      if (error) throw error;
      
      Toast.show({ type: 'success', text1: 'Success', text2: 'Donation settings updated successfully.' });
      fetchSettings(); // Refresh settings
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Error', text2: err.message || 'Failed to update settings' });
    } finally {
      setSavingSettings(false);
    }
  };

  // --- User Methods ---
  const pickImage = async () => {
    let result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      quality: 0.8,
      base64: true,
    });
    if (!result.canceled) setScreenshot(result.assets[0]);
  };

  const saveDonationRecord = async () => {
    if (!screenshot) {
      Toast.show({ type: 'error', text1: 'Error', text2: 'Please upload a screenshot of your payment' });
      return;
    }
    setSubmitting(true);
    try {
      let publicUrl = null;
      if (screenshot.base64) {
        Toast.show({ type: 'info', text1: 'Uploading...', text2: 'Uploading payment screenshot' });
        publicUrl = await uploadImageToSupabase(screenshot.base64);
      }

      const generatedTxnId = `REC-${Date.now()}`;

      const { error } = await supabase.from('donations').insert({
        user_id: user?.id || null,
        amount: 0,
        transaction_id: generatedTxnId,
        screenshot_url: publicUrl,
        status: 'pending'
      });

      if (error) throw error;
      
      setReceipt({
        date: new Date().toLocaleString(),
        name: user?.name || 'User',
        phone: user?.phone || '',
        txnId: generatedTxnId
      });
      setScreenshot(null);
    } catch (err) {
      Toast.show({ type: 'error', text1: 'Error', text2: err.message || 'Could not record donation details' });
    } finally {
      setSubmitting(false);
    }
  };

  // --- RENDER ADMIN ---
  if (isAdmin) {
    return (
      <View style={styles.container}>
        <Text style={styles.title}>Manage Donations</Text>
        <View style={styles.tabRow}>
          <TouchableOpacity style={[styles.tab, adminTab === 'pending' && styles.tabActive]} onPress={() => setAdminTab('pending')}>
            <Text style={[styles.tabText, adminTab === 'pending' && styles.tabTextActive]}>Pending</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tab, adminTab === 'verified' && styles.tabActive]} onPress={() => setAdminTab('verified')}>
            <Text style={[styles.tabText, adminTab === 'verified' && styles.tabTextActive]}>Verified</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.tab, adminTab === 'settings' && styles.tabActive]} onPress={() => setAdminTab('settings')}>
            <Text style={[styles.tabText, adminTab === 'settings' && styles.tabTextActive]}>Settings</Text>
          </TouchableOpacity>
        </View>

        {adminTab === 'settings' ? (
          <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>
            <View style={styles.formContainer}>
              <Text style={styles.subtitle}>Update Donation Details</Text>

              <Text style={styles.label}>UPI ID</Text>
              <TextInput style={styles.input} value={donationSettings.upi_id} onChangeText={t => setDonationSettings({...donationSettings, upi_id: t})} placeholder="e.g. jamait@upi" />

              <Text style={styles.label}>Bank Account Name</Text>
              <TextInput style={styles.input} value={donationSettings.bank_name} onChangeText={t => setDonationSettings({...donationSettings, bank_name: t})} placeholder="Account Name" />

              <Text style={styles.label}>Account Number</Text>
              <TextInput style={styles.input} value={donationSettings.account_no} onChangeText={t => setDonationSettings({...donationSettings, account_no: t})} placeholder="Account Number" keyboardType="numeric" />

              <Text style={styles.label}>IFSC Code</Text>
              <TextInput style={styles.input} value={donationSettings.ifsc} onChangeText={t => setDonationSettings({...donationSettings, ifsc: t})} placeholder="IFSC Code" />

              <TouchableOpacity style={styles.payButton} onPress={handleSaveDonationSettings} disabled={savingSettings}>
                <Text style={styles.buttonText}>{savingSettings ? 'Saving...' : 'Save Details'}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        ) : loading ? (
          <ActivityIndicator size="large" color="#1b6b3c" style={{ marginTop: 40 }} />
        ) : (
          <FlatList
            data={donations}
            keyExtractor={item => item.id}
            contentContainerStyle={{ paddingBottom: 20 }}
            ListEmptyComponent={<Text style={styles.emptyText}>No {adminTab} donations found.</Text>}
            renderItem={({ item }) => (
              <DonationAdminCard item={item} onVerify={handleVerifyDonation} onReject={handleRejectDonation} isVerified={adminTab === 'verified'} />
            )}
          />
        )}
      </View>
    );
  }

  // --- RENDER USER ---
  if (loading) return <ActivityIndicator size="large" color="#1b6b3c" style={{ marginTop: 40 }} />;

  if (receipt) {
    return (
      <View style={styles.receiptContainer}>
        <View style={styles.receiptCard}>
          <View style={styles.checkIcon}><Text style={{color: 'white', fontSize: 30}}>✓</Text></View>
          <Text style={styles.receiptTitle}>Donation Initiated</Text>
          <Text style={styles.receiptDesc}>Jazakallah Khair for your generous contribution.</Text>
          <View style={styles.receiptDetails}>
            <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Name</Text><Text style={styles.receiptValue}>{receipt.name}</Text></View>
            <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Txn ID</Text><Text style={[styles.receiptValue, { fontSize: 12 }]}>{receipt.txnId}</Text></View>
            <View style={styles.receiptRow}><Text style={styles.receiptLabel}>Status</Text><Text style={[styles.receiptValue, { color: '#b45309' }]}>Pending Verification</Text></View>
          </View>
          <TouchableOpacity style={styles.button} onPress={() => setReceipt(null)}><Text style={styles.buttonText}>Make Another Donation</Text></TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Support Jamaat E Ahle Hadees</Text>
      
      {settings?.upi_id ? (
        <View style={styles.qrContainer}>
          <Text style={styles.subtitle}>Scan to Donate (UPI)</Text>
          <View style={{ backgroundColor: 'white', padding: 10, borderRadius: 10, marginBottom: 10 }}>
            <QRCode value={`upi://pay?pa=${settings.upi_id}&pn=${encodeURIComponent(settings.bank_name || 'JamaitApp')}&cu=INR`} size={180} />
          </View>
          <Text style={{ fontSize: 13, color: '#666' }}>UPI ID: {settings.upi_id}</Text>
        </View>
      ) : settings?.qr_url ? (
        <View style={styles.qrContainer}>
          <Text style={styles.subtitle}>Scan to Donate</Text>
          <Image source={{ uri: settings.qr_url }} style={styles.qrCode} />
        </View>
      ) : null}

      <View style={styles.bankContainer}>
        <Text style={styles.subtitle}>Bank Transfer Details</Text>
        <View style={styles.detailRow}><Text style={styles.label}>Account Name:</Text><Text style={styles.value}>{settings?.bank_name || 'N/A'}</Text></View>
        <View style={styles.detailRow}><Text style={styles.label}>Account Number:</Text><Text style={styles.value}>{settings?.account_no || 'N/A'}</Text></View>
        <View style={styles.detailRow}><Text style={styles.label}>IFSC Code:</Text><Text style={styles.value}>{settings?.ifsc || 'N/A'}</Text></View>
      </View>

      <View style={styles.formContainer}>
        <Text style={styles.subtitle}>Completed your payment?</Text>
        <Text style={{fontSize: 13, color: '#666', marginBottom: 12}}>Upload a screenshot of your successful payment to generate a receipt.</Text>
        
        <TouchableOpacity style={styles.uploadButton} onPress={pickImage}>
          <Text style={styles.uploadButtonText}>{screenshot ? '✓ Screenshot Selected (Change)' : '+ Upload Screenshot'}</Text>
        </TouchableOpacity>
        {screenshot && <Image source={{ uri: screenshot.uri }} style={styles.previewImage} />}
        
        <TouchableOpacity style={styles.payButton} onPress={saveDonationRecord} disabled={submitting}>
          <Text style={styles.buttonText}>{submitting ? 'Generating...' : 'Generate Receipt'}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

// Child component for Admin Card to handle its own amount state safely
const DonationAdminCard = ({ item, onVerify, onReject, isVerified }) => {
  const [amount, setAmount] = useState(item.amount ? item.amount.toString() : '');

  return (
    <View style={styles.adminCard}>
      <Text style={styles.adminTxnText}>Txn: {item.transaction_id}</Text>
      <Text style={styles.adminDonorText}>From: {item.users?.name || 'Unknown User'} ({item.users?.phone || 'No Phone'})</Text>
      <Text style={styles.adminDateText}>{item.created_at || item.createdAt ? new Date(item.created_at || item.createdAt).toLocaleString() : 'Unknown Date'}</Text>
      
      {item.screenshot_url && (
        <Image source={{ uri: item.screenshot_url }} style={styles.adminImage} />
      )}

      {!isVerified ? (
        <View style={styles.adminActionArea}>
          <TextInput
            style={styles.amountInput}
            placeholder="Enter Amount (₹)"
            keyboardType="numeric"
            value={amount}
            onChangeText={setAmount}
          />
          <View style={styles.adminActionRow}>
            <TouchableOpacity style={styles.adminRejectBtn} onPress={() => onReject(item.id)}>
              <Text style={styles.btnText}>Reject</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.adminVerifyBtn} onPress={() => onVerify(item.id, amount)}>
              <Text style={styles.btnText}>Verify Payment</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={styles.verifiedBadge}>
          <Text style={styles.verifiedText}>Verified Amount: ₹{item.amount}</Text>
        </View>
      )}
    </View>
  );
};
