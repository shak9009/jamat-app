import React from 'react';
import { View, Text, Image, TouchableOpacity } from 'react-native';
import styles from '../styles/CustomDrawerContent.styles';
import { DrawerContentScrollView, DrawerItemList } from '@react-navigation/drawer';
import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';

export default function CustomDrawerContent(props) {
  const { logout, role } = useAuth();
  const { globalSettings } = useSettings();
  
  const displayRole = role === 'master_admin' ? 'Master Admin' : role === 'admin' ? 'Admin' : 'User';

  return (
    <View style={{ flex: 1 }}>
      <DrawerContentScrollView {...props} contentContainerStyle={{ backgroundColor: '#1b6b3c' }}>
        <View style={styles.header}>
          <Image
            source={globalSettings?.logo_url ? { uri: globalSettings.logo_url } : require('../../assets/JamatLogo.png')}
            style={styles.logo}
          />
          <Text style={styles.title}>Jamait App</Text>
          <Text style={styles.roleText}>{displayRole} Panel</Text>
        </View>
        <View style={styles.drawerListWrapper}>
          <DrawerItemList {...props} />
        </View>
      </DrawerContentScrollView>
      <View style={styles.footer}>
        <TouchableOpacity onPress={logout} style={styles.logoutButton}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
