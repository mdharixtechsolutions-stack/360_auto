import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, View, Text, TouchableOpacity, Linking, StyleSheet } from 'react-native';
import LoginScreen from './src/screens/LoginScreen';
import AdminDashboardScreen from './src/screens/AdminDashboardScreen';
import StaffDashboardScreen from './src/screens/StaffDashboardScreen';
import CollectionScreen from './src/screens/CollectionScreen';
import { setMobileToken } from './src/services/api';
import { checkForAppUpdate } from './src/services/offlineQueue';

const ADMIN_ROLES = new Set(['superadmin', 'admin', 'manager']);

export default function App() {
  const [user, setUser] = useState(null);
  const [selected, setSelected] = useState(null);
  const [updateGate, setUpdateGate] = useState(null);

  useEffect(() => {
    checkForAppUpdate()
      .then((info) => {
        if (info.forceUpdate) setUpdateGate(info);
      })
      .catch(() => {
        // Offline launch continues with cached queue
      });
  }, []);

  function handleLogout() {
    setMobileToken(null);
    setSelected(null);
    setUser(null);
  }

  if (updateGate) {
    return (
      <SafeAreaView style={styles.updateRoot}>
        <StatusBar style="dark" backgroundColor="#F4F7FB" />
        <View style={styles.updateCard}>
          <Text style={styles.updateBadge}>UPDATE REQUIRED</Text>
          <Text style={styles.updateTitle}>Install 360Auto v{updateGate.latestVersion}</Text>
          <Text style={styles.updateBody}>
            Your device is running v{updateGate.installedVersion}. Minimum supported version is v{updateGate.minSupportedVersion}.
          </Text>
          {updateGate.notes ? <Text style={styles.updateNotes}>{updateGate.notes}</Text> : null}
          {updateGate.downloadUrl ? (
            <TouchableOpacity
              style={styles.updateBtn}
              onPress={() => Linking.openURL(updateGate.downloadUrl)}
            >
              <Text style={styles.updateBtnText}>Download Latest APK</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </SafeAreaView>
    );
  }

  return (
    <>
      <StatusBar style="dark" backgroundColor="#F4F7FB" />
      {!user ? (
        <LoginScreen onLogin={setUser} />
      ) : ADMIN_ROLES.has(user.roleSlug) ? (
        <AdminDashboardScreen user={user} onLogout={handleLogout} />
      ) : selected ? (
        <CollectionScreen
          loan={selected.loan}
          customer={selected.customer}
          onBack={() => setSelected(null)}
        />
      ) : (
        <StaffDashboardScreen
          user={user}
          onOpenCollect={(loan, customer) => setSelected({ loan, customer })}
          onLogout={handleLogout}
        />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  updateRoot: { flex: 1, backgroundColor: '#F4F7FB', justifyContent: 'center', padding: 20 },
  updateCard: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 24, padding: 24, borderWidth: 1, borderColor: '#FCD34D', shadowColor: '#1E3A8A', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.08, shadowRadius: 20, elevation: 3 },
  updateBadge: { fontSize: 11, fontWeight: '800', color: '#B45309', letterSpacing: 1 },
  updateTitle: { fontSize: 22, fontWeight: '800', color: '#0F172A', marginTop: 6 },
  updateBody: { fontSize: 13, color: '#475569', marginTop: 8, lineHeight: 20 },
  updateNotes: { fontSize: 12, color: '#334155', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 10, marginTop: 12 },
  updateBtn: { marginTop: 18, backgroundColor: '#059669', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  updateBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
