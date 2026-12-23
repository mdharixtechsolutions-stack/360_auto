import React, { useEffect, useState } from 'react';
import { SafeAreaView, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert, ScrollView } from 'react-native';
import { mobileRequest } from '../services/api';

export default function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [branches, setBranches] = useState([]);
  const [branchId, setBranchId] = useState('');
  const [branchesLoading, setBranchesLoading] = useState(true);

  useEffect(() => {
    let active = true;
    mobileRequest('/api/auth/branches')
      .then((result) => {
        if (!active) return;
        const available = Array.isArray(result.branches) ? result.branches : [];
        setBranches(available);
        if (available.length === 1) setBranchId(String(available[0].id));
      })
      .catch((error) => { if (active) Alert.alert('Branch list unavailable', error.message); })
      .finally(() => { if (active) setBranchesLoading(false); });
    return () => { active = false; };
  }, []);

  async function handleLogin() {
    if (branches.length > 1 && !branchId) {
      Alert.alert('Select branch', 'Choose the branch you want to sign in to.');
      return;
    }
    setLoading(true);
    try {
      const res = await mobileRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: email.trim(), email: email.trim(), password, branchId: branchId || branches[0]?.id || '' }),
      });
      onLogin(res);
    } catch (err) {
      Alert.alert('Sign In Failed', err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <View style={styles.card}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>360</Text>
        </View>
        <Text style={styles.title}>360Auto Mobile ERP</Text>
        <Text style={styles.subtitle}>Sign in to your branch CRM</Text>

        <Text style={styles.label}>Username or Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="Enter username or email"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Enter password"
        />

        <Text style={styles.label}>Branch</Text>
        {branchesLoading ? <Text style={styles.branchStatus}>Loading branches…</Text> : branches.length ? (
          <View style={styles.branchList}>{branches.map((branch) => (
            <TouchableOpacity key={branch.id} accessibilityRole="radio" accessibilityState={{ selected: branchId === String(branch.id) }} style={[styles.branchOption, branchId === String(branch.id) && styles.branchOptionActive]} onPress={() => setBranchId(String(branch.id))}>
              <Text style={[styles.branchName, branchId === String(branch.id) && styles.branchNameActive]}>{branch.name} · {branch.code}</Text>
              <Text style={[styles.branchRadio, branchId === String(branch.id) && styles.branchNameActive]}>{branchId === String(branch.id) ? '●' : '○'}</Text>
            </TouchableOpacity>
          ))}</View>
        ) : <Text style={styles.branchError}>No active branches are available.</Text>}

        <TouchableOpacity style={styles.primaryBtn} disabled={loading || branchesLoading || !branches.length} onPress={handleLogin}>
          <Text style={styles.primaryBtnText}>{loading ? 'Signing In…' : 'Sign In'}</Text>
        </TouchableOpacity>
      </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EAF4FF', justifyContent: 'center', padding: 20 },
  scroll: { flexGrow: 1, justifyContent: 'center', paddingVertical: 14 },
  card: {
    backgroundColor: 'rgba(255,255,255,0.94)',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: '#FFFFFF',
    shadowColor: '#1D4ED8',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.12,
    shadowRadius: 24,
    elevation: 5,
  },
  badge: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center', marginBottom: 14 },
  badgeText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
  title: { fontSize: 22, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 13, color: '#64748B', marginTop: 4, marginBottom: 20 },
  label: { fontSize: 12, fontWeight: '600', color: '#334155', marginBottom: 6, marginTop: 10 },
  input: { backgroundColor: 'rgba(248,250,252,0.92)', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: '#0F172A' },
  branchList: { gap: 7 },
  branchOption: { minHeight: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, borderRadius: 11, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  branchOptionActive: { borderColor: '#2563EB', backgroundColor: '#EFF6FF' },
  branchName: { flex: 1, color: '#334155', fontSize: 12, fontWeight: '700' },
  branchNameActive: { color: '#1D4ED8' },
  branchRadio: { color: '#94A3B8', fontSize: 18, marginLeft: 8 },
  branchStatus: { color: '#64748B', backgroundColor: '#F8FAFC', borderRadius: 10, padding: 12, fontSize: 12 },
  branchError: { color: '#B91C1C', backgroundColor: '#FEF2F2', borderRadius: 10, padding: 12, fontSize: 12 },
  primaryBtn: { marginTop: 22, backgroundColor: '#0878E8', borderRadius: 12, paddingVertical: 14, alignItems: 'center', shadowColor: '#0878E8', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 3 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
