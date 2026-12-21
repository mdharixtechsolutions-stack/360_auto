/**
 * Pure JavaScript Expo configuration for 360Auto Mobile (Unified Admin + Staff APK).
 * Zero TypeScript (.ts) files anywhere in the build pipeline.
 */
module.exports = () => {
  const version = process.env.APP_VERSION || '2.1.0';
  const versionCode = Number(process.env.ANDROID_VERSION_CODE || 210);
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://your-360auto-server.example.com';

  return {
    expo: {
      name: '360Auto ERP Mobile',
      slug: '360auto-mobile',
      version,
      orientation: 'portrait',
      userInterfaceStyle: 'light',
      backgroundColor: '#F4F7FB',
      newArchEnabled: false,
      splash: {
        backgroundColor: '#F4F7FB',
        resizeMode: 'contain',
      },
      android: {
        package: 'com.auto360.erp',
        versionCode,
        softwareKeyboardLayoutMode: 'resize',
        permissions: [
          'INTERNET',
          'ACCESS_NETWORK_STATE',
          'CAMERA',
          'READ_MEDIA_IMAGES',
          'ACCESS_FINE_LOCATION',
          'ACCESS_COARSE_LOCATION',
          'BLUETOOTH',
          'BLUETOOTH_ADMIN',
          'BLUETOOTH_CONNECT',
          'BLUETOOTH_SCAN',
          'REQUEST_INSTALL_PACKAGES',
        ],
      },
      plugins: [
        'expo-sqlite',
        'expo-image-picker',
        [
          'expo-location',
          {
            locationAlwaysAndWhenInUsePermission:
              'Allow 360Auto to tag GPS coordinates during collection visits and seizure check-ins.',
          },
        ],
      ],
      extra: {
        apiBaseUrl,
        releaseChannel: process.env.APP_CHANNEL || 'production',
        roleMode: 'unified-admin-staff',
        apkEndpoint: `${apiBaseUrl}/api/app-releases/latest/download`,
      },
    },
  };
};
