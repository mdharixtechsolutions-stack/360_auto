import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { mobileRequest } from '../services/api';
import { flushOfflineQueue, getQueuedEvents } from '../services/offlineQueue';

export default function StaffDashboardScreen({ user, onOpenCollect, onLogout }) {
  const [state, setState] = useState(null);
  const [queueCount, setQueueCount] = useState(0);

  async function load() {
    try {
      const data = await mobileRequest('/api/state');
      setState(data);
      const q = await getQueuedEvents();
      setQueueCount(q.length);
    } catch (err) {
      Alert.alert('Offline Mode', err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleSync() {
    try {
      const res = await flushOfflineQueue();
      Alert.alert(
        'Sync Complete',
        `Synced ${res.syncedCount}; conflicts ${res.conflictCount}; failed ${res.failedCount}; remaining ${res.remainingCount}.`,
      );
      load();
    } catch (err) {
      Alert.alert('Sync Failed', err.message);
    }
  }

  const s = state?.summary || {};
  const dueLoans = (state?.loans || []).filter((l) => ['active', 'overdue'].includes(l.status));

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Collection Beat</Text>
            <Text style={styles.subtitle}>{user.fullName} · {user.lastLocation || 'Assigned Beat'}</Text>
          </View>
          <TouchableOpacity onPress={onLogout} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.targetCard}>
          <Text style={styles.targetLabel}>Collected Today · Keys Pending {s.keyPendingCount ?? 0}</Text>
          <Text style={styles.targetVal}>₹{s.todayCollectionTotal ?? 0} / Due ₹{s.pendingDuesAmount ?? 0}</Text>
        </View>

        <TouchableOpacity style={styles.syncBtn} onPress={handleSync}>
          <Text style={styles.syncText}>Sync Offline Queue ({queueCount} pending)</Text>
        </TouchableOpacity>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Vehicle & Mortgage Due List ({dueLoans.length})</Text>
          {dueLoans.map((loan) => {
            const cust = (state?.customers || []).find((c) => c.id === loan.customerId);
            const ref = loan.loanType === 'mortgage' ? loan.mortgage?.pattaNo : loan.vehicle?.regNo;
            return (
              <View key={loan.id} style={styles.itemRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{cust?.fullName || loan.customerId}</Text>
                  <Text style={styles.itemSub}>{loan.loanNo} · {ref || loan.loanType} · EMI ₹{loan.emiAmount} · {loan.dpdDays}d DPD</Text>
                </View>
                <TouchableOpacity style={styles.collectBtn} onPress={() => onOpenCollect(loan, cust)}>
                  <Text style={styles.collectText}>Collect</Text>
                </TouchableOpacity>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F4F7FB' },
  scroll: { padding: 16, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 12, color: '#64748B' },
  logoutBtn: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
  targetCard: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#BBF7D0', borderLeftWidth: 4, borderLeftColor: '#059669', shadowColor: '#047857', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.08, shadowRadius: 14, elevation: 2 },
  targetLabel: { color: '#047857', fontSize: 12, fontWeight: '700' },
  targetVal: { color: '#0F172A', fontSize: 22, fontWeight: '800', marginTop: 4 },
  syncBtn: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', borderRadius: 12, paddingVertical: 11, alignItems: 'center' },
  syncText: { color: '#1D4ED8', fontWeight: '700', fontSize: 13 },
  section: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#1E3A8A', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  itemRow: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10, marginTop: 10 },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  itemSub: { fontSize: 11, color: '#64748B', marginTop: 2 },
  collectBtn: { backgroundColor: '#2563EB', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8 },
  collectText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
