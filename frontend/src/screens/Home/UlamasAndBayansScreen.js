import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, ScrollView, Image, ActivityIndicator, Linking } from 'react-native';
import styles from '../../styles/UlamasAndBayansScreen.styles';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '../../config/supabaseClient';

export default function UlamasAndBayansScreen({ navigation }) {
  const [ulamas, setUlamas] = useState([]);
  const [loading, setLoading] = useState(true);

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

      const ulamasWithBayans = (ulamasList || []).map(ulama => ({
        ...ulama,
        bayans: (bayansList || []).filter(bayan => bayan.ulama_id === ulama.id)
      }));

      setUlamas(ulamasWithBayans);
    } catch (error) {
      console.error('Error fetching ulamas:', error);
    } finally {
      setLoading(false);
    }
  };
  const handleOpenYouTube = (url) => {
    Linking.openURL(url).catch(() => {
      alert('Could not open YouTube link');
    });
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right', 'top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#1b6b3c" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Ulamas & Bayans</Text>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {loading ? (
          <ActivityIndicator size="large" color="#1b6b3c" style={{ marginTop: 50 }} />
        ) : ulamas.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="people-outline" size={60} color="#ccc" />
            <Text style={styles.emptyText}>No Ulamas available right now.</Text>
          </View>
        ) : (
          ulamas.map((ulama) => (
            <View key={ulama.id} style={styles.ulamaCard}>
              <View style={styles.ulamaHeader}>
                {ulama.image_url ? (
                  <Image source={{ uri: ulama.image_url }} style={styles.ulamaImage} />
                ) : (
                  <View style={styles.ulamaImagePlaceholder}>
                    <Ionicons name="person" size={24} color="#1b6b3c" />
                  </View>
                )}
                <View style={styles.ulamaInfo}>
                  <Text style={styles.ulamaName}>{ulama.name}</Text>
                  <Text style={styles.bayanCount}>{ulama.bayans?.length || 0} Bayans Available</Text>
                </View>
              </View>

              {ulama.bayans && ulama.bayans.length > 0 && (
                <View style={styles.bayansContainer}>
                  {ulama.bayans.map((bayan, idx) => (
                    <TouchableOpacity 
                      key={bayan.id} 
                      style={[styles.bayanItem, idx !== ulama.bayans.length - 1 && styles.bayanItemBorder]}
                      onPress={() => handleOpenYouTube(bayan.youtube_link)}
                    >
                      <View style={styles.bayanIcon}>
                        <Ionicons name="logo-youtube" size={24} color="#e74c3c" />
                      </View>
                      <View style={styles.bayanDetails}>
                        <Text style={styles.bayanTitle} numberOfLines={2}>{bayan.title || 'Bayan'}</Text>
                        <Text style={styles.bayanWatchText}>Watch Now</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color="#ccc" />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
