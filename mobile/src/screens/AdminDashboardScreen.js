import React, { useEffect, useState } from 'react';
import { SafeAreaView, ScrollView, View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { mobileRequest } from '../services/api';

export default function AdminDashboardScreen({ user, onLogout }) {
  const [state, setState] = useState(null);

  async function load() {
    try {
      const data = await mobileRequest('/api/state');
      setState(data);
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function toggleLock(staff) {
    try {
      await mobileRequest(`/api/staff/${staff.id}/lock`, {
        method: 'PATCH',
        body: JSON.stringify({ isLocked: !staff.isLocked }),
      });
      load();
    } catch (err) {
      Alert.alert('Error', err.message);
    }
  }

  const s = state?.summary || {};
  const overdueLoans = (state?.loans || []).filter((l) => l.status === 'overdue');

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>360Auto Admin</Text>
            <Text style={styles.subtitle}>{user.fullName}</Text>
          </View>
          <TouchableOpacity onPress={onLogout} style={styles.logoutBtn}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, styles.kpiBlue]}>
            <Text style={styles.kpiLabel}>Active (Veh + Mtg)</Text>
            <Text style={styles.kpiVal}>{s.activeTotalCount ?? 0} ({s.activeVehicleCount ?? 0}+{s.activeMortgageCount ?? 0})</Text>
          </View>
          <View style={[styles.kpiCard, styles.kpiGreen]}>
            <Text style={styles.kpiLabel}>Today Collection</Text>
            <Text style={styles.kpiVal}>₹{s.todayCollectionTotal ?? 0}</Text>
          </View>
          <View style={[styles.kpiCard, styles.kpiAmber]}>
            <Text style={styles.kpiLabel}>Pending Dues</Text>
            <Text style={styles.kpiVal}>₹{s.pendingDuesAmount ?? 0}</Text>
          </View>
          <View style={[styles.kpiCard, styles.kpiViolet]}>
            <Text style={styles.kpiLabel}>Seized / Keys / Docs</Text>
            <Text style={styles.kpiVal}>{s.seizedCount ?? 0} / {s.keyPendingCount ?? 0} / {s.docPendingCount ?? 0}</Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Collection Split (Today)</Text>
          <Text style={styles.rowText}>P: ₹{s.todayPrincipal ?? 0} · I: ₹{s.todayInterest ?? 0} · OD: ₹{s.todayPenalty ?? 0}</Text>
          <Text style={[styles.rowText, { marginTop: 4 }]}>Cash: ₹{s.todayCash ?? 0} · UPI/Bank: ₹{s.todayUpiBank ?? 0}</Text>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Overdue Watchlist ({overdueLoans.length})</Text>
          {overdueLoans.map((loan) => (
            <View key={loan.id} style={styles.itemRow}>
              <View>
                <Text style={styles.itemTitle}>{loan.loanNo} ({loan.loanType})</Text>
                <Text style={styles.itemSub}>{loan.loanType === 'mortgage' ? loan.mortgage?.pattaNo : loan.vehicle?.regNo} · {loan.dpdDays}d DPD</Text>
              </View>
              <Text style={{ color: '#DC2626', fontWeight: '700', fontSize: 12 }}>₹{loan.emiAmount + (loan.odPenaltyDue || 0)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Staff Access Control</Text>
          {(state?.users || []).filter((u) => u.roleSlug !== 'admin').map((u) => (
            <View key={u.id} style={styles.itemRow}>
              <View>
                <Text style={styles.itemTitle}>{u.fullName}</Text>
                <Text style={styles.itemSub}>{u.roleSlug} · {u.lastLocation}</Text>
              </View>
              <TouchableOpacity style={styles.lockBtn} onPress={() => toggleLock(u)}>
                <Text style={styles.lockText}>{u.isLocked ? 'Unlock' : 'Lock'}</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F1F7FE' },
  scroll: { padding: 16, gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 12, color: '#64748B' },
  logoutBtn: { paddingHorizontal: 12, paddingVertical: 8, backgroundColor: '#FFFFFF', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0' },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { width: '48%', backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', borderLeftWidth: 4, shadowColor: '#1E3A8A', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.06, shadowRadius: 12, elevation: 2 },
  kpiBlue: { borderLeftColor: '#2563EB' },
  kpiGreen: { borderLeftColor: '#059669' },
  kpiAmber: { borderLeftColor: '#D97706' },
  kpiViolet: { borderLeftColor: '#7C3AED' },
  kpiLabel: { color: '#64748B', fontSize: 11, fontWeight: '600' },
  kpiVal: { color: '#0F172A', fontSize: 20, fontWeight: '800', marginTop: 4 },
  section: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#1E3A8A', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 1 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  rowText: { fontSize: 13, color: '#334155', fontWeight: '600' },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 10, marginTop: 10 },
  itemTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  itemSub: { fontSize: 11, color: '#64748B' },
  approveBtn: { backgroundColor: '#059669', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 7 },
  approveText: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  lockBtn: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  lockText: { color: '#B91C1C', fontWeight: '700', fontSize: 12 },
});
