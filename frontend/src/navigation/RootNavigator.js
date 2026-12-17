import React from 'react';
import { ActivityIndicator, View, Text, Image, StyleSheet, Modal, StatusBar } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

export const navigationRef = createNavigationContainerRef();

import { useAuth } from '../context/AuthContext';
import { useSettings } from '../context/SettingsContext';
import { URDU_FONT_FAMILY } from '../constants/fonts';

import CompleteProfileScreen from '../screens/Auth/CompleteProfileScreen';
import LoginScreen from '../screens/Auth/LoginScreen';
import RegisterScreen from '../screens/Auth/RegisterScreen';
import ForgotPasswordScreen from '../screens/Auth/ForgotPasswordScreen';
import ResetPasswordOtpScreen from '../screens/Auth/ResetPasswordOtpScreen';

import HomeScreen from '../screens/Home/HomeScreen';
import EventsScreen from '../screens/Events/EventsScreen';
import AskQuestionsScreen from '../screens/Questions/AskQuestionsScreen';
import DonationScreen from '../screens/Donation/DonationScreen';
import AdminDashboardScreen from '../screens/Admin/AdminDashboardScreen';
import MasterAdminDashboardScreen from '../screens/Admin/MasterAdminDashboardScreen';
import SettingsScreen from '../screens/Admin/SettingsScreen';
import ManageMasjidScreen from '../screens/Admin/ManageMasjidScreen';
import MasjidScreen from '../screens/Masjid/MasjidScreen';
import CreateAdminScreen from '../screens/Admin/CreateAdminScreen';
import ChatScreen from '../screens/Questions/ChatScreen';
import SubmitRequestScreen from '../screens/Requests/SubmitRequestScreen';
import ManageRequestsScreen from '../screens/Admin/ManageRequestsScreen';
import ManageUsersScreen from '../screens/Admin/ManageUsersScreen';
import BecomeAdminScreen from '../screens/Requests/BecomeAdminScreen';
import CustomHeader from '../components/CustomHeader';
import QuranScreen from '../screens/Quran/QuranScreen';
import SurahDetailScreen from '../screens/Quran/SurahDetailScreen';
import NooraniQaidaScreen from '../screens/Quran/NooraniQaidaScreen';
import QiblaScreen from '../screens/Qibla/QiblaScreen';
import IslamicCalendarScreen from '../screens/Calendar/IslamicCalendarScreen';
import RukuniyatScreen from '../screens/Rukuniyat/RukuniyatScreen';
// 13-Line & 15-Line Mushaf route disabled (commented out)
// import MushafScreen from '../screens/Quran/MushafScreen';
import DuaScreen from '../screens/Dua/DuaScreen';
import HadithBooksScreen from '../screens/Hadith/HadithBooksScreen';
import HadithDetailScreen from '../screens/Hadith/HadithDetailScreen';

const Stack = createNativeStackNavigator();

const sharedScreenOptions = {
  header: ({ back }) => <CustomHeader back={back} />,
  headerShown: true,
};

function AuthFlow() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Stack.Screen name="ResetPasswordOtp" component={ResetPasswordOtpScreen} />
    </Stack.Navigator>
  );
}

import UlamasAndBayansScreen from '../screens/Home/UlamasAndBayansScreen';

function UserFlow() {
  return (
    <Stack.Navigator screenOptions={sharedScreenOptions}>
      <Stack.Screen name="Home" component={HomeScreen} />
      <Stack.Screen name="Events" component={EventsScreen} />
      <Stack.Screen name="AskQuestions" component={AskQuestionsScreen} />
      <Stack.Screen name="ChatScreen" component={ChatScreen} options={({ route }) => ({ title: route.params?.chatUserName || 'Chat', header: undefined })} />
      <Stack.Screen name="Donation" component={DonationScreen} />
      <Stack.Screen name="Masjid" component={MasjidScreen} />
      <Stack.Screen name="SubmitRequest" component={SubmitRequestScreen} />
      <Stack.Screen name="BecomeAdmin" component={BecomeAdminScreen} />
      <Stack.Screen name="UlamasAndBayans" component={UlamasAndBayansScreen} />
      <Stack.Screen name="Quran" component={QuranScreen} />
      <Stack.Screen name="SurahDetail" component={SurahDetailScreen} />
      <Stack.Screen name="NooraniQaida" component={NooraniQaidaScreen} />
      <Stack.Screen name="Qibla" component={QiblaScreen} />
      <Stack.Screen name="IslamicCalendar" component={IslamicCalendarScreen} />
      <Stack.Screen name="Rukuniyat" component={RukuniyatScreen} />
      {/* <Stack.Screen name="Mushaf" component={MushafScreen} /> */}
      <Stack.Screen name="Dua" component={DuaScreen} />
      <Stack.Screen name="HadithBooks" component={HadithBooksScreen} />
      <Stack.Screen name="HadithDetail" component={HadithDetailScreen} />
    </Stack.Navigator>
  );
}

