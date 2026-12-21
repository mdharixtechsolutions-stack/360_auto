import React, { useState } from 'react';
import { SafeAreaView, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { mobileRequest, setMobileToken } from '../services/api';

export default function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState('arvind@360auto.in');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleLogin() {
    setLoading(true);
    try {
      const res = await mobileRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setMobileToken(res.token);
      onLogin(res.user);
    } catch (err) {
      Alert.alert('Sign In Failed', err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.card}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>360</Text>
        </View>
        <Text style={styles.title}>360Auto Mobile ERP</Text>
        <Text style={styles.subtitle}>Single APK for Admin & Field Collection Agents</Text>

        <Text style={styles.label}>Staff Email</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="staff@360auto.in"
        />

        <Text style={styles.label}>Password</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Enter password"
        />

        <TouchableOpacity style={styles.primaryBtn} disabled={loading} onPress={handleLogin}>
          <Text style={styles.primaryBtnText}>{loading ? 'Signing In…' : 'Sign In'}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EAF4FF', justifyContent: 'center', padding: 20 },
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
  primaryBtn: { marginTop: 22, backgroundColor: '#0878E8', borderRadius: 12, paddingVertical: 14, alignItems: 'center', shadowColor: '#0878E8', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 3 },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
