import React, { useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TextInput, TouchableOpacity, Linking, StyleSheet, Alert } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import * as ImagePicker from 'expo-image-picker';
import { mobileRequest } from '../services/api';
import { enqueueOfflineEvent, generateMobileClientUuid } from '../services/offlineQueue';

export default function CollectionScreen({ loan, customer, onBack }) {
  const [amount, setAmount] = useState(String(loan.emiAmount || 0));
  const [mode, setMode] = useState('upi');
  const [ptpDate, setPtpDate] = useState('');
  const [photoUri, setPhotoUri] = useState(null);

  const upiUri = `upi://pay?pa=360autofinance@hdfcbank&pn=360Auto&am=${Number(amount || 0).toFixed(2)}&cu=INR&tn=${encodeURIComponent(loan.loanNo)}`;

  async function captureKycPhoto() {
    const result = await ImagePicker.launchCameraAsync({ quality: 0.6 });
    if (!result.canceled && result.assets?.[0]?.uri) {
      setPhotoUri(result.assets[0].uri);
      Alert.alert('Photo Captured', 'Ready to attach with receipt or offline queue.');
    }
  }

  async function submitReceipt() {
    const clientUuid = generateMobileClientUuid();
    const payload = {
      loanId: loan.id,
      receiptType: 'emi',
      paymentMode: mode,
      amountReceived: Number(amount),
      syncSource: 'mobile_online',
      clientUuid,
      client_uuid: clientUuid,
    };
    try {
      const res = await mobileRequest('/api/receipts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      Alert.alert('Receipt Issued', `${res.receipt.receiptNo}\nReady for Bluetooth thermal printing.`);
      onBack();
    } catch (error) {
      if (error.status && error.status < 500) {
        Alert.alert('Receipt Failed', error.message);
        return;
      }
      await enqueueOfflineEvent('receipt', payload);
      Alert.alert('Saved Offline', 'Receipt queued locally and will sync when online.');
      onBack();
    }
  }

  async function updatePtp() {
    if (!ptpDate) return Alert.alert('PTP Date Required', 'Enter YYYY-MM-DD date.');
    await mobileRequest('/api/followups', {
      method: 'POST',
      body: JSON.stringify({ loanId: loan.id, channel: 'field_visit', outcome: 'ptp', ptpDate, ptpAmount: Number(amount) }),
    });
    Alert.alert('PTP Saved', `Follow-up scheduled for ${ptpDate}.`);
  }

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={onBack}><Text style={styles.backLink}>← Back to Route</Text></TouchableOpacity>
        <View style={styles.card}>
          <Text style={styles.title}>{customer?.fullName || loan.customerId}</Text>
          <Text style={styles.sub}>{loan.loanNo} · {loan.loanType === 'mortgage' ? loan.mortgage?.pattaNo : loan.vehicle?.regNo} · EMI ₹{loan.emiAmount}</Text>

          <Text style={styles.label}>Amount Collected (INR)</Text>
          <TextInput style={styles.input} value={amount} onChangeText={setAmount} keyboardType="numeric" />

          <View style={styles.modeRow}>
            {['cash', 'upi'].map((m) => (
              <TouchableOpacity
                key={m}
                onPress={() => setMode(m)}
                style={[styles.modeBtn, mode === m && styles.modeBtnActive]}
              >
                <Text style={[styles.modeText, mode === m && styles.modeTextActive]}>{m.toUpperCase()}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {mode === 'upi' && (
            <View style={styles.qrBox}>
              <QRCode value={upiUri} size={130} color="#1E293B" backgroundColor="#FFFFFF" />
              <Text style={styles.qrCaption}>Scan UPI QR for ₹{amount}</Text>
            </View>
          )}

          <TouchableOpacity style={styles.primaryBtn} onPress={submitReceipt}>
            <Text style={styles.primaryBtnText}>Issue Receipt & Thermal Print</Text>
          </TouchableOpacity>

          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.secBtn} onPress={() => Linking.openURL(`tel:${customer?.phone}`)}>
              <Text style={styles.secText}>Call</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.secBtn}
              onPress={() => Linking.openURL(`https://wa.me/91${customer?.phone}?text=${encodeURIComponent(`360Auto EMI Reminder for ${loan.loanNo}`)}`)}
            >
              <Text style={styles.secText}>WhatsApp</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secBtn} onPress={captureKycPhoto}>
              <Text style={styles.secText}>{photoUri ? 'Retake Photo' : 'KYC / Seize Photo'}</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Update PTP Date (YYYY-MM-DD)</Text>
          <View style={styles.ptpRow}>
            <TextInput style={[styles.input, { flex: 1 }]} value={ptpDate} onChangeText={setPtpDate} placeholder="2026-12-24" />
            <TouchableOpacity style={styles.ptpBtn} onPress={updatePtp}>
              <Text style={styles.ptpText}>Save PTP</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7FB' },
  scroll: { padding: 16, gap: 12 },
  backLink: { color: '#2563EB', fontWeight: '700', fontSize: 14 },
  card: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 20, padding: 18, borderWidth: 1, borderColor: '#FFFFFF', shadowColor: '#1D4ED8', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.08, shadowRadius: 18, elevation: 3 },
  title: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', color: '#334155', marginTop: 12, marginBottom: 6 },
  input: { backgroundColor: 'rgba(248,250,252,0.92)', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 12, color: '#0F172A' },
  modeRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  modeBtn: { flex: 1, paddingVertical: 10, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#EFF6FF', borderColor: '#2563EB' },
  modeText: { fontWeight: '700', color: '#475569' },
  modeTextActive: { color: '#2563EB' },
  qrBox: { alignItems: 'center', marginTop: 14, padding: 14, backgroundColor: '#F0F9FF', borderRadius: 14 },
  qrCaption: { fontSize: 12, color: '#0369A1', fontWeight: '600', marginTop: 8 },
  primaryBtn: { marginTop: 16, backgroundColor: '#059669', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  secBtn: { flex: 1, paddingVertical: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, alignItems: 'center' },
  secText: { fontSize: 12, fontWeight: '700', color: '#1E293B' },
  ptpRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  ptpBtn: { backgroundColor: '#2563EB', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12 },
  ptpText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