import ManageUlamasScreen from '../screens/Admin/ManageUlamasScreen';

function AdminFlow() {
  return (
    <Stack.Navigator screenOptions={sharedScreenOptions}>
      <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} />
      <Stack.Screen name="ManageMasjid" component={ManageMasjidScreen} />
      <Stack.Screen name="ManageUlamas" component={ManageUlamasScreen} />
      <Stack.Screen name="Events" component={EventsScreen} />
      <Stack.Screen name="AskQuestions" component={AskQuestionsScreen} />
      <Stack.Screen name="ChatScreen" component={ChatScreen} options={({ route }) => ({ title: route.params?.chatUserName || 'Chat', header: undefined })} />
      <Stack.Screen name="Donation" component={DonationScreen} />
      <Stack.Screen name="SubmitRequest" component={SubmitRequestScreen} />
      <Stack.Screen name="BecomeAdmin" component={BecomeAdminScreen} />
      <Stack.Screen name="Quran" component={QuranScreen} />
      <Stack.Screen name="SurahDetail" component={SurahDetailScreen} />
      <Stack.Screen name="NooraniQaida" component={NooraniQaidaScreen} />
      <Stack.Screen name="Qibla" component={QiblaScreen} />
      <Stack.Screen name="IslamicCalendar" component={IslamicCalendarScreen} />
      <Stack.Screen name="Rukuniyat" component={RukuniyatScreen} />
      {/* <Stack.Screen name="Mushaf" component={MushafScreen} /> */}
      <Stack.Screen name="Dua" component={DuaScreen} />
      <Stack.Screen name="HadithBooks" component={HadithBooksScreen} />
      <Stack.Screen name="HadithDetail" component={HadithDetailScreen} />
    </Stack.Navigator>
  );
}

function MasterAdminFlow() {
  return (
    <Stack.Navigator screenOptions={sharedScreenOptions}>
      <Stack.Screen name="MasterAdminDashboard" component={MasterAdminDashboardScreen} />
      <Stack.Screen name="CreateAdmin" component={CreateAdminScreen} />
      <Stack.Screen name="ManageUlamas" component={ManageUlamasScreen} />
      <Stack.Screen name="Events" component={EventsScreen} />
      <Stack.Screen name="AskQuestions" component={AskQuestionsScreen} />
      <Stack.Screen name="ChatScreen" component={ChatScreen} options={({ route }) => ({ title: route.params?.chatUserName || 'Chat', header: undefined })} />
      <Stack.Screen name="Donation" component={DonationScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="ManageMasjid" component={ManageMasjidScreen} />
      <Stack.Screen name="ManageRequests" component={ManageRequestsScreen} />
      <Stack.Screen name="SubmitRequest" component={SubmitRequestScreen} />
      <Stack.Screen name="BecomeAdmin" component={BecomeAdminScreen} />
      <Stack.Screen name="ManageUsers" component={ManageUsersScreen} />
      <Stack.Screen name="Quran" component={QuranScreen} />
      <Stack.Screen name="SurahDetail" component={SurahDetailScreen} />
      <Stack.Screen name="NooraniQaida" component={NooraniQaidaScreen} />
      <Stack.Screen name="Qibla" component={QiblaScreen} />
      <Stack.Screen name="IslamicCalendar" component={IslamicCalendarScreen} />
      <Stack.Screen name="Rukuniyat" component={RukuniyatScreen} />
      {/* <Stack.Screen name="Mushaf" component={MushafScreen} /> */}
      <Stack.Screen name="Dua" component={DuaScreen} />
      <Stack.Screen name="HadithBooks" component={HadithBooksScreen} />
      <Stack.Screen name="HadithDetail" component={HadithDetailScreen} />
    </Stack.Navigator>
  );
}

const SkeletonScreen = () => (
  <View style={{ flex: 1, backgroundColor: '#f4f9f5', padding: 20, paddingTop: 60 }}>
    <View style={{ height: 60, backgroundColor: '#e0e0e0', borderRadius: 10, marginBottom: 20, opacity: 0.5 }} />
    <View style={{ height: 120, backgroundColor: '#e0e0e0', borderRadius: 15, marginBottom: 20, opacity: 0.5 }} />
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 }}>
      <View style={{ height: 100, width: '48%', backgroundColor: '#e0e0e0', borderRadius: 15, opacity: 0.5 }} />
      <View style={{ height: 100, width: '48%', backgroundColor: '#e0e0e0', borderRadius: 15, opacity: 0.5 }} />
    </View>
    <View style={{ height: 80, backgroundColor: '#e0e0e0', borderRadius: 10, marginBottom: 15, opacity: 0.5 }} />
    <View style={{ height: 80, backgroundColor: '#e0e0e0', borderRadius: 10, opacity: 0.5 }} />
  </View>
);

