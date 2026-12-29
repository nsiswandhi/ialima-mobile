// The reason picker behind promptReport(). A custom sheet rather than
// Alert.alert, because Android shows at most 3 alert buttons and this needs
// four reasons plus Cancel. Mounted once at the app root.
import React, { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts } from '../theme';
import { ReportReason } from './api';
import { REASON_LABELS, ReportRequest, setReportListener } from './promptReport';

export default function ReportSheetHost() {
  const [request, setRequest] = useState<ReportRequest | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    setReportListener(setRequest);
    return () => setReportListener(null);
  }, []);

  const close = () => setRequest(null);
  const pick = (reason: ReportReason) => {
    const current = request;
    close();
    current?.onPick(reason);
  };

  return (
    <Modal visible={!!request} transparent animationType="fade" onRequestClose={close}>
      <View style={styles.backdrop}>
        <Pressable style={styles.fill} onPress={close} accessibilityLabel="Tutup" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
          <Text style={styles.title}>Laporkan konten ini?</Text>
          <Text style={styles.sub}>Pilih alasan pelaporan.</Text>
          {REASON_LABELS.map(([reason, label]) => (
            <Pressable
              key={reason}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              onPress={() => pick(reason)}
              accessibilityRole="button"
            >
              <Text style={styles.rowText}>{label}</Text>
            </Pressable>
          ))}
          <Pressable style={styles.cancel} onPress={close} accessibilityRole="button">
            <Text style={styles.cancelText}>Batal</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  fill: { flex: 1 },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 20, paddingHorizontal: 20 },
  title: { fontFamily: fonts.heading, fontSize: 18, color: colors.heading, textAlign: 'center' },
  sub: { fontFamily: fonts.body, fontSize: 13, color: colors.muted, textAlign: 'center', marginTop: 2, marginBottom: 8 },
  row: { paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  pressed: { opacity: 0.6 },
  rowText: { fontFamily: fonts.bodyMedium, fontSize: 15, color: colors.heading, textAlign: 'center' },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
  cancelText: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.muted },
});
