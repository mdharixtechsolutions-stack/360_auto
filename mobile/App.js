import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import LoginScreen from './src/screens/LoginScreen';
import MobileCrmShell from './src/screens/MobileCrmShell';
import { clearMobileSession, restoreMobileSession, saveMobileSession } from './src/services/api';
import { checkForAppUpdate } from './src/services/offlineQueue';

export default function App() {
  const [session, setSession] = useState(null);
  const [starting, setStarting] = useState(true);
  const [updateGate, setUpdateGate] = useState(null);

  useEffect(() => {
    let active = true;
    restoreMobileSession()
      .then((restored) => {
        if (active && restored?.user) setSession(restored);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setStarting(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    checkForAppUpdate()
      .then((info) => {
        if (active && info.forceUpdate) setUpdateGate(info);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  async function handleLogin(nextSession) {
    await saveMobileSession(nextSession);
    setSession(nextSession);
  }

  async function handleLogout() {
    await clearMobileSession();
    setSession(null);
  }

  return (
    <SafeAreaView style={styles.root}>
      <StatusBar style="dark" backgroundColor="#F4F7FB" />
      {starting ? (
        <View style={styles.loading}>
          <ActivityIndicator size="large" color="#2563EB" />
          <Text style={styles.loadingText}>Starting 360Auto CRM…</Text>
        </View>
      ) : updateGate ? (
        <View style={styles.updateCard}>
          <Text style={styles.updateBadge}>UPDATE REQUIRED</Text>
          <Text style={styles.updateTitle}>Install 360Auto v{updateGate.latestVersion}</Text>
          <Text style={styles.updateBody}>Your device is running v{updateGate.installedVersion}. Minimum supported version is v{updateGate.minSupportedVersion}.</Text>
          {updateGate.notes ? <Text style={styles.updateNotes}>{updateGate.notes}</Text> : null}
          {updateGate.downloadUrl ? (
            <TouchableOpacity style={styles.updateButton} onPress={() => Linking.openURL(new URL(updateGate.downloadUrl, `${(process.env.EXPO_PUBLIC_API_URL || 'https://360auto.harixtechsolutions.com').replace(/\/$/, '')}/`).toString())}>
              <Text style={styles.updateButtonText}>Download Latest APK</Text>
            </TouchableOpacity>
          ) : <Text style={styles.updateBody}>The latest APK download is not configured yet. Contact your administrator.</Text>}
        </View>
      ) : session ? (
        <MobileCrmShell user={session.user} onLogout={handleLogout} />
      ) : (
        <LoginScreen onLogin={handleLogin} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7FB' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  loadingText: { color: '#64748B', fontSize: 13, fontWeight: '600' },
  updateCard: { flex: 1, justifyContent: 'center', margin: 20, padding: 22, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#FCD34D', borderRadius: 22 },
  updateBadge: { color: '#B45309', fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  updateTitle: { color: '#0F172A', fontSize: 22, fontWeight: '800', marginTop: 8 },
  updateBody: { color: '#475569', fontSize: 13, lineHeight: 20, marginTop: 8 },
  updateNotes: { color: '#334155', backgroundColor: '#F8FAFC', padding: 11, borderRadius: 10, marginTop: 12, fontSize: 12 },
  updateButton: { backgroundColor: '#059669', borderRadius: 12, alignItems: 'center', padding: 14, marginTop: 18 },
  updateButtonText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
});
