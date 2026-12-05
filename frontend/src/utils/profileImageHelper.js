import * as ImagePicker from 'expo-image-picker';
import Toast from 'react-native-toast-message';
import { supabase } from '../config/supabaseClient';
import { uploadImageToSupabase } from '../services/imageUploadService';

/**
 * Prompts the logged-in user/admin to pick a square avatar image,
 * uploads it to Supabase Storage (`images/admins`), persists `users.image_url`,
 * and refreshes the local AuthContext profile.
 */
export async function pickAndUpdateProfileAvatar({ user, refreshUserProfile, onBusyChange }) {
  if (!user?.id) return null;
  try {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.75,
      base64: true,
    });

    if (result.canceled || !result.assets?.[0]?.base64) {
      return null;
    }

    onBusyChange?.(true);
    Toast.show({ type: 'info', text1: 'Uploading...', text2: 'Updating profile photo' });

    const { url } = await uploadImageToSupabase({
      base64Image: result.assets[0].base64,
      bucket: 'images',
      folder: 'admins',
    });

    const { error } = await supabase
      .from('users')
      .update({ image_url: url })
      .eq('id', user.id);

    if (error) throw error;

    await supabase.auth.updateUser({
      data: { image_url: url, avatar_url: url },
    }).catch(() => {});

    if (typeof refreshUserProfile === 'function') {
      await refreshUserProfile();
    }

    Toast.show({ type: 'success', text1: 'Updated', text2: 'Profile photo updated.' });
    return url;
  } catch (err) {
    console.warn('Avatar update error:', err?.message || err);
    Toast.show({ type: 'error', text1: 'Upload Failed', text2: err?.message || 'Could not update photo.' });
    return null;
  } finally {
    onBusyChange?.(false);
  }
}