const AuthRedirectLoader = ({ visible, logoUrl, title = 'Signing in with Google...', subtitle = 'Verifying your account and opening your dashboard...', urdu = 'براہ کرم انتظار کریں — آپ کا صفحہ لوڈ ہو رہا ہے' }) => (
  <Modal
    visible={Boolean(visible)}
    transparent={false}
    animationType="none"
    statusBarTranslucent
    onRequestClose={() => {}}
  >
    <StatusBar barStyle="dark-content" backgroundColor="#f4f9f5" />
    <View style={overlayStyles.backdrop}>
      <View style={overlayStyles.card}>
        <Image
          source={logoUrl ? { uri: logoUrl } : require('../../assets/JamatLogo.png')}
          style={overlayStyles.logo}
          resizeMode="contain"
        />
        <ActivityIndicator size="large" color="#0e4d29" style={overlayStyles.spinner} />
        <Text style={overlayStyles.title}>{title}</Text>
        <Text style={overlayStyles.subtitle}>{subtitle}</Text>
        <Text style={overlayStyles.urdu} allowFontScaling={false}>
          {urdu}
        </Text>
      </View>
    </View>
  </Modal>
);

const overlayStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#f4f9f5',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#ffffff',
    borderRadius: 22,
    paddingVertical: 28,
    paddingHorizontal: 22,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#cde2d5',
    shadowColor: '#0a3d1f',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 8,
  },
  logo: {
    width: 82,
    height: 82,
    marginBottom: 14,
  },
  spinner: {
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0e4d29',
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#4e6658',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  urdu: {
    fontFamily: URDU_FONT_FAMILY,
    fontSize: 15,
    color: '#1b6b3c',
    marginTop: 10,
    textAlign: 'center',
    fontWeight: 'normal',
    writingDirection: 'rtl',
    includeFontPadding: true,
  },
});

export default function RootNavigator() {
  const { user, initializing, oauthLoading, role, needsProfileCompletion } = useAuth();
  const { globalSettings } = useSettings();

  if (initializing) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#fff' }}>
        <Text style={{ color: '#1b6b3c', fontSize: 32, fontWeight: 'bold', fontFamily: 'Amiri_700Bold', marginBottom: 40, textAlign: 'center', paddingHorizontal: 20 }}>
          {globalSettings?.splash_text || 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ'}
        </Text>
        <Image 
          source={globalSettings?.logo_url ? { uri: globalSettings.logo_url } : require('../../assets/JamatLogo.png')} 
          style={{ width: 180, height: 180, marginBottom: 40 }} 
          resizeMode="contain" 
        />
        <ActivityIndicator size="large" color="#1b6b3c" />
      </View>
    );
  }

  const showAuthLoader = oauthLoading || (Boolean(user) && !role);

  return (
    <View style={{ flex: 1 }}>
      <NavigationContainer ref={navigationRef}>
        {!user ? <AuthFlow /> :
         !role ? <View style={{ flex: 1, backgroundColor: '#f4f9f5' }} /> :
         needsProfileCompletion ? (
           <Stack.Navigator screenOptions={{ headerShown: false }}>
             <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
           </Stack.Navigator>
         ) :
         role === 'master_admin' ? <MasterAdminFlow /> :
         role === 'admin' ? <AdminFlow /> :
         <UserFlow />}
      </NavigationContainer>
      <AuthRedirectLoader visible={showAuthLoader} logoUrl={globalSettings?.logo_url} />
    </View>
  );
}
