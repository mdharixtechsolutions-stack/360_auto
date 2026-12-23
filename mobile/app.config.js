/**
 * Pure JavaScript Expo configuration for 360Auto Mobile (Unified Admin + Staff APK).
 * Zero TypeScript (.ts) files anywhere in the build pipeline.
 */
module.exports = () => {
  const version = process.env.APP_VERSION || '2.1.0';
  const versionCode = Number(process.env.ANDROID_VERSION_CODE || 210);
  const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL || 'https://360auto.harixtechsolutions.com';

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
        usesCleartextTraffic: apiBaseUrl.startsWith('http://'),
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
        [
          'expo-build-properties',
          {
            android: {
              kotlinVersion: '1.9.25',
            },
          },
        ],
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
        eas: {
          projectId: '32ef8a4f-9a17-45a0-a9d3-ab065c70725e',
        },
        apiBaseUrl,
        releaseChannel: process.env.APP_CHANNEL || 'production',
        roleMode: 'unified-admin-staff',
        apkEndpoint: `${apiBaseUrl}/api/app-releases/latest/download`,
      },
    },
  };
};
