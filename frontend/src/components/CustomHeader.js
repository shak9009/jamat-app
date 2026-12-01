import React, { useRef } from 'react';
import { View, Text, TouchableOpacity, Image, Alert, Animated } from 'react-native';
import styles from '../styles/CustomHeader.styles';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { useRefresh } from '../context/RefreshContext';
import { useNavigation } from '@react-navigation/native';
import { useFonts, Amiri_400Regular, Amiri_700Bold } from '@expo-google-fonts/amiri';

export default function CustomHeader({ back }) {
  const { logout, user } = useAuth();
  const { refreshApp, isRefreshing } = useRefresh();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const spinValue = useRef(new Animated.Value(0)).current;

  let [fontsLoaded] = useFonts({
    Amiri_400Regular,
    Amiri_700Bold,
  });

  const handleRefresh = () => {
    spinValue.setValue(0);
    Animated.timing(spinValue, {
      toValue: 1,
      duration: 650,
      useNativeDriver: true,
    }).start(() => spinValue.setValue(0));

    refreshApp();
  };

  const spin = spinValue.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Logout', style: 'destructive', onPress: () => logout() }
    ]);
  };

  return (
    <View style={[styles.headerContainer, { paddingTop: insets.top }]}>
      {/* Bismillah Top Bar */}
      <View style={styles.bismillahContainer}>
        <Text style={[styles.bismillahText, fontsLoaded && { fontFamily: 'Amiri_700Bold' }]}>
          بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
        </Text>
      </View>

      {/* Main Header */}
      <View style={styles.headerBody}>
        <View style={styles.leftSection}>
          {back && (
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
              <Ionicons name="arrow-back" size={26} color="#0a3d1f" />
            </TouchableOpacity>
          )}
          <Image
            source={require('../../assets/JamatLogo.png')}
            style={styles.headerLogo}
            resizeMode="contain"
          />
        </View>

        <View style={styles.headerTextContainer}>
          <Text style={styles.headerTitle}>Jamaat E Ahle Hadees</Text>
          <Text style={styles.headerSubtitle}>Kurnool Andhra Pradesh</Text>
          {(user?.role === 'admin' || user?.role === 'master_admin' || user?.user_metadata?.role === 'admin' || user?.user_metadata?.role === 'master_admin') && (
            <Text style={{ fontSize: 10, color: '#1b6b3c', fontWeight: 'bold', marginTop: 2, textAlign: 'center' }}>
              {(user?.role === 'master_admin' || user?.user_metadata?.role === 'master_admin') ? 'Master Admin Dashboard' : 'Admin Dashboard'}
              {user?.user_metadata?.name ? ` • ${user.user_metadata.name}` : user?.name ? ` • ${user.name}` : ''}
            </Text>
          )}
        </View>

        <View style={styles.rightSection}>
          <TouchableOpacity
            onPress={handleRefresh}
            style={styles.refreshButton}
            activeOpacity={0.7}
            disabled={isRefreshing}
            accessibilityLabel="Refresh Application"
          >
            <Animated.View style={{ transform: [{ rotate: spin }] }}>
              <Ionicons name="refresh" size={22} color="#1b6b3c" />
            </Animated.View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleLogout}
            style={styles.logoutButton}
            activeOpacity={0.7}
            accessibilityLabel="Logout"
          >
            <Ionicons name="log-out-outline" size={26} color="#d9534f" />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}
